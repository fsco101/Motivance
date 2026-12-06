import { describe, expect, it } from 'vitest'
import { decodeCatalogue } from './catalogue'

const knee = { name: 'Seated knee extension', measurement_convention: '2d_joint_degrees', measured_joint: 'KNEE', instructions_en: 'Sit tall.' }

describe('therapist catalogue, matching Android', () => {
  it('offers built-ins and the therapist’s own exercises', () => {
    const list = decodeCatalogue([
      { id: 'elbow', version: 1, algorithm_key: 'elbow-flexion-v1', definition: { name: 'Elbow flexion' }, exercises: { id: 'e1', owner_id: null } },
      { id: 'mine', version: 1, algorithm_key: 'joint-angle-v1', definition: knee, exercises: { id: 'e2', owner_id: 'therapist' } },
    ], 'therapist', 'en')
    expect(list.map((item) => item.selectable)).toEqual([true, true])
    expect(list[1]).toMatchObject({ custom: true, joint: 'KNEE', exerciseId: 'e2' })
    expect(list[0]?.joint).toBeNull()
  })

  it('keeps retired and other therapists’ exercises named but not selectable', () => {
    const list = decodeCatalogue([
      { id: 'retired', version: 1, algorithm_key: 'joint-angle-v1', definition: knee, exercises: null },
      { id: 'theirs', version: 1, algorithm_key: 'joint-angle-v1', definition: knee, exercises: { id: 'e3', owner_id: 'someone-else' } },
    ], 'therapist', 'en')
    expect(list.map((item) => item.id)).toEqual(['retired', 'theirs'])
    expect(list.every((item) => !item.selectable && item.name === 'Seated knee extension')).toBe(true)
  })

  it('offers only the newest version, and keeps older ones for naming existing plans', () => {
    const list = decodeCatalogue([
      { id: 'v1', version: 1, algorithm_key: 'elbow-flexion-v1', definition: { name: 'Elbow flexion' }, exercises: { id: 'e1', owner_id: null } },
      { id: 'v2', version: 2, algorithm_key: 'elbow-flexion-v1', definition: { name: 'Elbow flexion' }, exercises: { id: 'e1', owner_id: null } },
    ], 'therapist', 'en')
    expect(list.map((item) => [item.id, item.selectable])).toEqual([['v1', false], ['v2', true]])
  })

  it('drops rows the app cannot measure', () => {
    expect(decodeCatalogue([
      { id: 'future', version: 1, algorithm_key: 'gait-v9', definition: { name: 'Gait' }, exercises: { id: 'e4', owner_id: null } },
      { id: 'broken', version: 1, algorithm_key: 'joint-angle-v1', definition: { ...knee, measured_joint: 'NOSE' }, exercises: { id: 'e5', owner_id: 'therapist' } },
    ], 'therapist', 'en')).toEqual([])
  })

  it('decodes a built-in neck exercise', () => {
    const [neck] = decodeCatalogue([{ id: 'n', version: 1, algorithm_key: 'joint-angle-v1', definition: { ...knee, measured_joint: 'NECK' }, exercises: { id: 'e9', owner_id: null } }], 'therapist', 'en')
    expect(neck?.joint).toBe('NECK')
  })
})

describe('built-in presets, matching Android', () => {
  const preset = { name: 'Seated chin to chest', name_fil: 'Baba papunta sa dibdib, nakaupo', measurement_convention: '2d_joint_degrees', measured_joint: 'NECK',
    instructions_en: 'Lower.', camera_view: 'side', reading: 'limited',
    suggested: { low_degrees: 15, high_degrees: 30, target_repetitions: 5, peak_hold_ms: 2000, max_trunk_lean_degrees: 15, minimum_cycle_ms: 1000, maximum_cycle_ms: 30000 } }
  const row = (definition: object, owner: string | null = null) => ({ id: 'p', version: 1, algorithm_key: 'joint-angle-v1', definition, exercises: { id: 'e', owner_id: owner } })

  it('a built-in joint-angle exercise is not custom', () => {
    expect(decodeCatalogue([row(preset)], 'therapist', 'en')[0]).toMatchObject({ custom: false, selectable: true, joint: 'NECK', guideView: 'SIDE' })
    expect(decodeCatalogue([row(preset, 'therapist')], 'therapist', 'en')[0]?.custom).toBe(true)
  })

  it('reads the suggested starting values', () => {
    expect(decodeCatalogue([row(preset)], 't', 'en')[0]?.suggested).toEqual({ low: 15, high: 30, repetitions: 5, holdMs: 2000, leanDegrees: 15, minimumCycleMs: 1000, maximumCycleMs: 30000 })
  })

  it('ignores a suggestion the server would refuse', () => {
    for (const bad of [{ ...preset.suggested, high_degrees: 25 }, { ...preset.suggested, low_degrees: '15' }, { ...preset.suggested, peak_hold_ms: -1 },
      { ...preset.suggested, target_repetitions: 2.5 }, { ...preset.suggested, peak_hold_ms: 2000.5 },{ ...preset.suggested, maximum_cycle_ms: 1000 }, { low_degrees: 15 }, 'x'])
      expect(decodeCatalogue([row({ ...preset, suggested: bad })], 't', 'en')[0]?.suggested).toBeNull()
    expect(decodeCatalogue([row({ ...preset, suggested: undefined })], 't', 'en')[0]?.suggested).toBeNull()
  })

  it('names a preset in Filipino and marks limited reading', () => {
    const item = decodeCatalogue([row(preset)], 't', 'fil')[0]
    expect(item).toMatchObject({ name: 'Baba papunta sa dibdib, nakaupo', guideName: 'Seated chin to chest', limitedReading: true })
    expect(decodeCatalogue([row({ ...preset, name_fil: ' ' })], 't', 'fil')[0]?.name).toBe('Seated chin to chest')
    expect(decodeCatalogue([row({ ...preset, reading: 'standard' })], 't', 'en')[0]).toMatchObject({ name: 'Seated chin to chest', limitedReading: false })
  })
})
