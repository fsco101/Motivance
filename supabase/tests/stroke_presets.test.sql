begin;
create extension if not exists pgtap with schema extensions;
select plan(8);
-- Built-in mild-stroke exercises (neck): owned by nobody, prescribable by any linked therapist, and the neck stays out of
-- therapists' own exercises. A = a therapist with patient P, B = another therapist with patient Q.
insert into auth.users(id,email_confirmed_at) values
 ('90000000-0000-0000-0000-00000000000a',now()),('90000000-0000-0000-0000-00000000000b',now()),
 ('90000000-0000-0000-0000-000000000001',now()),('90000000-0000-0000-0000-000000000002',now());
insert into public.user_roles values('90000000-0000-0000-0000-00000000000a','therapist'),('90000000-0000-0000-0000-00000000000b','therapist');
insert into public.therapist_patients(therapist_id,patient_id) values('90000000-0000-0000-0000-00000000000a','90000000-0000-0000-0000-000000000001'),
 ('90000000-0000-0000-0000-00000000000b','90000000-0000-0000-0000-000000000002');
-- A's own exercises: one on the knee, and one hand-made row naming the neck, which no therapist may prescribe.
insert into public.exercises(id,code,active,owner_id) values
 ('90100000-0000-0000-0000-000000000001','custom-preset-test-knee',true,'90000000-0000-0000-0000-00000000000a'),
 ('90100000-0000-0000-0000-000000000011','custom-preset-test-neck',true,'90000000-0000-0000-0000-00000000000a');
insert into public.exercise_versions(id,exercise_id,version,algorithm_key,definition,published) values
 ('90100000-0000-0000-0000-000000000002','90100000-0000-0000-0000-000000000001',1,'joint-angle-v1',
  '{"name":"Knee","measurement_convention":"2d_joint_degrees","measured_joint":"KNEE","instructions_en":"Bend."}',true),
 ('90100000-0000-0000-0000-000000000012','90100000-0000-0000-0000-000000000011',1,'joint-angle-v1',
  '{"name":"Neck","measurement_convention":"2d_joint_degrees","measured_joint":"NECK","instructions_en":"Tilt."}',true);

create function pg_temp.as_user(id text) returns void language sql as $$ select set_config('request.jwt.claim.sub',id,true) $$;
select is((select count(*)::int from public.exercises where code like 'stroke-%' and owner_id is null and active),2,'two built-in neck exercises, owned by nobody');
select ok(not exists(select 1 from public.exercise_versions v join public.exercises e on e.id=v.exercise_id where e.code like 'stroke-%' and not (
  v.published and v.algorithm_key='joint-angle-v1' and v.definition->>'measured_joint'='NECK' and v.definition->>'validation_status'='development'
  and v.definition ?& array['name','name_fil','instructions_en','instructions_fil','camera_view','reading','suggested']
  and v.definition->'suggested' ?& array['low_degrees','high_degrees','target_repetitions','peak_hold_ms','max_trunk_lean_degrees','minimum_cycle_ms','maximum_cycle_ms'])),
 'each is published, measures the neck, is marked as not clinically validated, and carries both languages and its suggested targets');

set local role authenticated;
select pg_temp.as_user('90000000-0000-0000-0000-00000000000b');
select is((select count(*)::int from public.exercise_versions where id in ('21000000-0000-0000-0000-000000000020','21000000-0000-0000-0000-000000000021')),2,'any therapist can read them');
select pg_temp.as_user('90000000-0000-0000-0000-00000000000a');
select lives_ok($$select public.publish_prescription('90200000-0000-0000-0000-000000000001','90200000-0000-0000-0000-000000000002','90000000-0000-0000-0000-000000000001',
 '21000000-0000-0000-0000-000000000020','left',15,30,5,'{"minimum_cycle_ms":1000,"maximum_cycle_ms":30000,"peak_hold_ms":2000,"max_trunk_lean_degrees":15}')$$,
 'a therapist prescribes chin to chest with its suggested targets');
select lives_ok($$select public.publish_prescription('90200000-0000-0000-0000-000000000003','90200000-0000-0000-0000-000000000004','90000000-0000-0000-0000-000000000001',
 '21000000-0000-0000-0000-000000000021','bilateral',35,50,5,'{"minimum_cycle_ms":1000,"maximum_cycle_ms":30000,"peak_hold_ms":2000,"max_trunk_lean_degrees":15}')$$,
 'and the neck side tilt on both sides');
select throws_ok($$select public.create_custom_exercise('90100000-0000-0000-0000-000000000021','My neck','NECK','Tilt.')$$,null,'Invalid custom exercise',
 'a therapist cannot make their own neck exercise');
select throws_ok($$select public.publish_prescription('90200000-0000-0000-0000-000000000005','90200000-0000-0000-0000-000000000006','90000000-0000-0000-0000-000000000001',
 '90100000-0000-0000-0000-000000000012','left',15,30,5)$$,'42501','Custom exercise unavailable','nor prescribe an owned row that names the neck');
select pg_temp.as_user('90000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.publish_prescription('90200000-0000-0000-0000-000000000007','90200000-0000-0000-0000-000000000008','90000000-0000-0000-0000-000000000002',
 '90100000-0000-0000-0000-000000000002','left',15,80,5)$$,'42501','Custom exercise unavailable','another therapist''s own exercise stays theirs');
select * from finish();
rollback;
