-- Behaviour tests for the Core records migration, run as real signed-in users.
create function pg_temp.act_as(u uuid) returns void language sql as
  $$ select set_config('request.jwt.claim.sub', u::text, false) $$;
create function pg_temp.ok(label text, cond boolean) returns void language plpgsql as
  $$ begin if cond is not true then raise exception 'FAIL: %', label; end if; raise notice 'ok - %', label; end $$;
-- Passes when the statement errors, or affects no rows.
create function pg_temp.denied(label text, q text) returns void language plpgsql as $$
declare n bigint; begin
  begin execute q; get diagnostics n = row_count;
  exception when insufficient_privilege then raise notice 'ok - %', label; return; end;
  if n > 0 then raise exception 'FAIL (allowed): %', label; end if;
  raise notice 'ok - %', label;
end $$;

-- The "existing" business was created before the Core migration (see run.sh).
\set owner_a '''00000000-0000-0000-0000-00000000000a'''
\set owner_b '''00000000-0000-0000-0000-00000000000b'''
\set worker  '''00000000-0000-0000-0000-00000000000c'''
\set manager '''00000000-0000-0000-0000-00000000000d'''
\set ex      '''00000000-0000-0000-0000-00000000000e'''
insert into auth.users values (:owner_b),(:worker),(:manager),(:ex);
select pg_temp.act_as(:owner_b);
select krakon_create_business('Business B','GB','GBP') as biz_b \gset
select id as biz_a from krakon_businesses where name='Existing A' \gset

insert into krakon_business_roles (business_id,role_key,name) values (:'biz_a','test_crew','Crew') returning id as r_crew \gset
insert into krakon_business_roles (business_id,role_key,name) values (:'biz_a','test_ops','Ops') returning id as r_ops \gset
insert into krakon_role_permissions (business_id,role_id,permission_key,granted) select :'biz_a',:'r_crew',k,true from unnest(array['jobs.view','crew.hours.view_own','crew.availability.manage_own']) k;
insert into krakon_role_permissions (business_id,role_id,permission_key,granted) select :'biz_a',:'r_ops',k,true from unnest(array['jobs.view','jobs.edit','crew.view','crew.manage','crew.hours.view_all','crew.hours.approve']) k;
insert into krakon_business_memberships (business_id,user_id,role_id,status) values
  (:'biz_a',:worker,:'r_crew','active'),(:'biz_a',:manager,:'r_ops','active'),(:'biz_a',:ex,:'r_crew','suspended');

set role authenticated;

-- Owner of a business that existed before the migration
select pg_temp.act_as(:owner_a);
insert into krakon_jobs (business_id,id,name,version,updated_by) values (:'biz_a','ev1','Wedding',99,:owner_b);
select pg_temp.ok('existing owner can create jobs; bookkeeping is server-set',
  (select version=1 and updated_by=:owner_a from krakon_jobs where id='ev1'));
insert into krakon_crew_members (business_id,id,name,user_id) values (:'biz_a','u1','Worker',:worker),(:'biz_a','u2','Other',null),(:'biz_a','u3','Ex',:ex);
insert into krakon_crew_pay (business_id,crew_id,standard_rate,enhanced1_rate) values (:'biz_a','u1',15,20),(:'biz_a','u2',30,40);
insert into krakon_crew_private (business_id,crew_id,details) values (:'biz_a','u2','{"dateOfBirth":"1990-01-01"}');
insert into krakon_timesheets (business_id,id,crew_id,rate_type) values (:'biz_a','h2','u2','standard');
insert into krakon_equipment (business_id,id,kind,name) values (:'biz_a','i1','general','Speaker');
select pg_temp.denied('hard delete is not available', $$delete from krakon_jobs$$);
do $$ begin
  begin insert into krakon_crew_members (business_id,id,details) select business_id,'bad','{"wageSettings":{}}' from krakon_jobs;
  exception when check_violation then raise notice 'ok - pay cannot be stored on the crew profile'; return; end;
  raise exception 'FAIL: pay stored on crew profile'; end $$;

-- Another business
select pg_temp.act_as(:owner_b);
select pg_temp.ok('other business sees nothing', (select count(*) from krakon_jobs)+(select count(*) from krakon_crew_members)
  +(select count(*) from krakon_crew_pay)+(select count(*) from krakon_timesheets)+(select count(*) from krakon_equipment)=0);
