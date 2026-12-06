import { describe, expect, it } from 'vitest'
import type { CatalogueExercise } from '@/data/catalogue'
import { startingValues } from './startingValues'

/** The same cases as Android's StartingValuesTest. */
describe('suggested starting values', () => {
  const preset: CatalogueExercise = {
    id: 'v20', name: 'Seated chin to chest', guideName: 'Seated chin to chest', algorithm: 'joint-angle-v1', instructions: '', exerciseId: 'e20',
    custom: false, selectable: true, retired: false, joint: 'NECK', limitedReading: true, guideView: 'SIDE',
    suggested: { low: 15, high: 30, repetitions: 5, holdMs: 2000, leanDegrees: 15, minimumCycleMs: 1000, maximumCycleMs: 30000 },
  }

  it('fills a new assignment from the suggestion', () => {
    expect(startingValues(preset, false)).toEqual({ low: 15, high: 30, repetitions: 5, minimum: '1', maximum: '30', hold: '2', lean: '15' })
  })

  it('keeps saved values when editing', () => {
    expect(startingValues(preset, true)).toBeNull()
  })

  it('leaves the form alone without a suggestion', () => {
    expect(startingValues({ ...preset, suggested: null }, false)).toBeNull()
    expect(startingValues(undefined, false)).toBeNull()
  })
})
