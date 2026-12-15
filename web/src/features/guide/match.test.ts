import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { ask, placeAt, suggestions, topicsFor, type GuideRole } from './match'

type Question = { role: GuideRole; app: 'web' | 'android' | 'both'; ask: string; expect: string }
/** The same questions the Android app answers in GuideContentTest, so both give the same answer. */
const questions = JSON.parse(readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), '../../../../shared/guide/questions.json'), 'utf8')) as Question[]

describe('the guide', () => {
  it.each(questions.filter((question) => question.app !== 'android'))('$role asks "$ask"', (question) => {
    const reply = ask(question.role, question.ask)
    expect(reply.kind === 'topic' ? reply.topic.id : reply.kind).toBe(question.expect)
  })

  it('answers every question it suggests, word for word, in both languages', () => {
    for (const role of ['patient', 'therapist', 'scheduler'] as const) {
      for (const topic of topicsFor(role)) {
        for (const title of [topic.title.en, topic.title.fil]) {
          const reply = ask(role, title)
          expect([role, title, reply.kind === 'topic' ? reply.topic.id : reply.kind]).toEqual([role, title, topic.id])
        }
      }
    }
  })

  it('offers other topics when it has no answer, and never repeats the answer among them', () => {
    const lost = ask('patient', 'what is the weather')
    expect(lost.kind === 'none' && lost.related.length).toBeGreaterThan(0)
    const found = ask('patient', 'how do I book a session')
    expect(found.kind === 'topic' && found.related.some((topic) => topic.id === found.topic.id)).toBe(false)
  })

  it('follows an answer with topics like it', () => {
    const booked = ask('patient', 'how do I book a session')
    expect(booked.kind === 'topic' && booked.related.map((topic) => topic.id).sort()).toEqual(['patient.cancel', 'patient.move', 'patient.status'])
  })

  it('suggests what belongs to the current page first', () => {
    expect(suggestions('patient', 'bookings')[0]?.place).toBe('bookings')
    expect(suggestions('patient', null).map((topic) => topic.id)).toEqual(['patient.start', 'patient.book', 'patient.message', 'patient.progress'])
    expect(suggestions('scheduler', 'calendar')).toHaveLength(4)
  })

  it('knows which page an address is on', () => {
    expect(placeAt('patient', '')?.id).toBe('home')
    expect(placeAt('patient', 'bookings/b1/move')?.id).toBe('bookings')
    expect(placeAt('patient', 'book')?.id).toBe('book')
    expect(placeAt('therapist', 'colleague-patients/p1')).toBeNull()
  })

  it('keeps to the role: a patient is never told how to confirm a booking', () => {
    expect(topicsFor('patient').every((topic) => topic.roles.includes('patient'))).toBe(true)
  })

  it('survives a very long question', () => {
    expect(ask('patient', 'book '.repeat(5000)).kind).toBe('topic')
  })
})
