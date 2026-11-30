-- #180: for each exercise, a patient follows either their therapist's demonstration video (#178) or the animated demonstration. The
-- choice is per exercise and kept on the account, so the phone and the web match. With no choice, the video shows first; with no
-- video, the animation shows and nothing is asked.
create table public.exercise_demo_choices (
 patient_id uuid not null references public.patients(id),
 exercise_id uuid not null references public.exercises(id),
 source text not null check(source in ('video','animation')),
 updated_at timestamptz not null default now(),
 primary key(patient_id,exercise_id)
);
alter table public.exercise_demo_choices enable row level security;
revoke all on public.exercise_demo_choices from anon,authenticated;

create function public.set_demo_choice(p_exercise uuid,p_source text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not public.is_active_user() or not exists(select 1 from public.patients where id=auth.uid()) then raise exception 'Patient access required' using errcode='42501'; end if;
 if p_source is null or p_source not in ('video','animation') or not exists(select 1 from public.exercises where id=p_exercise) then raise exception 'demo_choice_invalid'; end if;
 insert into public.exercise_demo_choices(patient_id,exercise_id,source) values(auth.uid(),p_exercise,p_source)
 on conflict(patient_id,exercise_id) do update set source=excluded.source,updated_at=now();
end $$;

-- For each of the patient's active prescriptions whose therapist has a video for that exercise: the prescription, the video, and
-- the patient's choice. Only the prescribing therapist's video, so a patient with two therapists sees the right one.
create function public.my_exercise_demos() returns jsonb language sql stable security definer set search_path='' as $$
 select coalesce(jsonb_agg(jsonb_build_object('prescription_version_id',p.id,'exercise_id',e.exercise_id,'video',public.demo_video_json(v),'choice',c.source)
  order by p.id),'[]'::jsonb)
 from public.exercise_assignments a
 join public.prescription_versions p on p.assignment_id=a.id
 join public.exercise_versions e on e.id=p.exercise_version_id
 join public.exercise_demo_videos v on v.therapist_id=a.therapist_id and v.exercise_id=e.exercise_id and v.published_at is not null and v.removed_at is null
 left join public.exercise_demo_choices c on c.patient_id=a.patient_id and c.exercise_id=e.exercise_id
 where public.is_active_user() and a.patient_id=auth.uid() and a.active
  and exists(select 1 from public.therapist_patients l where l.therapist_id=a.therapist_id and l.patient_id=a.patient_id and l.active)
$$;

revoke all on function public.set_demo_choice(uuid,text),public.my_exercise_demos() from public,anon,authenticated;
grant execute on function public.set_demo_choice(uuid,text),public.my_exercise_demos() to authenticated;
