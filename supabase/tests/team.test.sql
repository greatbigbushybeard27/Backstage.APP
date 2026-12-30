-- Invitations, approval, shift acceptance and the remaining records.
-- Runs after core_records.test.sql in the same session.
create function pg_temp.fails(label text, q text, why text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm not ilike '%'||why||'%' then raise exception 'FAIL: % (got: %)', label, sqlerrm; end if;
    raise notice 'ok - %', label; return; end;
  raise exception 'FAIL (allowed): %', label;
end $$;
\set mgr2 '''00000000-0000-0000-0000-0000000000a1'''
\set new1 '''00000000-0000-0000-0000-0000000000a2'''
\set new2 '''00000000-0000-0000-0000-0000000000a3'''
\set new3 '''00000000-0000-0000-0000-0000000000a4'''
insert into auth.users values (:mgr2,'mgr@example.com'),(:new1,'new1@example.com'),(:new2,'new2@example.com'),(:new3,'new3@example.com');
select pg_temp.ok('existing and new businesses get staff roles',
  (select count(*)=10 from krakon_business_roles where role_key in ('manager','supervisor','warehouse','driver','crew')));
select id as r_mgr from krakon_business_roles where business_id=:'biz_a' and role_key='manager' \gset
select id as r_std from krakon_business_roles where business_id=:'biz_a' and role_key='crew' \gset
select id as r_owner from krakon_business_roles where business_id=:'biz_a' and role_key='owner' \gset
insert into krakon_business_roles (business_id,role_key,name) values (:'biz_a','payroll','Payroll') returning id as r_pay \gset
insert into krakon_role_permissions (business_id,role_id,permission_key) values (:'biz_a',:'r_pay','crew.pay.manage');
insert into krakon_business_memberships (business_id,user_id,role_id) values (:'biz_a',:mgr2,:'r_mgr');
insert into krakon_crew_members (business_id,id,name) values (:'biz_a','p1','Pat Personal'),(:'biz_a','p2','Unlinked');
insert into krakon_crew_pay (business_id,crew_id,standard_rate) values (:'biz_a','p1',20);

set role authenticated;
select pg_temp.act_as(:mgr2);
select krakon_create_invite(:'biz_a',:'r_std')->>'token' as team \gset
select krakon_create_invite(:'biz_a',:'r_std','p1')->>'token' as old_personal \gset
select krakon_create_invite(:'biz_a',:'r_std','p1')->>'token' as personal \gset
select pg_temp.denied('manager cannot invite an owner', format('select krakon_create_invite(%L,%L)',:'biz_a',:'r_owner'));
select pg_temp.denied('manager cannot invite someone to more access than they have', format('select krakon_create_invite(%L,%L)',:'biz_a',:'r_pay'));
select pg_temp.denied('manager cannot promote themselves', format('update krakon_business_memberships set role_id=%L where user_id=%L',:'r_pay',:mgr2));
select pg_temp.denied('invitation secrets cannot be read back', 'select token_hash from krakon_invite_links');
select pg_temp.act_as(:worker);
select pg_temp.denied('crew cannot create invitations', format('select krakon_create_invite(%L,%L)',:'biz_a',:'r_std'));
select pg_temp.ok('crew cannot list invitations', (select count(id)=0 from krakon_invite_links));

reset role; set role anon;
select pg_temp.ok('a visitor sees who invited them', krakon_preview_invite(:'personal') = '{"business":"Existing A","role":"Crew","personal":true,"name":"Pat Personal"}');
select pg_temp.ok('a made-up link shows nothing', krakon_preview_invite('nope') is null);
select pg_temp.ok('a replaced personal link stops working', krakon_preview_invite(:'old_personal') is null);
select pg_temp.denied('a visitor must sign in to join', format('select krakon_accept_invite(%L)',:'team'));

reset role; set role authenticated;
select pg_temp.act_as(:new1);
select pg_temp.ok('personal link joins straight away', krakon_accept_invite(:'personal','Pat')->>'status'='active');
select pg_temp.ok('and sees only their own record and pay', (select string_agg(id,',')='p1' from krakon_crew_members) and (select standard_rate=20 from krakon_crew_pay));
select pg_temp.ok('opening it again is harmless', krakon_accept_invite(:'personal')->>'status'='active');
select pg_temp.denied('a joiner cannot link another crew record', format('update krakon_crew_members set user_id=%L where id=%L',:new1,'p2'));
select pg_temp.act_as(:new2);
select pg_temp.fails('personal link works once', format('select krakon_accept_invite(%L)',:'personal'), 'already used');
select pg_temp.ok('team link waits for approval', krakon_accept_invite(:'team','Nia New')->>'status'='waiting');
select pg_temp.ok('someone waiting sees nothing', (select count(*) from krakon_jobs)+(select count(*) from krakon_crew_members)=0);
select id as waiting from krakon_business_memberships where user_id=:new2 \gset
select pg_temp.denied('someone waiting cannot approve themselves', format('select krakon_review_member(%L,true)',:'waiting'));
select pg_temp.denied('nor activate their own membership', format('update krakon_business_memberships set status=%L where user_id=%L','active',:new2));
select pg_temp.act_as(:new3);
select krakon_accept_invite(:'team','Unknown Person');
select id as waiting3 from krakon_business_memberships where user_id=:new3 \gset

select pg_temp.act_as(:owner_b);
select pg_temp.denied('another business cannot approve them', format('select krakon_review_member(%L,true)',:'waiting'));
select pg_temp.act_as(:mgr2);
select pg_temp.denied('approval cannot exceed the approver''s access', format('select krakon_review_member(%L,true,%L)',:'waiting',:'r_pay'));
select krakon_review_member(:'waiting',true);
select pg_temp.ok('approval creates a linked crew record', (select count(*)=1 from krakon_crew_members where name='Nia New' and user_id=:new2));
select krakon_review_member(:'waiting3',false);
select pg_temp.ok('declining removes the request', (select count(*)=0 from krakon_business_memberships where user_id=:new3));
update krakon_invite_links set revoked_at=now() where crew_id is null;
select pg_temp.act_as(:new3);
select pg_temp.fails('a link that was turned off stops working', format('select krakon_accept_invite(%L)',:'team'), 'expired');
select pg_temp.act_as(:mgr2);
update krakon_business_memberships set status='suspended' where user_id=:new2;
select krakon_create_invite(:'biz_a',:'r_std')->>'token' as team2 \gset
select pg_temp.act_as(:new2);
select pg_temp.ok('removing access takes effect at once', (select count(*)=0 from krakon_crew_members));
select pg_temp.fails('and a new link does not get round it', format('select krakon_accept_invite(%L)',:'team2'), 'removed');
select pg_temp.act_as(:owner_a);
update krakon_business_memberships set status='active' where user_id=:new2;

-- Shifts
insert into krakon_shift_requests (business_id,id,title,status,start_date,end_date,details) values
  (:'biz_a','sr1','Build crew','Open','2027-05-01','2027-05-02','{"requestType":"quota","quota":1,"applications":[]}'),
  (:'biz_a','sr2','Clash','Open','2027-05-02','2027-05-02','{"requestType":"open","quota":null}');
select pg_temp.act_as(:new1);
select krakon_respond_shift(:'biz_a','sr1',true);
select pg_temp.ok('accepting books each day', (select count(*)=2 from krakon_shifts where request_id='sr1' and status='Accepted'));
select pg_temp.ok('and closes the shift when full', (select status='Full' and details->'applications'->0->>'name'='Pat Personal' from krakon_shift_requests where id='sr1'));
select pg_temp.fails('cannot be double-booked', format('select krakon_respond_shift(%L,%L,true)',:'biz_a','sr2'), 'already booked');
select pg_temp.denied('crew still cannot edit shifts directly', $$update krakon_shift_requests set status='Closed'$$);
select pg_temp.act_as(:new2);
select pg_temp.fails('a full shift cannot be taken', format('select krakon_respond_shift(%L,%L,true)',:'biz_a','sr1'), 'no longer open');
select pg_temp.fails('cannot withdraw for someone else', format('select krakon_respond_shift(%L,%L,false)',:'biz_a','sr1'), 'have not accepted');
select pg_temp.act_as(:new1);
select krakon_respond_shift(:'biz_a','sr1',false);
select pg_temp.ok('withdrawing reopens the shift', (select status='Open' from krakon_shift_requests where id='sr1')
  and (select count(*)=0 from krakon_shifts where request_id='sr1' and deleted_at is null));
select pg_temp.act_as(:owner_b);
select pg_temp.denied('another business cannot accept it', format('select krakon_respond_shift(%L,%L,true)',:'biz_a','sr1'));

-- Remaining records
select pg_temp.act_as(:new1);
insert into krakon_expense_claims (business_id,id,crew_id,amount) values (:'biz_a','c1','p1',12.5);
select pg_temp.denied('crew cannot approve their own claim', $$update krakon_expense_claims set status='Approved' where id='c1'$$);
select pg_temp.denied('crew cannot claim as someone else', format($$insert into krakon_expense_claims (business_id,id,crew_id) values (%L,'c2','u2')$$,:'biz_a'));
insert into krakon_rota_notes (business_id,id,crew_id,note) values (:'biz_a','n1','p1','Dentist');
select pg_temp.act_as(:new2);
select pg_temp.ok('claims and notes are private from other crew', (select count(*) from krakon_expense_claims)+(select count(*) from krakon_rota_notes)=0);
select pg_temp.act_as(:owner_a);
update krakon_expense_claims set status='Approved' where id='c1';
insert into krakon_rates (business_id,id,name,day_rate) values (:'biz_a','r1','PA',50);
insert into krakon_app_settings (business_id,id) values (:'biz_a','pricing'),(:'biz_a','lists');
insert into krakon_vehicle_hires (business_id,id,customer_name) values (:'biz_a','vh1','Private Customer');
insert into krakon_portaloo_jobs (business_id,id,name) values (:'biz_a','pj1','Seafront');
select pg_temp.act_as(:new1);
select pg_temp.denied('approved claims are locked', $$update krakon_expense_claims set amount=999 where id='c1'$$);
select pg_temp.ok('crew see jobs but not prices or vehicle hires', (select count(*)=1 from krakon_portaloo_jobs)
  and (select count(*) from krakon_rates)+(select count(*) from krakon_vehicle_hires)=0 and (select string_agg(id,',')='lists' from krakon_app_settings));
select pg_temp.act_as(:owner_b);
select pg_temp.ok('another business sees none of it', (select count(*) from krakon_portaloo_jobs)+(select count(*) from krakon_rates)
  +(select count(*) from krakon_expense_claims)+(select count(*) from krakon_app_settings)+(select count(*) from krakon_vehicle_hires)=0);
reset role; set role anon;
select pg_temp.denied('signed-out visitor is refused the new records', $$select 1 from krakon_vehicle_hires$$);
reset role;
delete from krakon_app_settings; -- run.sh loads its own next