select pg_temp.denied('other business cannot edit by guessed id', $$update krakon_jobs set name='x' where id='ev1'$$);
select pg_temp.denied('other business cannot insert', format($$insert into krakon_jobs (business_id,id) values (%L,'evil')$$, :'biz_a'));
insert into krakon_jobs (business_id,id,name) values (:'biz_b','ev1','Same id');
select pg_temp.ok('ids only need to be unique within a business', (select name='Same id' from krakon_jobs where id='ev1'));
select pg_temp.denied('cannot move a record to another business', format($$update krakon_jobs set business_id=%L,id='z'$$, :'biz_a'));

-- Crew member
select pg_temp.act_as(:worker);
select pg_temp.ok('worker sees jobs', (select count(*)=1 from krakon_jobs));
select pg_temp.denied('worker cannot edit jobs', $$update krakon_jobs set name='x'$$);
select pg_temp.ok('worker sees only own profile', (select array_agg(id)=array['u1'] from krakon_crew_members));
select pg_temp.ok('worker sees only own pay', (select array_agg(crew_id)=array['u1'] from krakon_crew_pay));
select pg_temp.denied('worker cannot change own pay', $$update krakon_crew_pay set standard_rate=999$$);
select pg_temp.ok('worker cannot see private details', (select count(*)=0 from krakon_crew_private));
insert into krakon_timesheets (business_id,id,crew_id,rate_type,segments)
  values (:'biz_a','h1','u1','standard','[{"rateType":"standard"},{"rateType":"enhanced1"}]');
select pg_temp.ok('rates are snapshotted on the server',
  (select rate_snapshot=15 and segment_rates='[15,20]' from krakon_timesheet_pay where timesheet_id='h1'));
select pg_temp.ok('worker cannot see others'' hours or pay', (select count(*)=1 from krakon_timesheets) and (select count(*)=1 from krakon_timesheet_pay));
select pg_temp.denied('worker cannot change snapshot', $$update krakon_timesheet_pay set rate_snapshot=99$$);
select pg_temp.denied('worker cannot approve own hours', $$update krakon_timesheets set status='Approved'$$);
select pg_temp.denied('worker cannot file hours for others', format($$insert into krakon_timesheets (business_id,id,crew_id) values (%L,'h9','u2')$$, :'biz_a'));
insert into krakon_shifts (business_id,id,crew_id,kind) values (:'biz_a','s1','u1','Unavailable');
select pg_temp.denied('worker cannot self-confirm a shift', format($$insert into krakon_shifts (business_id,id,crew_id,kind) values (%L,'s2','u1','Shift')$$, :'biz_a'));
update krakon_shifts set deleted_at=now() where id='s1';
select pg_temp.ok('worker can remove own availability', (select deleted_at is not null and version=2 from krakon_shifts));

-- Manager without pay access
select pg_temp.act_as(:manager);
update krakon_timesheets set status='Approved' where id='h1';
select pg_temp.ok('manager can approve hours', (select status='Approved' from krakon_timesheets where id='h1'));
select pg_temp.ok('manager without pay permission sees no pay', (select count(*) from krakon_crew_pay)+(select count(*) from krakon_timesheet_pay)=0);
select pg_temp.denied('manager cannot link self to a crew record to see pay', format($$update krakon_crew_members set user_id=%L where id='u2'$$, :manager));
update krakon_jobs set progress='Loaded' where id='ev1';
select pg_temp.ok('jobs.edit allows editing', (select progress='Loaded' from krakon_jobs where id='ev1'));
select pg_temp.denied('jobs.edit does not allow creating', format($$insert into krakon_jobs (business_id,id) values (%L,'ev9')$$, :'biz_a'));
select pg_temp.denied('editing does not imply deleting', $$update krakon_jobs set deleted_at=now()$$);

select pg_temp.act_as(:worker);
select pg_temp.denied('approved hours are locked', $$update krakon_timesheets set minutes=9999 where id='h1'$$);

-- Conflict detection, suspended member, signed-out visitor
select pg_temp.act_as(:owner_a);
update krakon_jobs set name='First' where id='ev1' and version=2;
select pg_temp.denied('stale edit is rejected', $$update krakon_jobs set name='Second' where id='ev1' and version=2$$);
select pg_temp.act_as(:ex);
select pg_temp.ok('suspended member sees nothing', (select count(*) from krakon_jobs)+(select count(*) from krakon_crew_members)+(select count(*) from krakon_shifts)=0);
reset role; set role anon;
select pg_temp.denied('signed-out visitor is refused', $$select 1 from krakon_jobs$$);
reset role;
