-- =============================================================================
-- Workspace activity log (audit trail).
--
--   * public.activity is append-only for clients. Owners and admins can read
--     their own tenant's rows; members and anon can read nothing; no client
--     role can insert, update or delete. Rows go when the tenant goes.
--   * Rows are written ONLY by AFTER triggers on the tables they describe.
--     Those trigger functions are SECURITY DEFINER (clients can't insert into
--     public.activity themselves), pin search_path = '', and no client role
--     can execute them. A client can therefore cause a row only by doing the
--     thing the row describes, and cannot choose its text, actor or tenant.
--   * The actor is auth.uid() when that user belongs to the row's tenant.
--     It is null for the system (Stripe webhook, reconciliation, scripts) and
--     for the public booking page, including a signed-in user of another
--     workspace booking or cancelling here. metadata.via says which.
--   * Never logged: invitation tokens, booking cancel tokens, Stripe ids,
--     lead or appointment notes, and email addresses (no visitor, invitee or
--     teammate emails). Summaries use names and titles only; the summary and
--     metadata are built here from a fixed set of columns, never copied
--     wholesale from a row.
--
-- Actions:
--   workspace.created  workspace.renamed  workspace.plan_changed
--   workspace.ai_enabled  workspace.ai_disabled
--   member.joined  member.removed  member.role_changed  ownership.transferred
--   invitation.created  invitation.revoked
--   lead.created  lead.status_changed  lead.deleted
--   appointment.booked  appointment.status_changed  appointment.cancelled
--   appointment.deleted
-- =============================================================================

create table public.activity (
  id            uuid primary key default gen_random_uuid(),
  tenant_id     uuid not null references public.tenants (id) on delete cascade,
  -- Who did it, while they are still in the workspace; the name at the time
  -- is kept in metadata.actor_name so the log still reads after they leave.
  actor_id      uuid references public.users (id) on delete set null,
  action        text not null check (action in (
                  'workspace.created', 'workspace.renamed', 'workspace.plan_changed',
                  'workspace.ai_enabled', 'workspace.ai_disabled',
                  'member.joined', 'member.removed', 'member.role_changed', 'ownership.transferred',
                  'invitation.created', 'invitation.revoked',
                  'lead.created', 'lead.status_changed', 'lead.deleted',
                  'appointment.booked', 'appointment.status_changed', 'appointment.cancelled',
                  'appointment.deleted')),
  subject_type  text not null check (subject_type in ('workspace', 'member', 'invitation', 'lead', 'appointment')),
  -- No foreign key: the subject may since have been deleted.
  subject_id    uuid,
  summary       text not null check (char_length(summary) between 1 and 300),
  metadata      jsonb not null default '{}'::jsonb
                check (jsonb_typeof(metadata) = 'object' and octet_length(metadata::text) <= 2000),
  -- clock_timestamp(), not now(): several events in one transaction (a
  -- booking creates a lead, then an appointment) keep their real order.
  created_at    timestamptz not null default clock_timestamp()
);

comment on table public.activity is
  'Append-only audit trail of workspace events. Written only by triggers; readable by owners and admins.';

create index activity_tenant_created_idx on public.activity (tenant_id, created_at desc, id desc);
create index activity_actor_idx on public.activity (actor_id);

create trigger activity_prevent_tenant_id_change
  before update on public.activity
  for each row execute function private.prevent_tenant_id_change();

-- ---------------------------------------------------------------------------
-- Privileges and RLS: read-only for owners and admins, nothing for anyone else.
-- ---------------------------------------------------------------------------
revoke all on public.activity from public, anon, authenticated;
grant select on public.activity to authenticated;

alter table public.activity enable row level security;

create policy "owners and admins can read their tenant's activity"
  on public.activity for select
  to authenticated
  using (
    tenant_id = (select private.current_tenant_id())
    and (select private.has_role('owner', 'admin'))
  );

-- ---------------------------------------------------------------------------
-- Writer
-- ---------------------------------------------------------------------------

