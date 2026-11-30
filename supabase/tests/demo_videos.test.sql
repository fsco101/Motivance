begin;
create extension if not exists pgtap with schema extensions;
select plan(20);
-- #178: a therapist's own demonstration video for an exercise, watched only by that therapist and the patients they prescribe it to.
-- A = the therapist, B = another therapist. P = A's patient with the exercise, Q = A's patient without it, S = link with A ended,
-- R = a patient with no therapist. E1 = the exercise, E2 = another one.
insert into auth.users(id,email_confirmed_at) values
 ('78000000-0000-0000-0000-00000000000a',now()),('78000000-0000-0000-0000-00000000000b',now()),
 ('78000000-0000-0000-0000-000000000001',now()),('78000000-0000-0000-0000-000000000002',now()),
 ('78000000-0000-0000-0000-000000000003',now()),('78000000-0000-0000-0000-000000000004',now());
insert into public.user_roles values('78000000-0000-0000-0000-00000000000a','therapist'),('78000000-0000-0000-0000-00000000000b','therapist');
insert into public.therapist_patients(therapist_id,patient_id,active) values('78000000-0000-0000-0000-00000000000a','78000000-0000-0000-0000-000000000001',true),
 ('78000000-0000-0000-0000-00000000000a','78000000-0000-0000-0000-000000000002',true),('78000000-0000-0000-0000-00000000000a','78000000-0000-0000-0000-000000000003',true);
insert into public.exercises(id,code,active) values('78100000-0000-0000-0000-000000000001','demo-test-1',true),('78100000-0000-0000-0000-000000000011','demo-test-2',true);
insert into public.exercise_versions(id,exercise_id,version,algorithm_key,definition,published) values
 ('78100000-0000-0000-0000-000000000002','78100000-0000-0000-0000-000000000001',1,'demo-test','{}',true),
 ('78100000-0000-0000-0000-000000000012','78100000-0000-0000-0000-000000000011',1,'demo-test','{}',true);
insert into public.exercise_assignments(id,patient_id,therapist_id) values
 ('78100000-0000-0000-0000-000000000003','78000000-0000-0000-0000-000000000001','78000000-0000-0000-0000-00000000000a'),
 ('78100000-0000-0000-0000-000000000013','78000000-0000-0000-0000-000000000002','78000000-0000-0000-0000-00000000000a'),
 ('78100000-0000-0000-0000-000000000023','78000000-0000-0000-0000-000000000003','78000000-0000-0000-0000-00000000000a');
insert into public.prescription_versions(id,assignment_id,patient_id,exercise_version_id,version,side,minimum_degrees,maximum_degrees,target_repetitions,created_by) values
 ('78100000-0000-0000-0000-000000000004','78100000-0000-0000-0000-000000000003','78000000-0000-0000-0000-000000000001','78100000-0000-0000-0000-000000000002',1,'left',10,90,5,'78000000-0000-0000-0000-00000000000a'),
 ('78100000-0000-0000-0000-000000000014','78100000-0000-0000-0000-000000000013','78000000-0000-0000-0000-000000000002','78100000-0000-0000-0000-000000000012',1,'left',10,90,5,'78000000-0000-0000-0000-00000000000a'),
 ('78100000-0000-0000-0000-000000000024','78100000-0000-0000-0000-000000000023','78000000-0000-0000-0000-000000000003','78100000-0000-0000-0000-000000000002',1,'left',10,90,5,'78000000-0000-0000-0000-00000000000a');
-- S had the exercise, then the link ended.
update public.therapist_patients set active=false where patient_id='78000000-0000-0000-0000-000000000003';

create function pg_temp.as_user(id text) returns void language sql as $$ select set_config('request.jwt.claim.sub',id,true) $$;
create function pg_temp.store(path text,size bigint,mime text) returns void language sql as $$
 insert into storage.objects(bucket_id,name,metadata) values('exercise-demo-videos',path,jsonb_build_object('size',size,'mimetype',mime))
$$;
create function pg_temp.seen() returns bigint language sql as $$ select count(*) from public.exercise_demo_videos where exercise_id='78100000-0000-0000-0000-000000000001' $$;

set local role authenticated;
select pg_temp.as_user('78000000-0000-0000-0000-000000000001');
select throws_ok($$select public.start_demo_video('78200000-0000-0000-0000-000000000001','78100000-0000-0000-0000-000000000001',1280,720,60000)$$,'42501',null,'a patient cannot upload a demonstration');

