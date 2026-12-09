-- Activity log: every audited event is recorded by its trigger, only owners
-- and admins of the tenant can read it, nobody can write or forge it, and it
-- never contains tokens, emails or notes.
begin;
select plan(38);

create function pg_temp.login(uid uuid) returns void language sql as $$
  select set_config('role', 'authenticated', true),
         set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
$$;
create function pg_temp.visitor() returns void language sql as $$
  select set_config('role', 'anon', true), set_config('request.jwt.claims', '', true);
$$;
create function pg_temp.logout() returns void language sql as $$
  select set_config('role', 'postgres', true), set_config('request.jwt.claims', '', true);
$$;
-- Tomorrow (UTC) at a given time.
create function pg_temp.at(days int, hhmm text) returns timestamptz language sql as $$
  select date_trunc('day', now()) + make_interval(days => days) + (hhmm || ':00')::time
$$;
-- Acme's entries for one action (read as postgres, i.e. without RLS).
create function pg_temp.acme(p_action text) returns setof public.activity language sql as $$
  select * from public.activity
   where tenant_id = current_setting('test.acme')::uuid and action = p_action
   order by created_at
$$;

-- Strings that must never appear in the log.
create temp table secrets (s text not null);

-- Acme: owner Olivia, admin Adam, members Mia and Max. Globex: owner Gus.
insert into auth.users (id, email, raw_user_meta_data) values
  ('a0000000-0000-0000-0000-000000000001', 'owner@acme.test',   '{"company_name": "Acme", "full_name": "Olivia Owner"}'),
  ('b0000000-0000-0000-0000-000000000001', 'owner@globex.test', '{"company_name": "Globex", "full_name": "Gus Globex"}'),
  ('a0000000-0000-0000-0000-000000000002', 'admin@acme.test',   '{}'),
  ('a0000000-0000-0000-0000-000000000003', 'mia@acme.test',     '{}'),
  ('a0000000-0000-0000-0000-000000000004', 'max@acme.test',     '{}');
select set_config('test.acme',   (select tenant_id::text from public.users where id = 'a0000000-0000-0000-0000-000000000001'), true);
select set_config('test.globex', (select tenant_id::text from public.users where id = 'b0000000-0000-0000-0000-000000000001'), true);
delete from public.tenants where id in (select tenant_id from public.users where id in (
  'a0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 'a0000000-0000-0000-0000-000000000004'));
insert into public.users (id, tenant_id, email, full_name, role) values
  ('a0000000-0000-0000-0000-000000000002', current_setting('test.acme')::uuid, 'admin@acme.test', 'Adam Admin', 'admin'),
  ('a0000000-0000-0000-0000-000000000003', current_setting('test.acme')::uuid, 'mia@acme.test',   'Mia Member', 'member'),
  ('a0000000-0000-0000-0000-000000000004', current_setting('test.acme')::uuid, 'max@acme.test',   'Max Member', 'member');

-- Deterministic booking page: every day 09:00-11:00 UTC, no notice.
update public.booking_settings
   set days = '{1,2,3,4,5,6,7}', start_time = '09:00', end_time = '11:00', min_notice_hours = 0, horizon_days = 30
 where tenant_id = current_setting('test.acme')::uuid;

-- ---------------------------------------------------------------------------
-- Workspace and team events
-- ---------------------------------------------------------------------------
select results_eq(
  $$ select actor_id, metadata ->> 'actor_name' from pg_temp.acme('workspace.created') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'Olivia Owner') $$,
  'signing up records workspace.created with the new owner as actor');

select results_eq(
  $$ select summary from pg_temp.acme('member.joined') $$,
  $$ values ('Joined the workspace as Admin'), ('Joined the workspace as Member'), ('Joined the workspace as Member') $$,
  'each member joining is recorded');

-- The Stripe webhook (server, no session) upgrades the plan.
update public.tenants set plan = 'pro' where id = current_setting('test.acme')::uuid;
select results_eq(
  $$ select actor_id, summary, metadata ->> 'from', metadata ->> 'to', metadata ->> 'via' from pg_temp.acme('workspace.plan_changed') $$,
  $$ values (null::uuid, 'Plan changed from Free to Pro', 'free', 'pro', 'system') $$,
  'a plan change by the system is recorded with no actor');

select pg_temp.login('a0000000-0000-0000-0000-000000000001');
insert into public.invitations (email, role) values ('newbie@elsewhere.test', 'member'), ('gone@elsewhere.test', 'admin');
select pg_temp.logout();
insert into secrets select token from public.invitations where tenant_id = current_setting('test.acme')::uuid;
insert into secrets values ('newbie'), ('gone@'), ('elsewhere.test');

select pg_temp.login('a0000000-0000-0000-0000-000000000001');
delete from public.invitations where email = 'gone@elsewhere.test';
select public.set_member_role('a0000000-0000-0000-0000-000000000003', 'admin');
update public.tenants set name = 'Acme Corp';
update public.tenants set ai_enabled = false;
select pg_temp.logout();

select results_eq(
  $$ select actor_id, summary, metadata ->> 'role' from pg_temp.acme('invitation.created') order by summary $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'Invited a new Admin', 'admin'),
            ('a0000000-0000-0000-0000-000000000001'::uuid, 'Invited a new Member', 'member') $$,
  'creating invitations is recorded with the inviter, the role and no email');

