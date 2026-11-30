begin;
create extension if not exists pgtap with schema extensions;
select plan(5);
-- #177: the patient's voice-over language, kept on the account so the phone and the web speak the same one.
insert into auth.users(id,email_confirmed_at) values('77000000-0000-0000-0000-000000000001',now()),('77000000-0000-0000-0000-000000000002',now());

set local role authenticated;
select set_config('request.jwt.claim.sub','77000000-0000-0000-0000-000000000001',true);
select is((select voice_language from public.profiles where id='77000000-0000-0000-0000-000000000001'),null,'until chosen, the voice follows the app language');
update public.profiles set voice_language='fil' where id='77000000-0000-0000-0000-000000000001';
select is((select voice_language from public.profiles where id='77000000-0000-0000-0000-000000000001'),'fil','a patient chooses Tagalog for themselves');
select throws_ok($$update public.profiles set voice_language='es' where id='77000000-0000-0000-0000-000000000001'$$,'23514',null,'only English or Tagalog is kept');
update public.profiles set voice_language='en' where id='77000000-0000-0000-0000-000000000002';
reset role;
select is((select voice_language from public.profiles where id='77000000-0000-0000-0000-000000000002'),null,'nobody changes another account''s voice');
set local role anon;
select throws_ok($$update public.profiles set voice_language='en' where id='77000000-0000-0000-0000-000000000001'$$,'42501',null,'nobody signed out can change it');
select * from finish();
rollback;