-- Inserts one activity row. SECURITY INVOKER with no grants to any client
-- role: it only ever runs inside the SECURITY DEFINER trigger functions below
-- (as their owner), so a client can't call it to forge an entry.
create function private.record_activity(
  p_tenant       uuid,
  p_action       text,
  p_subject_type text,
  p_subject_id   uuid,
  p_summary      text,
  p_metadata     jsonb default '{}'::jsonb,
  p_actor        uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_actor uuid;
  v_name  text;
begin
  -- The tenant is being deleted (cascades fire these triggers too): there is
  -- nothing to log to, and the row would be removed with the tenant anyway.
  if not exists (select 1 from public.tenants where id = p_tenant) then
    return;
  end if;

  -- Only someone in this tenant can be its actor. A signed-in user of another
  -- workspace using the public booking page is recorded as no actor.
  select u.id, coalesce(nullif(trim(u.full_name), ''), 'Unnamed teammate')
    into v_actor, v_name
    from public.users u
   where u.id = coalesce(p_actor, (select auth.uid()))
     and u.tenant_id = p_tenant;

  insert into public.activity (tenant_id, actor_id, action, subject_type, subject_id, summary, metadata)
  values (
    p_tenant, v_actor, p_action, p_subject_type, p_subject_id,
    left(p_summary, 300),
    coalesce(p_metadata, '{}'::jsonb)
      || case
           when v_actor is not null then jsonb_build_object('actor_name', left(v_name, 100))
           -- No actor: the public booking RPCs run for anon (or a signed-in
           -- outsider); everything else (webhooks, scripts) is the system.
           when current_setting('role', true) in ('anon', 'authenticated') then jsonb_build_object('via', 'booking_page')
           else jsonb_build_object('via', 'system')
         end
  );
end;
$$;

-- Display helpers (pure). Names are clipped so summaries stay well under 300.
create function private.activity_quote(p_text text)
returns text
language sql
immutable
set search_path = ''
as $$
  select '“' || left(coalesce(nullif(trim(p_text), ''), 'Untitled'), 80) || '”'
$$;

create function private.activity_label(p_value text)
returns text
language sql
immutable
set search_path = ''
as $$
  select initcap(replace(p_value, '_', ' '))
$$;

-- ---------------------------------------------------------------------------
-- Trigger functions (SECURITY DEFINER: they insert into public.activity,
-- which no client role may write).
-- ---------------------------------------------------------------------------

-- tenants: rename, plan change, AI on/off.
create function private.log_tenant_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.name is distinct from old.name then
    perform private.record_activity(new.id, 'workspace.renamed', 'workspace', new.id,
      'Renamed the workspace from ' || private.activity_quote(old.name) || ' to ' || private.activity_quote(new.name),
      jsonb_build_object('from', left(old.name, 100), 'to', left(new.name, 100)));
  end if;

  if new.plan is distinct from old.plan then
    perform private.record_activity(new.id, 'workspace.plan_changed', 'workspace', new.id,
      'Plan changed from ' || private.activity_label(old.plan::text) || ' to ' || private.activity_label(new.plan::text),
      jsonb_build_object('from', old.plan, 'to', new.plan));
  end if;

  if new.ai_enabled is distinct from old.ai_enabled then
    perform private.record_activity(new.id,
      case when new.ai_enabled then 'workspace.ai_enabled' else 'workspace.ai_disabled' end,
      'workspace', new.id,
      case when new.ai_enabled then 'Turned the AI assistant on' else 'Turned the AI assistant off' end);
  end if;

  return null;
end;
$$;

-- users: joined (or created the workspace), removed, role changed, ownership transferred.
create function private.log_member_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_who text;
begin
  if tg_op = 'INSERT' then
    -- On sign-up there is no session yet: the new person is the actor.
    if new.role = 'owner' then
      perform private.record_activity(new.tenant_id, 'workspace.created', 'workspace', new.tenant_id,
        'Created the workspace', '{}'::jsonb, new.id);
    else
      perform private.record_activity(new.tenant_id, 'member.joined', 'member', new.id,
        'Joined the workspace as ' || private.activity_label(new.role::text),
        jsonb_build_object('role', new.role), new.id);
    end if;
    return null;
  end if;

  if tg_op = 'DELETE' then
    v_who := coalesce(nullif(trim(old.full_name), ''), 'a teammate');
    perform private.record_activity(old.tenant_id, 'member.removed', 'member', old.id,
      'Removed ' || left(v_who, 80) || ' (' || private.activity_label(old.role::text) || ') from the workspace',
      jsonb_build_object('role', old.role));
    return null;
  end if;

  -- UPDATE of role
  v_who := coalesce(nullif(trim(new.full_name), ''), 'a teammate');
  if new.role = 'owner' then
    perform private.record_activity(new.tenant_id, 'ownership.transferred', 'member', new.id,
      'Transferred ownership to ' || left(v_who, 80),
      jsonb_build_object('from', old.role, 'to', new.role));
  elsif old.role = 'owner' then
    -- The outgoing owner's demotion is the first half of a transfer, which
    -- is logged once, above.
    null;
  else
    perform private.record_activity(new.tenant_id, 'member.role_changed', 'member', new.id,
      'Changed ' || left(v_who, 80) || '''s role from ' || private.activity_label(old.role::text)
        || ' to ' || private.activity_label(new.role::text),
      jsonb_build_object('from', old.role, 'to', new.role));
  end if;
  return null;
end;
$$;

-- invitations: created, revoked. Never the email or the token.
create function private.log_invitation_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.record_activity(new.tenant_id, 'invitation.created', 'invitation', new.id,
      'Invited a new ' || private.activity_label(new.role::text),
      jsonb_build_object('role', new.role));
  elsif old.accepted_at is null then
    perform private.record_activity(old.tenant_id, 'invitation.revoked', 'invitation', old.id,
      'Revoked a pending ' || private.activity_label(old.role::text) || ' invitation',
      jsonb_build_object('role', old.role));
  end if;
  return null;
end;
$$;

-- leads: created, status changed, deleted. Never the email or the notes.
create function private.log_lead_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.record_activity(new.tenant_id, 'lead.created', 'lead', new.id,
      'Added lead ' || private.activity_quote(new.name),
      jsonb_build_object('status', new.status, 'source', new.source));
  elsif tg_op = 'DELETE' then
    perform private.record_activity(old.tenant_id, 'lead.deleted', 'lead', old.id,
      'Deleted lead ' || private.activity_quote(old.name),
      jsonb_build_object('status', old.status));
  else
    perform private.record_activity(new.tenant_id, 'lead.status_changed', 'lead', new.id,
      'Moved lead ' || private.activity_quote(new.name) || ' from ' || private.activity_label(old.status::text)
        || ' to ' || private.activity_label(new.status::text),
      jsonb_build_object('from', old.status, 'to', new.status));
  end if;
  return null;
end;
$$;

-- appointments: booked, cancelled, other status changes, deleted. Never the
-- email, the notes or the cancel token.
create function private.log_appointment_activity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform private.record_activity(new.tenant_id, 'appointment.booked', 'appointment', new.id,
      case when new.source = 'booking_page'
           then private.activity_quote(new.name) || ' booked a meeting on the booking page'
           else 'Booked a meeting with ' || private.activity_quote(new.name) end,
      jsonb_build_object('source', new.source, 'starts_at', new.starts_at, 'status', new.status));
  elsif tg_op = 'DELETE' then
    perform private.record_activity(old.tenant_id, 'appointment.deleted', 'appointment', old.id,
      'Deleted the meeting with ' || private.activity_quote(old.name),
      jsonb_build_object('starts_at', old.starts_at, 'status', old.status));
  elsif new.status = 'cancelled' then
    perform private.record_activity(new.tenant_id, 'appointment.cancelled', 'appointment', new.id,
      'Cancelled the meeting with ' || private.activity_quote(new.name),
      jsonb_build_object('from', old.status, 'to', new.status, 'starts_at', new.starts_at));
  else
    perform private.record_activity(new.tenant_id, 'appointment.status_changed', 'appointment', new.id,
      'Marked the meeting with ' || private.activity_quote(new.name) || ' as '
        || case new.status when 'completed' then 'done' else private.activity_label(new.status::text) end,
      jsonb_build_object('from', old.status, 'to', new.status, 'starts_at', new.starts_at));
  end if;
  return null;
end;
$$;

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------
create trigger tenants_log_activity
  after update of name, plan, ai_enabled on public.tenants
  for each row
  when (old.name is distinct from new.name
        or old.plan is distinct from new.plan
        or old.ai_enabled is distinct from new.ai_enabled)
  execute function private.log_tenant_activity();

create trigger users_log_activity_insert_delete
  after insert or delete on public.users
  for each row execute function private.log_member_activity();

create trigger users_log_activity_role
  after update of role on public.users
  for each row when (old.role is distinct from new.role)
  execute function private.log_member_activity();

create trigger invitations_log_activity
  after insert or delete on public.invitations
  for each row execute function private.log_invitation_activity();

create trigger leads_log_activity_insert_delete
  after insert or delete on public.leads
  for each row execute function private.log_lead_activity();

create trigger leads_log_activity_status
  after update of status on public.leads
  for each row when (old.status is distinct from new.status)
  execute function private.log_lead_activity();

create trigger appointments_log_activity_insert_delete
  after insert or delete on public.appointments
  for each row execute function private.log_appointment_activity();

create trigger appointments_log_activity_status
  after update of status on public.appointments
  for each row when (old.status is distinct from new.status)
  execute function private.log_appointment_activity();

-- No client role can call any of these directly. (Triggers still fire:
-- EXECUTE on a trigger function is checked when the trigger is created.)
revoke all on function
  private.record_activity(uuid, text, text, uuid, text, jsonb, uuid),
  private.activity_quote(text),
  private.activity_label(text),
  private.log_tenant_activity(),
  private.log_member_activity(),
  private.log_invitation_activity(),
  private.log_lead_activity(),
  private.log_appointment_activity()
from public, anon, authenticated;