select results_eq(
  $$ select summary from pg_temp.acme('invitation.revoked') $$,
  $$ values ('Revoked a pending Admin invitation') $$,
  'revoking an invitation is recorded');

select results_eq(
  $$ select actor_id, subject_id, summary from pg_temp.acme('member.role_changed') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'a0000000-0000-0000-0000-000000000003'::uuid,
             'Changed Mia Member''s role from Member to Admin') $$,
  'a role change is recorded with who changed whom');

select results_eq(
  $$ select summary, metadata ->> 'from', metadata ->> 'to' from pg_temp.acme('workspace.renamed') $$,
  $$ values ('Renamed the workspace from “Acme” to “Acme Corp”', 'Acme', 'Acme Corp') $$,
  'renaming the workspace is recorded');

select results_eq(
  $$ select summary from pg_temp.acme('workspace.ai_disabled') $$,
  $$ values ('Turned the AI assistant off') $$,
  'turning the AI assistant off is recorded');

-- ---------------------------------------------------------------------------
-- Leads and appointments (team)
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-0000-0000-000000000001');
insert into public.leads (name, email, notes) values
  ('Lena Lead', 'lena@buyer.test', 'SECRET-LEAD-NOTE'),
  ('Doomed Lead', 'doomed@buyer.test', null);
update public.leads set status = 'contacted' where name = 'Lena Lead';
delete from public.leads where name = 'Doomed Lead';
insert into public.appointments (starts_at, ends_at, name, email, notes)
values (pg_temp.at(3, '14:00'), pg_temp.at(3, '14:30'), 'Team Sync', 'sync@buyer.test', 'SECRET-APPT-NOTE');
update public.appointments set status = 'cancelled' where name = 'Team Sync';
select pg_temp.logout();
insert into secrets values ('SECRET-LEAD-NOTE'), ('SECRET-APPT-NOTE'), ('buyer.test');

select is((select count(*)::int from pg_temp.acme('lead.created') where actor_id = 'a0000000-0000-0000-0000-000000000001'), 2,
  'creating leads is recorded with the creator');

select results_eq(
  $$ select summary, metadata ->> 'from', metadata ->> 'to' from pg_temp.acme('lead.status_changed') $$,
  $$ values ('Moved lead “Lena Lead” from New to Contacted', 'new', 'contacted') $$,
  'a lead status change is recorded');

select results_eq(
  $$ select summary from pg_temp.acme('lead.deleted') $$,
  $$ values ('Deleted lead “Doomed Lead”') $$,
  'deleting a lead is recorded');

