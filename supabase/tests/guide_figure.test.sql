begin;
create extension if not exists pgtap with schema extensions;
select plan(5);
-- #179: the patient's choice of demonstration model, kept on the account so the phone and the web match.
insert into auth.users(id,email_confirmed_at) values('79000000-0000-0000-0000-000000000001',now()),('79000000-0000-0000-0000-000000000002',now());

set local role authenticated;
select set_config('request.jwt.claim.sub','79000000-0000-0000-0000-000000000001',true);
select is((select guide_figure from public.profiles where id='79000000-0000-0000-0000-000000000001'),null,'nothing is chosen until the patient chooses');
update public.profiles set guide_figure='female' where id='79000000-0000-0000-0000-000000000001';
select is((select guide_figure from public.profiles where id='79000000-0000-0000-0000-000000000001'),'female','a patient saves their own choice');
select throws_ok($$update public.profiles set guide_figure='robot' where id='79000000-0000-0000-0000-000000000001'$$,'23514',null,'only male or female is kept');
update public.profiles set guide_figure='male' where id='79000000-0000-0000-0000-000000000002';
reset role;
select is((select guide_figure from public.profiles where id='79000000-0000-0000-0000-000000000002'),null,'nobody changes another account''s choice');
set local role anon;
select throws_ok($$update public.profiles set guide_figure='male' where id='79000000-0000-0000-0000-000000000001'$$,'42501',null,'nobody signed out can change it');
select * from finish();
rollback;