select pg_temp.as_user('78000000-0000-0000-0000-00000000000a');
select is(public.start_demo_video('78200000-0000-0000-0000-000000000001','78100000-0000-0000-0000-000000000001',1280,720,60000)->>'media_path',
 '78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000001/media.mp4','the therapist is given a place in their own folder');
select throws_ok($$select public.start_demo_video('78200000-0000-0000-0000-000000000009','78100000-0000-0000-0000-000000000001',1920,1080,60000)$$,null,'demo_video_too_large','larger than 720p is refused');
select throws_ok($$select public.start_demo_video('78200000-0000-0000-0000-000000000009','78100000-0000-0000-0000-000000000001',1280,720,180000)$$,null,'demo_video_too_large','longer than two minutes is refused');
select throws_ok($$select public.publish_demo_video('78200000-0000-0000-0000-000000000001')$$,null,'demo_video_missing','nothing is published before its files are stored');
reset role;
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000001/media.mp4',30000000,'video/mp4');
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000001/preview.jpg',50000,'image/jpeg');
set local role authenticated;
select pg_temp.as_user('78000000-0000-0000-0000-00000000000b');
select throws_ok($$select public.publish_demo_video('78200000-0000-0000-0000-000000000001')$$,null,'demo_video_invalid','another therapist cannot publish it');
select pg_temp.as_user('78000000-0000-0000-0000-00000000000a');
select isnt(public.publish_demo_video('78200000-0000-0000-0000-000000000001')->>'published_at',null,'the therapist publishes it once stored');
select is(pg_temp.seen(),1::bigint,'the therapist sees their own video');

select pg_temp.as_user('78000000-0000-0000-0000-000000000001');
select is(pg_temp.seen(),1::bigint,'their patient with that exercise sees it');
select ok(public.demo_video_readable('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000001/media.mp4'),'and may open its file');
select pg_temp.as_user('78000000-0000-0000-0000-000000000002');
select is(pg_temp.seen(),0::bigint,'their patient without that exercise does not');
select pg_temp.as_user('78000000-0000-0000-0000-000000000003');
select is(pg_temp.seen(),0::bigint,'a patient whose link ended does not');
select pg_temp.as_user('78000000-0000-0000-0000-000000000004');
select is(pg_temp.seen(),0::bigint,'a patient with no link does not');
select ok(not public.demo_video_readable('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000001/media.mp4'),'nor open its file');
select pg_temp.as_user('78000000-0000-0000-0000-00000000000b');
select is(pg_temp.seen(),0::bigint,'another therapist does not');

-- A new video replaces the old one; a file over the limit is refused and nothing is left behind.
select pg_temp.as_user('78000000-0000-0000-0000-00000000000a');
select public.start_demo_video('78200000-0000-0000-0000-000000000002','78100000-0000-0000-0000-000000000001',720,1280,30000);
select public.start_demo_video('78200000-0000-0000-0000-000000000003','78100000-0000-0000-0000-000000000001',720,1280,30000);
reset role;
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000002/media.mp4',1000000,'video/mp4');
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000002/preview.jpg',5000,'image/jpeg');
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000003/media.mp4',60000000,'video/mp4');
select pg_temp.store('78000000-0000-0000-0000-00000000000a/78200000-0000-0000-0000-000000000003/preview.jpg',5000,'image/jpeg');
set local role authenticated;
select pg_temp.as_user('78000000-0000-0000-0000-00000000000a');
select is(public.publish_demo_video('78200000-0000-0000-0000-000000000003')->>'refused','demo_video_too_large','a file over 50 MB is refused');
select public.publish_demo_video('78200000-0000-0000-0000-000000000002');
select is((select id::text from public.exercise_demo_videos where exercise_id='78100000-0000-0000-0000-000000000001'),'78200000-0000-0000-0000-000000000002','only the newest one is shown');
reset role;
select is((select count(*) from public.demo_video_trash where path like '%78200000-0000-0000-0000-000000000001%'),2::bigint,'the replaced files are queued for removal');

set local role authenticated;
select pg_temp.as_user('78000000-0000-0000-0000-00000000000a');
select public.remove_demo_video('78100000-0000-0000-0000-000000000001');
select pg_temp.as_user('78000000-0000-0000-0000-000000000001');
select is(pg_temp.seen(),0::bigint,'once removed, the patient no longer sees it');
set local role anon;
select throws_ok($$select public.start_demo_video('78200000-0000-0000-0000-000000000005','78100000-0000-0000-0000-000000000001',1280,720,6000)$$,'42501',null,'nobody signed out can upload');
select * from finish();
rollback;