select results_eq(
  $$ select actor_id, summary, metadata ->> 'source' from pg_temp.acme('appointment.booked') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'Booked a meeting with “Team Sync”', 'team') $$,
  'a team booking is recorded');

select results_eq(
  $$ select actor_id, summary from pg_temp.acme('appointment.cancelled') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'Cancelled the meeting with “Team Sync”') $$,
  'cancelling a meeting is recorded');

-- ---------------------------------------------------------------------------
-- Public booking page: no actor, never the visitor's email or cancel token
-- ---------------------------------------------------------------------------
select pg_temp.visitor();
select set_config('test.cancel',
  (select cancel_token from public.book_appointment('acme', pg_temp.at(1, '09:00'), 'Vic Visitor', 'vic@visitor.test', 'SECRET-VISITOR-NOTE')),
  true);
select public.cancel_booking(current_setting('test.cancel'));
select pg_temp.logout();
insert into secrets values (current_setting('test.cancel')), ('vic@'), ('visitor.test'), ('SECRET-VISITOR-NOTE');

select results_eq(
  $$ select actor_id, summary, metadata ->> 'via', metadata ->> 'source'
       from pg_temp.acme('appointment.booked') where metadata ->> 'source' = 'booking_page' $$,
  $$ values (null::uuid, '“Vic Visitor” booked a meeting on the booking page', 'booking_page', 'booking_page') $$,
  'a public booking is recorded with no actor, via the booking page');

select results_eq(
  $$ select actor_id, summary, metadata ->> 'via' from pg_temp.acme('lead.created') where actor_id is null $$,
  $$ values (null::uuid, 'Added lead “Vic Visitor”', 'booking_page') $$,
  'the lead a booking creates is recorded via the booking page');

select results_eq(
  $$ select actor_id, metadata ->> 'via' from pg_temp.acme('appointment.cancelled') where actor_id is null $$,
  $$ values (null::uuid, 'booking_page') $$,
  'a visitor cancelling with their link is recorded with no actor');

-- A signed-in user of ANOTHER workspace booking here is not Acme's actor.
select pg_temp.login('b0000000-0000-0000-0000-000000000001');
select public.book_appointment('acme', pg_temp.at(1, '10:00'), 'Gus Globex', 'owner@globex.test');
select pg_temp.logout();
insert into secrets values ('globex.test');

select results_eq(
  $$ select actor_id, metadata ->> 'via', metadata ? 'actor_name'
       from pg_temp.acme('appointment.booked') where summary like '“Gus Globex”%' $$,
  $$ values (null::uuid, 'booking_page', false) $$,
  'an outsider booking through the page is never recorded as an actor of this tenant');

-- ---------------------------------------------------------------------------
-- Ownership transfer is one event, not a transfer plus a demotion
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-0000-0000-000000000001');
select public.transfer_ownership('a0000000-0000-0000-0000-000000000002');
select pg_temp.logout();

select results_eq(
  $$ select actor_id, subject_id, summary from pg_temp.acme('ownership.transferred') $$,
  $$ values ('a0000000-0000-0000-0000-000000000001'::uuid, 'a0000000-0000-0000-0000-000000000002'::uuid,
             'Transferred ownership to Adam Admin') $$,
  'ownership transfer is recorded once');
select is((select count(*)::int from pg_temp.acme('member.role_changed')), 1,
  'the outgoing owner''s demotion is not logged as a separate role change');

-- Adam (now owner) removes Max.
select pg_temp.login('a0000000-0000-0000-0000-000000000002');
delete from public.users where id = 'a0000000-0000-0000-0000-000000000004';
select pg_temp.logout();

select results_eq(
  $$ select actor_id, subject_id, summary from pg_temp.acme('member.removed') $$,
  $$ values ('a0000000-0000-0000-0000-000000000002'::uuid, 'a0000000-0000-0000-0000-000000000004'::uuid,
             'Removed Max Member (Member) from the workspace') $$,
  'removing a member is recorded with the remover');

