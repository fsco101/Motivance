-- Therapist demonstration videos (#178). A therapist can upload their own video for any exercise, in addition to the animated
-- demonstration, which stays. One video per therapist per exercise: a new one replaces the old. It is stored, made smaller on the
-- device, in a private bucket, and only that therapist and the patients they prescribe that exercise to, while linked, can watch it.
-- Nobody else, administrators and colleagues included (the owner's starting point in #178). Files are removed through the Storage
-- API by scripts/cleanup_chat_media.py, as session videos are.

-- 720p H.264 at about 2.5 Mbps: two minutes fit well inside 50 MB.
create function public.demo_video_limit(p_kind text) returns bigint language sql immutable set search_path='' as $$
 select case p_kind when 'video' then 52428800 when 'preview' then 204800 end
$$;
create function public.demo_video_ms() returns integer language sql immutable set search_path='' as $$ select 120500 $$;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('exercise-demo-videos','exercise-demo-videos',false,52428800,array['video/mp4','image/jpeg'])
on conflict(id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

-- One row per upload, from the moment the server agrees to it. Its ID is made on the device, so a retry is safe.
create table public.exercise_demo_videos (
 id uuid primary key,
 therapist_id uuid not null references public.profiles(id),
 exercise_id uuid not null references public.exercises(id),
 width integer not null check(width between 2 and 1280), height integer not null check(height between 2 and 1280),
 duration_ms integer not null check(duration_ms between 1 and 120500),
 media_path text not null unique, preview_path text not null unique,
 bytes bigint, preview_bytes bigint,
 created_at timestamptz not null default now(),
 published_at timestamptz,
 -- Set when the therapist removes or replaces it, or the cleanup removes the files.
 removed_at timestamptz,
 check(least(width,height)<=720)
);
-- The one video shown for each therapist and exercise.
create unique index exercise_demo_videos_live on public.exercise_demo_videos(therapist_id,exercise_id) where published_at is not null and removed_at is null;

create table public.demo_video_trash (path text primary key, queued_at timestamptz not null default now());
alter table public.demo_video_trash enable row level security;
revoke all on public.demo_video_trash from anon,authenticated;

create function public.demo_video_gone() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if old.removed_at is null then
  insert into public.demo_video_trash(path) values(old.media_path),(old.preview_path) on conflict do nothing;
 end if;
 return old;
end $$;
create trigger demo_video_gone after delete on public.exercise_demo_videos for each row execute function public.demo_video_gone();

-- Who may watch: the therapist, and each patient linked to them with an active exercise of theirs that uses this exercise.
create function public.demo_video_viewer(v public.exercise_demo_videos) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and (
  (v.therapist_id=auth.uid() and public.has_role('therapist'))
  or (exists(select 1 from public.therapist_patients l where l.therapist_id=v.therapist_id and l.patient_id=auth.uid() and l.active)
   and exists(select 1 from public.exercise_assignments a join public.prescription_versions p on p.assignment_id=a.id
    join public.exercise_versions e on e.id=p.exercise_version_id
    where a.patient_id=auth.uid() and a.therapist_id=v.therapist_id and a.active and e.exercise_id=v.exercise_id)))
$$;

alter table public.exercise_demo_videos enable row level security;
revoke all on public.exercise_demo_videos from anon,authenticated;
grant select on public.exercise_demo_videos to authenticated;
create policy demo_videos_read on public.exercise_demo_videos for select to authenticated
 using (published_at is not null and removed_at is null and public.demo_video_viewer(exercise_demo_videos));

create function public.demo_video_readable(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.exercise_demo_videos v where p_path in (v.media_path,v.preview_path) and v.removed_at is null and (
  (v.published_at is null and v.therapist_id=auth.uid() and public.is_active_user())
  or (v.published_at is not null and public.demo_video_viewer(v))))
$$;
create function public.demo_video_writable(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select public.is_active_user() and public.has_role('therapist') and exists(select 1 from public.exercise_demo_videos v where p_path in (v.media_path,v.preview_path)
  and v.therapist_id=auth.uid() and v.published_at is null and v.removed_at is null and v.created_at>now()-interval '1 hour')
$$;
create policy demo_videos_read on storage.objects for select to authenticated using (bucket_id='exercise-demo-videos' and public.demo_video_readable(name));
create policy demo_videos_upload on storage.objects for insert to authenticated with check (bucket_id='exercise-demo-videos' and public.demo_video_writable(name));

create function public.demo_video_json(v public.exercise_demo_videos) returns jsonb language sql stable set search_path='' as $$
 select jsonb_build_object('id',v.id,'therapist_id',v.therapist_id,'exercise_id',v.exercise_id,'width',v.width,'height',v.height,'duration_ms',v.duration_ms,
  'bytes',v.bytes,'media_path',v.media_path,'preview_path',v.preview_path,'published_at',v.published_at)
$$;

-- Uploading in two steps, as session videos are: first the server agrees to the file and names where it goes, then, once it is
-- stored, it is published, replacing the therapist's earlier video for that exercise.
create function public.start_demo_video(p_id uuid,p_exercise uuid,p_width integer,p_height integer,p_duration_ms integer) returns jsonb
language plpgsql security definer set search_path='' as $$
declare existing public.exercise_demo_videos; folder text;
begin
 if not public.is_active_user() or not public.has_role('therapist') then raise exception 'Therapist access required' using errcode='42501'; end if;
 select * into existing from public.exercise_demo_videos where id=p_id;
 if found then
  if existing.therapist_id<>auth.uid() or existing.exercise_id<>p_exercise or existing.published_at is not null or existing.removed_at is not null then raise exception 'demo_video_invalid'; end if;
  return jsonb_build_object('media_path',existing.media_path,'preview_path',existing.preview_path,'limit',public.demo_video_limit('video'),'preview_limit',public.demo_video_limit('preview'));
 end if;
 if not exists(select 1 from public.exercises where id=p_exercise) then raise exception 'demo_video_invalid'; end if;
 if p_width is null or p_height is null or p_duration_ms is null or p_width<2 or p_height<2 or least(p_width,p_height)>720 or greatest(p_width,p_height)>1280
  or p_duration_ms<1 or p_duration_ms>public.demo_video_ms() then raise exception 'demo_video_too_large'; end if;
 if (select count(*) from public.exercise_demo_videos where therapist_id=auth.uid() and created_at>now()-interval '1 hour')>=10 then raise exception 'demo_video_rate_limited'; end if;
 folder:=auth.uid()::text||'/'||p_id::text||'/';
 insert into public.exercise_demo_videos(id,therapist_id,exercise_id,width,height,duration_ms,media_path,preview_path)
 values(p_id,auth.uid(),p_exercise,p_width,p_height,p_duration_ms,folder||'media.mp4',folder||'preview.jpg');
 return jsonb_build_object('media_path',folder||'media.mp4','preview_path',folder||'preview.jpg','limit',public.demo_video_limit('video'),'preview_limit',public.demo_video_limit('preview'));
end $$;

-- Checks what was stored against what was agreed, then shows it in place of the therapist's earlier video for the exercise. A file
-- that breaks a limit is refused and queued for removal, so nothing is left behind.
create function public.publish_demo_video(p_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.exercise_demo_videos; media storage.objects; preview storage.objects; earlier public.exercise_demo_videos;
begin
 if not public.is_active_user() or not public.has_role('therapist') then raise exception 'Therapist access required' using errcode='42501'; end if;
 select * into v from public.exercise_demo_videos where id=p_id and therapist_id=auth.uid() for update;
 if not found or v.removed_at is not null then raise exception 'demo_video_invalid'; end if;
 if v.published_at is not null then return public.demo_video_json(v); end if;
 select * into media from storage.objects where bucket_id='exercise-demo-videos' and name=v.media_path;
 select * into preview from storage.objects where bucket_id='exercise-demo-videos' and name=v.preview_path;
 if media.id is null or preview.id is null then raise exception 'demo_video_missing'; end if;
 if coalesce((media.metadata->>'size')::bigint,0)>public.demo_video_limit('video') or coalesce(media.metadata->>'mimetype','')<>'video/mp4'
  or coalesce((preview.metadata->>'size')::bigint,0)>public.demo_video_limit('preview') or coalesce(preview.metadata->>'mimetype','')<>'image/jpeg' then
  -- Returned rather than raised, so the removal is kept.
  delete from public.exercise_demo_videos where id=v.id;
  return jsonb_build_object('refused','demo_video_too_large');
 end if;
 for earlier in select * from public.exercise_demo_videos where therapist_id=v.therapist_id and exercise_id=v.exercise_id and published_at is not null and removed_at is null for update loop
  update public.exercise_demo_videos set removed_at=now() where id=earlier.id;
  insert into public.demo_video_trash(path) values(earlier.media_path),(earlier.preview_path) on conflict do nothing;
 end loop;
 update public.exercise_demo_videos set published_at=now(),bytes=(media.metadata->>'size')::bigint,preview_bytes=(preview.metadata->>'size')::bigint
  where id=v.id returning * into v;
 return public.demo_video_json(v);
end $$;

-- The therapist takes their video for an exercise away; patients see the animated demonstration only from now on.
create function public.remove_demo_video(p_exercise uuid) returns void language plpgsql security definer set search_path='' as $$
declare v public.exercise_demo_videos;
begin
 if not public.is_active_user() or not public.has_role('therapist') then raise exception 'Therapist access required' using errcode='42501'; end if;
 for v in select * from public.exercise_demo_videos where therapist_id=auth.uid() and exercise_id=p_exercise and removed_at is null for update loop
  update public.exercise_demo_videos set removed_at=now() where id=v.id;
  insert into public.demo_video_trash(path) values(v.media_path),(v.preview_path) on conflict do nothing;
 end loop;
end $$;

-- Files to remove: removed or replaced ones, uploads abandoned for an hour, and any stored file more than an hour old that no
-- video names.
create function public.demo_video_due(p_limit integer default 200) returns text[] language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(path),array[]::text[]) from (
  select path from (
   select unnest(array[v.media_path,v.preview_path]) path from public.exercise_demo_videos v
    where v.removed_at is null and v.published_at is null and v.created_at<now()-interval '1 hour'
   union select t.path from public.demo_video_trash t
   union select o.name from storage.objects o where o.bucket_id='exercise-demo-videos' and o.created_at<now()-interval '1 hour'
    and not exists(select 1 from public.exercise_demo_videos v where o.name in (v.media_path,v.preview_path) and v.removed_at is null)) due
  order by path limit greatest(1,least(p_limit,1000))) picked
$$;

create function public.demo_video_removed(p_paths text[]) returns integer language plpgsql security definer set search_path='' as $$
declare marked integer;
begin
 update public.exercise_demo_videos set removed_at=now() where removed_at is null and media_path=any(p_paths) and preview_path=any(p_paths);
 get diagnostics marked=row_count;
 delete from public.demo_video_trash where path=any(p_paths);
 return marked;
end $$;

create function public.demo_video_usage() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('files',count(*),'bytes',coalesce(sum((metadata->>'size')::bigint),0)) from storage.objects where bucket_id='exercise-demo-videos'
$$;

revoke all on function public.demo_video_limit(text),public.demo_video_ms(),public.demo_video_gone(),public.demo_video_viewer(public.exercise_demo_videos),
 public.demo_video_readable(text),public.demo_video_writable(text),public.demo_video_json(public.exercise_demo_videos),
 public.start_demo_video(uuid,uuid,integer,integer,integer),public.publish_demo_video(uuid),public.remove_demo_video(uuid),
 public.demo_video_due(integer),public.demo_video_removed(text[]),public.demo_video_usage() from public,anon,authenticated;
grant execute on function public.start_demo_video(uuid,uuid,integer,integer,integer),public.publish_demo_video(uuid),public.remove_demo_video(uuid) to authenticated;
-- The storage and row policies call these as the signed-in person.
grant execute on function public.demo_video_readable(text),public.demo_video_writable(text),public.demo_video_viewer(public.exercise_demo_videos) to authenticated;
-- The cleanup script, with the service key.
grant execute on function public.demo_video_due(integer),public.demo_video_removed(text[]),public.demo_video_usage() to service_role;
