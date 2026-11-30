import { describe, expect, it } from 'vitest'
import { proceed, SAFETY_ITEMS } from './safety'

/** #181: the three items before a prescribed exercise, the same cases as Android's SafetyCheckTest. */
describe('before you start', () => {
  it('asks the three items in order', () => {
    expect(SAFETY_ITEMS).toEqual(['sleep', 'helper', 'bloodPressure'])
  })

  it('starts at once when all three are checked', () => {
    expect(proceed(new Set(SAFETY_ITEMS))).toEqual({ step: 'start' })
  })

  it('warns and names each item left unchecked on its own', () => {
    for (const item of SAFETY_ITEMS) {
      expect(proceed(new Set(SAFETY_ITEMS.filter((other) => other !== item)))).toEqual({ step: 'warn', unchecked: [item] })
    }
  })

  it('names all three in their order when nothing is checked', () => {
    expect(proceed(new Set())).toEqual({ step: 'warn', unchecked: ['sleep', 'helper', 'bloodPressure'] })
  })
})