-- ---------------------------------------------------------------------------
-- Who can read it
-- ---------------------------------------------------------------------------
select set_config('test.acme_rows',
  (select count(*)::text from public.activity where tenant_id = current_setting('test.acme')::uuid), true);

select pg_temp.login('a0000000-0000-0000-0000-000000000002');
select is((select count(*)::int from public.activity), current_setting('test.acme_rows')::int,
  'the owner reads their whole tenant log');
select pg_temp.logout();

select pg_temp.login('a0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.activity), current_setting('test.acme_rows')::int,
  'an admin reads their whole tenant log');
select is((select count(*)::int from public.activity where tenant_id <> current_setting('test.acme')::uuid), 0,
  'an admin sees no other tenant''s rows');
select pg_temp.logout();

-- Mia was promoted to admin above; demote her back to member.
update public.users set role = 'member' where id = 'a0000000-0000-0000-0000-000000000003';
select pg_temp.login('a0000000-0000-0000-0000-000000000003');
select is((select count(*)::int from public.activity), 0, 'a member cannot read the activity log');
select pg_temp.logout();

select pg_temp.login('b0000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.activity where tenant_id = current_setting('test.acme')::uuid), 0,
  'another tenant''s owner cannot read Acme''s log');
select ok((select count(*) > 0 from public.activity), 'that owner still reads their own tenant''s log');
select pg_temp.logout();

select pg_temp.visitor();
select throws_ok($$ select count(*) from public.activity $$, '42501', null, 'anon cannot read the activity log');
select throws_ok(
  $$ insert into public.activity (tenant_id, action, subject_type, summary)
     values (current_setting('test.acme')::uuid, 'lead.created', 'lead', 'forged') $$,
  '42501', null, 'anon cannot insert activity');
select pg_temp.logout();

-- ---------------------------------------------------------------------------
-- Nobody can write, forge or rewrite it
-- ---------------------------------------------------------------------------
select pg_temp.login('a0000000-0000-0000-0000-000000000002');
select throws_ok(
  $$ insert into public.activity (tenant_id, action, subject_type, summary)
     values (current_setting('test.acme')::uuid, 'lead.created', 'lead', 'forged') $$,
  '42501', null, 'the owner cannot insert a forged entry');
select throws_ok($$ update public.activity set summary = 'rewritten' $$, '42501', null, 'the owner cannot edit entries');
select throws_ok($$ delete from public.activity $$, '42501', null, 'the owner cannot delete entries');
select throws_ok(
  $$ select private.record_activity(current_setting('test.acme')::uuid, 'lead.created', 'lead', null, 'forged') $$,
  '42501', null, 'the owner cannot call the internal writer');
select pg_temp.logout();

select is((select count(*)::int from public.activity where summary in ('forged', 'rewritten')), 0,
  'no forged or rewritten entries exist');

select throws_ok(
  $$ update public.activity set tenant_id = current_setting('test.globex')::uuid
      where tenant_id = current_setting('test.acme')::uuid $$,
  '42501', null, 'even the server cannot move an entry to another tenant');

-- ---------------------------------------------------------------------------
-- What is never logged
-- ---------------------------------------------------------------------------
select is(
  (select count(*)::int from public.activity a join secrets s on position(s.s in a.summary || ' ' || a.metadata::text) > 0),
  0, 'no invitation token, cancel token, email or note appears in any summary or metadata');
select is((select count(*)::int from public.activity where summary like '%@%' or metadata::text like '%@%'), 0,
  'no email address appears anywhere in the log');

-- ---------------------------------------------------------------------------
-- Retention: deleting a tenant removes its log, and works with the triggers
-- ---------------------------------------------------------------------------
select lives_ok($$ delete from public.tenants where id = current_setting('test.globex')::uuid $$,
  'a tenant with activity can be deleted');
select is((select count(*)::int from public.activity where tenant_id = current_setting('test.globex')::uuid), 0,
  'its activity is deleted with it');

select * from finish();
rollback;
