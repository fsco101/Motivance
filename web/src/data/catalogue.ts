import type { GuideView } from '@/features/exercise/assessment'
import { guideView } from '@/features/exercise/session/rules'

export type Joint ='SHOULDER' | 'ELBOW' | 'WRIST' | 'HIP' | 'KNEE' | 'ANKLE' | 'NECK'
export const JOINTS: readonly Joint[] = ['SHOULDER', 'ELBOW', 'WRIST', 'HIP', 'KNEE', 'ANKLE', 'NECK']
/** The joints a therapist can pick for their own exercise or as a visual focus. The neck is for built-in exercises only. */
export const LIMB_JOINTS: readonly Joint[] = ['SHOULDER', 'ELBOW', 'WRIST', 'HIP', 'KNEE', 'ANKLE']

export const CUSTOM_ALGORITHM = 'joint-angle-v1'
export const CATALOGUE_SELECT = 'id,version,algorithm_key,definition,exercises(id,owner_id)'
const SUPPORTED = new Set(['elbow-flexion-v1', 'shoulder-abduction-v1', CUSTOM_ALGORITHM])

/** A built-in exercise's suggested starting targets, which the assign forms fill in. */
export type Suggested = { low: number; high: number; repetitions: number; holdMs: number; leanDegrees: number; minimumCycleMs: number; maximumCycleMs: number }

export type CatalogueExercise = {
  /** The published version, which is what a prescription pins. */
  id: string
  /** The name in the app's language: a built-in exercise's Filipino name in Filipino. */
  name: string
  /** The English name, which the guide character reads for the posture. */
  guideName: string
  algorithm: string
  instructions: string
  exerciseId: string
  /** A therapist's own exercise. A built-in joint-angle exercise (owned by nobody) is not custom. */
  custom: boolean
  /** False for retired or superseded versions, which stay named on existing plans but cannot be newly assigned. */
  selectable: boolean
  /** The exercise itself is gone, not just this version. The server refuses to publish it, so a plan on it must change exercise. */
  retired: boolean
  joint: Joint | null
  suggested: Suggested | null
  /** The camera reads this movement less reliably, so the therapist is told before assigning it. */
  limitedReading: boolean
  guideView: GuideView | null
}

type Row = {
  id: string
  version: number
  algorithm_key: string
  definition: unknown
  exercises: { id: string; owner_id: string | null } | null
}

const text = (value: unknown) => (typeof value === 'string' ? value : '')
const asJoint = (value: unknown): Joint | null => (JOINTS.includes(value as Joint) ? (value as Joint) : null)
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * A built-in exercise's `suggested` targets, or null unless every value is a number publish_prescription would accept,
 * so a filled-in form can always be saved. Mirrors CatalogueJson.suggested on Android.
 */
export function readSuggested(value: unknown): Suggested | null {
  if (typeof value !== 'object' || value === null) return null
  const v = value as Record<string, unknown>
  const [low, high, repetitions, holdMs, leanDegrees, minimumCycleMs, maximumCycleMs] = [v.low_degrees, v.high_degrees, v.target_repetitions,
    v.peak_hold_ms, v.max_trunk_lean_degrees, v.minimum_cycle_ms, v.maximum_cycle_ms]
  if (!finite(low) || !finite(high) || !finite(repetitions) || !finite(holdMs) || !finite(leanDegrees) || !finite(minimumCycleMs) || !finite(maximumCycleMs)) return null
  // The server reads repetitions and the times as whole numbers.
  if (![repetitions, holdMs, minimumCycleMs, maximumCycleMs].every(Number.isInteger)) return null
  if (low < 0 || high > 180 || high <= low + 10 || repetitions < 1 || repetitions > 1000
    || minimumCycleMs < 100 || minimumCycleMs > 30000 || maximumCycleMs <= minimumCycleMs || maximumCycleMs > 300000
    || holdMs < 0 || holdMs > 5000 || leanDegrees < 0 || leanDegrees > 90) return null
  return { low, high, repetitions, holdMs, leanDegrees, minimumCycleMs, maximumCycleMs }
}

/**
 * Mirrors CatalogueJson on Android. The parent row is hidden by row-level security once an exercise is retired, which
 * keeps it named on existing plans while it can no longer be chosen. [language] is the app's language: a built-in
 * exercise is named in Filipino when it has a Filipino name.
 */
export function decodeCatalogue(rows: readonly Row[], account: string, language: string): CatalogueExercise[] {
  // Published versions are immutable and stay readable, so older ones remain in this list for naming existing plans.
  const newest = new Map<string, number>()
  for (const row of rows) if (row.exercises) newest.set(row.exercises.id, Math.max(newest.get(row.exercises.id) ?? 0, row.version))
  return rows.flatMap((row) => {
    const definition = (row.definition ?? {}) as Record<string, unknown>
    const angle = row.algorithm_key === CUSTOM_ALGORITHM
    const joint = angle ? asJoint(definition.measured_joint) : null
    if (!SUPPORTED.has(row.algorithm_key) || (angle && joint === null)) return []
    const parent = row.exercises
    const owner = parent?.owner_id ?? null
    const english = text(definition.name) || row.algorithm_key
    const filipino = text(definition.name_fil).trim()
    return [{
      id: row.id,
      name: language === 'fil' && filipino ? filipino : english,
      guideName: english,
      algorithm: row.algorithm_key,
      instructions: text(definition.instructions_en),
      exerciseId: parent?.id ?? '',
      // A retired exercise's owner is hidden with its parent row; only therapists retire exercises, so it stays custom.
      custom: angle && (parent === null || owner !== null),
      selectable: parent !== null && (owner === null || owner === account) && row.version === newest.get(parent.id),
      retired: parent === null,
      joint,
      suggested: readSuggested(definition.suggested),
      limitedReading: definition.reading === 'limited',
      guideView: guideView(definition.camera_view),
    }]
  })
}
