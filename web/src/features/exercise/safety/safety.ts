/**
 * The three things a patient confirms before a prescribed exercise (#181), the same as Android's SafetyCheck.kt. The wording
 * makes no clinical claim: the patient says how they are, and the app never says what is safe.
 */
export const SAFETY_ITEMS = ['sleep', 'helper', 'bloodPressure'] as const
export type SafetyItem = (typeof SAFETY_ITEMS)[number]
export type SafetyStep = { step: 'start' } | { step: 'warn'; unchecked: SafetyItem[] }

export function proceed(checked: ReadonlySet<SafetyItem>): SafetyStep {
  const unchecked = SAFETY_ITEMS.filter((item) => !checked.has(item))
  return unchecked.length === 0 ? { step: 'start' } : { step: 'warn', unchecked }
}
