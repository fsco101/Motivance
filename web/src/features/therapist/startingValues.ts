import type { CatalogueExercise } from '@/data/catalogue'
import { secondsText } from '@/data/therapist'

/** The assign form's fields, as the therapist sees them: timing is typed in seconds. */
export type StartingValues = { low: number; high: number; repetitions: number; minimum: string; maximum: string; hold: string; lean: string }

/**
 * The values a built-in exercise suggests for a new assignment, or null to leave the form as it is: when editing a saved
 * plan, whose values are the therapist's, or when the exercise suggests nothing. Mirrors startingFields on Android.
 */
export function startingValues(chosen: CatalogueExercise | undefined, editing: boolean): StartingValues | null {
  const suggested = chosen?.suggested
  if (editing || !suggested) return null
  return {
    low: suggested.low, high: suggested.high, repetitions: suggested.repetitions,
    minimum: secondsText(suggested.minimumCycleMs), maximum: secondsText(suggested.maximumCycleMs), hold: secondsText(suggested.holdMs), lean: String(suggested.leanDegrees),
  }
}
