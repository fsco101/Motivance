-- Built-in mild-stroke exercises, starting with the neck (docs/superpowers/specs/2026-12-06-stroke-exercise-presets-design.md).
-- They reuse the joint-angle measurement (joint-angle-v1) but belong to nobody, so every therapist can prescribe them.
-- The definition also carries suggested starting targets the assign forms fill in, the camera view the guide character
-- uses, how reliably the camera reads it, and a Filipino name. None of it is clinically validated.

-- Unchanged from 202611110001_bilateral_sets.sql except the exercise check: a therapist's own exercise names a limb joint;
-- a built-in one (no owner) may also measure the neck.
create or replace function public.publish_prescription(p_assignment uuid,p_version uuid,p_patient uuid,p_exercise uuid,p_side text,p_low numeric,p_high numeric,p_repetitions integer,p_parameters jsonb default '{}')
returns uuid language plpgsql security definer set search_path='' as $$
declare exercise public.exercise_versions; existing public.prescription_versions; assignment public.exercise_assignments; next_version integer;
begin
 if not public.can_prescribe(p_patient) then raise exception 'Assigned therapist required' using errcode='42501'; end if;
 if p_side is null or p_side not in ('left','right','bilateral') or p_low is null or p_high is null or p_low<0 or p_high>180 or p_high<=p_low+10
 or p_low='NaN'::numeric or p_high='NaN'::numeric or p_repetitions is null or p_repetitions not between 1 and 1000
 or jsonb_typeof(p_parameters) is distinct from 'object' then raise exception 'Invalid prescription parameters'; end if;
 select v.* into exercise from public.exercise_versions v join public.exercises e on e.id=v.exercise_id where v.id=p_exercise and v.published and e.active;
 if not found or exercise.algorithm_key not in ('elbow-flexion-v1','shoulder-abduction-v1','joint-angle-v1')
 or exercise.definition->>'measurement_convention' is distinct from (case exercise.algorithm_key when 'elbow-flexion-v1' then '2d_flexion_degrees' when 'shoulder-abduction-v1' then '2d_abduction_degrees' else '2d_joint_degrees' end)
 then raise exception 'Unsupported exercise'; end if;
 if exercise.algorithm_key='joint-angle-v1' and not exists(select 1 from public.exercises e where e.id=exercise.exercise_id and (
   (e.owner_id=auth.uid() and exercise.definition->>'measured_joint' in ('SHOULDER','ELBOW','WRIST','HIP','KNEE','ANKLE'))
   or (e.owner_id is null and exercise.definition->>'measured_joint' in ('SHOULDER','ELBOW','WRIST','HIP','KNEE','ANKLE','NECK'))))
 then raise exception 'Custom exercise unavailable' using errcode='42501'; end if;
 if coalesce((p_parameters->>'minimum_cycle_ms')::integer,600) not between 100 and 30000
 or coalesce((p_parameters->>'maximum_cycle_ms')::integer,30000)<=coalesce((p_parameters->>'minimum_cycle_ms')::integer,600)
 or coalesce((p_parameters->>'maximum_cycle_ms')::integer,30000)>300000
 or coalesce((p_parameters->>'peak_hold_ms')::integer,100) not between 0 and 5000
 or coalesce((p_parameters->>'max_trunk_lean_degrees')::numeric,20) not between 0 and 90
 or coalesce((p_parameters->>'confidence')::numeric,.7) not between .1 and 1
 or exists(select 1 from jsonb_object_keys(p_parameters) k where k not in ('minimum_cycle_ms','maximum_cycle_ms','peak_hold_ms','max_trunk_lean_degrees','confidence','focus_joint','side_seconds'))
 or (p_parameters ? 'side_seconds' and (jsonb_typeof(p_parameters->'side_seconds') is distinct from 'number'
  or (p_parameters->>'side_seconds')::numeric<>trunc((p_parameters->>'side_seconds')::numeric)
  or (p_parameters->>'side_seconds')::numeric not between 15 and 1800))
 or (p_parameters ? 'focus_joint' and (jsonb_typeof(p_parameters->'focus_joint') is distinct from 'string' or p_parameters->>'focus_joint' not in ('SHOULDER','ELBOW','WRIST','HIP','KNEE','ANKLE')))
 then raise exception 'Unsupported form/timing parameters'; end if;
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_assignment::text,0));
 select * into existing from public.prescription_versions where id=p_version;
 if found then
   if existing.created_by=auth.uid() and existing.assignment_id=p_assignment and existing.patient_id=p_patient and existing.exercise_version_id=p_exercise
      and existing.side=p_side and existing.minimum_degrees=p_low and existing.maximum_degrees=p_high and existing.target_repetitions=p_repetitions and existing.parameters=p_parameters
   then return existing.id; end if;
   raise exception 'Prescription request ID conflict' using errcode='23505';
 end if;
 select * into assignment from public.exercise_assignments where id=p_assignment;
 if found then
   if assignment.therapist_id<>auth.uid() or assignment.patient_id<>p_patient or not assignment.active then raise exception 'Assignment unavailable' using errcode='42501'; end if;
 else
   insert into public.exercise_assignments(id,patient_id,therapist_id) values(p_assignment,p_patient,auth.uid());
 end if;
 select coalesce(max(version),0)+1 into next_version from public.prescription_versions where assignment_id=p_assignment;
 insert into public.prescription_versions(id,assignment_id,patient_id,exercise_version_id,version,side,minimum_degrees,maximum_degrees,target_repetitions,created_by,parameters)
 values(p_version,p_assignment,p_patient,p_exercise,next_version,p_side,p_low,p_high,p_repetitions,auth.uid(),p_parameters);
 return p_version;
