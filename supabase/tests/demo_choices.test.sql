begin;
create extension if not exists pgtap with schema extensions;
select plan(11);
-- #180: for each exercise, the patient follows their therapist's video or the animated demonstration, remembered on the account.
-- A = the therapist, B = another therapist with a video for the same exercise. P = A's patient, Q = another patient of A without it.
insert into auth.users(id,email_confirmed_at) values
 ('80000000-0000-0000-0000-00000000000a',now()),('80000000-0000-0000-0000-00000000000b',now()),
 ('80000000-0000-0000-0000-000000000001',now()),('80000000-0000-0000-0000-000000000002',now());
insert into public.user_roles values('80000000-0000-0000-0000-00000000000a','therapist'),('80000000-0000-0000-0000-00000000000b','therapist');
insert into public.therapist_patients(therapist_id,patient_id) values('80000000-0000-0000-0000-00000000000a','80000000-0000-0000-0000-000000000001'),
 ('80000000-0000-0000-0000-00000000000a','80000000-0000-0000-0000-000000000002');
insert into public.exercises(id,code,active) values('80100000-0000-0000-0000-000000000001','choice-test-1',true),('80100000-0000-0000-0000-000000000011','choice-test-2',true);
insert into public.exercise_versions(id,exercise_id,version,algorithm_key,definition,published) values
 ('80100000-0000-0000-0000-000000000002','80100000-0000-0000-0000-000000000001',1,'demo-test','{}',true),
 ('80100000-0000-0000-0000-000000000012','80100000-0000-0000-0000-000000000011',1,'demo-test','{}',true);
insert into public.exercise_assignments(id,patient_id,therapist_id) values
 ('80100000-0000-0000-0000-000000000003','80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-00000000000a'),
 ('80100000-0000-0000-0000-000000000013','80000000-0000-0000-0000-000000000001','80000000-0000-0000-0000-00000000000a');
insert into public.prescription_versions(id,assignment_id,patient_id,exercise_version_id,version,side,minimum_degrees,maximum_degrees,target_repetitions,created_by) values
 ('80100000-0000-0000-0000-000000000004','80100000-0000-0000-0000-000000000003','80000000-0000-0000-0000-000000000001','80100000-0000-0000-0000-000000000002',1,'left',10,90,5,'80000000-0000-0000-0000-00000000000a'),
 ('80100000-0000-0000-0000-000000000014','80100000-0000-0000-0000-000000000013','80000000-0000-0000-0000-000000000001','80100000-0000-0000-0000-000000000012',1,'left',10,90,5,'80000000-0000-0000-0000-00000000000a');
-- A's video for the first exercise, and B's for the same one, which P must not be given.
insert into public.exercise_demo_videos(id,therapist_id,exercise_id,width,height,duration_ms,media_path,preview_path,published_at) values
 ('80200000-0000-0000-0000-000000000001','80000000-0000-0000-0000-00000000000a','80100000-0000-0000-0000-000000000001',1280,720,30000,'a/1/media.mp4','a/1/preview.jpg',now()),
 ('80200000-0000-0000-0000-000000000002','80000000-0000-0000-0000-00000000000b','80100000-0000-0000-0000-000000000001',1280,720,30000,'b/2/media.mp4','b/2/preview.jpg',now());

create function pg_temp.as_user(id text) returns void language sql as $$ select set_config('request.jwt.claim.sub',id,true) $$;
set local role authenticated;
select pg_temp.as_user('80000000-0000-0000-0000-000000000001');
select is(jsonb_array_length(public.my_exercise_demos()),1,'only the exercise with a video from its own therapist is listed');
select is(public.my_exercise_demos()->0->>'prescription_version_id','80100000-0000-0000-0000-000000000004','by the prescription the patient opens');
select is(public.my_exercise_demos()->0->'video'->>'id','80200000-0000-0000-0000-000000000001','with the prescribing therapist''s video, not another''s');
select is(public.my_exercise_demos()->0->>'choice',null,'nothing chosen yet, so the video shows first');
select lives_ok($$select public.set_demo_choice('80100000-0000-0000-0000-000000000001','animation')$$,'the patient chooses the animation');
select is(public.my_exercise_demos()->0->>'choice','animation','and it is remembered');
select lives_ok($$select public.set_demo_choice('80100000-0000-0000-0000-000000000001','video')$$,'and can switch back');
select is(public.my_exercise_demos()->0->>'choice','video','to the video');
select throws_ok($$select public.set_demo_choice('80100000-0000-0000-0000-000000000001','hologram')$$,null,'demo_choice_invalid','only the video or the animation');
select pg_temp.as_user('80000000-0000-0000-0000-000000000002');
select is(jsonb_array_length(public.my_exercise_demos()),0,'another patient is given nothing');
set local role anon;
select throws_ok($$select public.my_exercise_demos()$$,'42501',null,'nobody signed out can ask');
select * from finish();
rollback;
