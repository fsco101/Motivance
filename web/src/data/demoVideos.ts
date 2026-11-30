import type { SupabaseClient } from '@supabase/supabase-js'
import type { DemoDraft } from '@/features/therapist/demo/plan'
import type { Database } from './database.types'

type Db = SupabaseClient<Database>

/** Therapist demonstration videos live in their own private bucket (#178). */
export const DEMO_BUCKET = 'exercise-demo-videos'
/** A link to watch is good for five minutes, as session video links are. */
export const DEMO_LINK_SECONDS = 300

/** A therapist's own video for one exercise. Row-level security shows it only to them and their patients who have that exercise. */
export type DemoVideo = { id: string; therapistId: string; exerciseId: string; width: number; height: number; durationMs: number; mediaPath: string; previewPath: string; publishedAt: string }
type RawDemo = { id: string; therapist_id: string; exercise_id: string; width: number; height: number; duration_ms: number; media_path: string; preview_path: string; published_at: string | null }

const decode = (row: RawDemo): DemoVideo => ({
  id: row.id, therapistId: row.therapist_id, exerciseId: row.exercise_id, width: row.width, height: row.height, durationMs: row.duration_ms,
  mediaPath: row.media_path, previewPath: row.preview_path, publishedAt: row.published_at ?? '',
})

/** Every demonstration video this account may watch: a therapist's own, or a patient's therapists' for their exercises. */
export async function loadDemoVideos(db: Db): Promise<DemoVideo[]> {
  const { data, error } = await db.from('exercise_demo_videos').select('id,therapist_id,exercise_id,width,height,duration_ms,media_path,preview_path,published_at')
  if (error) throw error
  return (data as RawDemo[]).map(decode)
}

export async function demoVideoLink(db: Db, path: string, seconds = DEMO_LINK_SECONDS) {
  const { data, error } = await db.storage.from(DEMO_BUCKET).createSignedUrl(path, seconds)
  if (error) throw error
  return data.signedUrl
}

async function upload(db: Db, path: string, file: Blob, contentType: string) {
  const typed = file.type === contentType ? file : new Blob([file], { type: contentType })
  const { error } = await db.storage.from(DEMO_BUCKET).upload(path, typed, { contentType, upsert: false })
  if (error && !/exists|duplicate/i.test(error.message)) throw error
}

/**
 * Uploads a prepared video in Android's steps: the server agrees to the files and names where they go, both are stored, then it is
 * published in place of the therapist's earlier video for the exercise. `onProgress` covers the upload, from 0 to 1.
 */
export async function uploadDemoVideo(db: Db, exerciseId: string, draft: DemoDraft, id: string = crypto.randomUUID(), onProgress: (share: number) => void = () => undefined): Promise<DemoVideo> {
  const started = await db.rpc('start_demo_video', { p_id: id, p_exercise: exerciseId, p_width: draft.width, p_height: draft.height, p_duration_ms: Math.max(1, draft.durationMs) })
  if (started.error) throw started.error
  const places = started.data as unknown as { media_path: string; preview_path: string }
  await upload(db, places.media_path, draft.file, 'video/mp4')
  onProgress(0.9)
  await upload(db, places.preview_path, draft.preview, 'image/jpeg')
  const published = await db.rpc('publish_demo_video', { p_id: id })
  if (published.error) throw published.error
  // A file over its limit is refused and removed, and the server says so in the answer.
  const result = published.data as unknown as RawDemo & { refused?: string }
  if (result.refused) throw new Error(result.refused)
  onProgress(1)
  return decode(result)
}

/** Takes the therapist's video for an exercise away; their patients see only the animated demonstration again. */
export async function removeDemoVideo(db: Db, exerciseId: string) {
  const { error } = await db.rpc('remove_demo_video', { p_exercise: exerciseId })
  if (error) throw error
}

/** For one prescription: its therapist's video and the patient's choice for that exercise (#180). */
export type ExerciseDemo = { exerciseId: string; video: DemoVideo; choice: 'video' | 'animation' | null }

/** The patient's prescriptions that have a video from their own therapist, by prescription version. */
export async function loadMyExerciseDemos(db: Db): Promise<Map<string, ExerciseDemo>> {
  const { data, error } = await db.rpc('my_exercise_demos')
  if (error) throw error
  const rows = (data ?? []) as unknown as { prescription_version_id: string; exercise_id: string; video: RawDemo; choice: 'video' | 'animation' | null }[]
  return new Map(rows.map((row) => [row.prescription_version_id, { exerciseId: row.exercise_id, video: decode(row.video), choice: row.choice }]))
}

/** The patient's choice for one exercise, kept on the account so the phone shows the same. */
export async function setDemoChoice(db: Db, exerciseId: string, source: 'video' | 'animation') {
  const { error } = await db.rpc('set_demo_choice', { p_exercise: exerciseId, p_source: source })
  if (error) throw error
}