end $$;

-- Fixed IDs: 20000000-…-0000000000NN for the exercise and 21000000-…-0000000000NN for its first version, NN from the design's
-- catalogue table. The other presets (03-19) follow in a later migration.
insert into public.exercises(id,code,active) values
 ('20000000-0000-0000-0000-000000000020','stroke-neck-flexion',true),
 ('20000000-0000-0000-0000-000000000021','stroke-neck-side-tilt',true)
on conflict (id) do nothing;

insert into public.exercise_versions(id,exercise_id,version,algorithm_key,definition,published) values
 ('21000000-0000-0000-0000-000000000020','20000000-0000-0000-0000-000000000020',1,'joint-angle-v1',jsonb_build_object(
  'name','Seated chin to chest','name_fil','Baba papunta sa dibdib, nakaupo',
  'measured_joint','NECK','measurement_convention','2d_joint_degrees','validation_status','development',
  'camera_view','side','reading','limited',
  'suggested',jsonb_build_object('low_degrees',15,'high_degrees',30,'target_repetitions',5,'peak_hold_ms',2000,'max_trunk_lean_degrees',15,'minimum_cycle_ms',1000,'maximum_cycle_ms',30000),
  'instructions_en','Sit tall on a sturdy chair with the camera beside you at shoulder height, and turn the side you are assigned toward it. Keep the side of your head, your shoulder and your hip in view. Slowly lower your chin toward your chest, hold, then lift your head back up. Move your head slowly and never force it. Stop if you feel pain or dizziness.',
  'instructions_fil','Umupo nang tuwid sa matibay na upuan, nasa tabi mo ang camera na kapantay ng balikat, at iharap dito ang panig na itinakda sa iyo. Panatilihing nakikita ang gilid ng iyong ulo, balikat at balakang. Dahan-dahang ibaba ang baba papunta sa dibdib, manatili, saka iangat muli ang ulo. Igalaw nang dahan-dahan ang ulo at huwag itong pilitin. Huminto kung makaramdam ng sakit o pagkahilo.'),true),
 ('21000000-0000-0000-0000-000000000021','20000000-0000-0000-0000-000000000021',1,'joint-angle-v1',jsonb_build_object(
  'name','Seated neck side tilt','name_fil','Pagkiling ng ulo sa gilid, nakaupo',
  'measured_joint','NECK','measurement_convention','2d_joint_degrees','validation_status','development',
  'camera_view','front','reading','limited',
  'suggested',jsonb_build_object('low_degrees',35,'high_degrees',50,'target_repetitions',5,'peak_hold_ms',2000,'max_trunk_lean_degrees',15,'minimum_cycle_ms',1000,'maximum_cycle_ms',30000),
  'instructions_en','Sit tall on a sturdy chair facing the camera, with your head, shoulders and hips in view. The side you are assigned is the side of the neck that stretches: slowly tilt your head toward the other shoulder, hold, then bring it back upright. Keep your shoulders level and relaxed. Move your head slowly and never force it. Stop if you feel pain or dizziness.',
  'instructions_fil','Umupo nang tuwid sa matibay na upuan nang nakaharap sa camera, nakikita ang ulo, balikat at balakang. Ang panig na itinakda sa iyo ang panig ng leeg na mababanat: dahan-dahang ikiling ang ulo papunta sa kabilang balikat, manatili, saka ibalik nang tuwid. Panatilihing pantay at relaks ang mga balikat. Igalaw nang dahan-dahan ang ulo at huwag itong pilitin. Huminto kung makaramdam ng sakit o pagkahilo.'),true)
on conflict (id) do nothing;
