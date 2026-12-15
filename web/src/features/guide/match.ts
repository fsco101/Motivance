import type { Workspace } from '@/auth/roles'
import guide from './guide.json'

/**
 * Moti's answers, found by matching words on this device. There is no AI and no request: the same question always gets the
 * same written answer. Android has the same rules in Guide.kt, and both answer shared/guide/questions.json the same way.
 */

/** The owner gave every role the guide except the administrator. */
export type GuideRole = Exclude<Workspace, 'admin'>
export type Place = { id: string; en: string; fil: string; web: string | null }
export type Topic = { id: string; roles: string[]; app: string; place: string | null; title: { en: string; fil: string }; steps: { en: string[]; fil: string[] }; keywords: string }
export type Reply =
  | { kind: 'topic'; topic: Topic; related: Topic[] }
  | { kind: 'none'; related: Topic[] }
  | { kind: 'health' | 'greeting' | 'thanks' }

const LONGEST = 40
const ignore = new Set(guide.ignore)
const health = new Set(guide.health)
const greetings = new Set(guide.greetings)
const thanks = new Set(guide.thanks)

/** Lower case, without accents, punctuation or single letters. */
export function words(text: string): string[] {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 1)
}

/** One letter added, dropped, changed, or swapped with its neighbour. */
function oneSlip(a: string, b: string): boolean {
  const [short, long] = a.length <= b.length ? [a, b] : [b, a]
  if (long.length - short.length > 1) return false
  let start = 0
  while (start < short.length && short[start] === long[start]) start++
  if (short.length < long.length) return short.slice(start) === long.slice(start + 1)
  if (short.slice(start + 1) === long.slice(start + 1)) return true
  return short[start] === long[start + 1] && short[start + 1] === long[start] && short.slice(start + 2) === long.slice(start + 2)
}

/** How alike two words are: the same, one the beginning of the other, or a typing slip apart. */
function likeness(a: string, b: string): number {
  if (a === b) return 1
  if (Math.min(a.length, b.length) >= 4 && (a.startsWith(b) || b.startsWith(a))) return 0.8
  return Math.min(a.length, b.length) >= 5 && oneSlip(a, b) ? 0.6 : 0
}

type Indexed = { topic: Topic; title: string[]; keywords: string[]; asked: string[] }
const useful = (text: string) => [...new Set(words(text))].filter((word) => !ignore.has(word))
const index: Indexed[] = (guide.topics as Topic[]).filter((topic) => topic.app !== 'android')
  .map((topic) => ({ topic, title: useful(`${topic.title.en} ${topic.title.fil}`), keywords: useful(topic.keywords), asked: [topic.title.en, topic.title.fil].map((title) => [...new Set(words(title))].join(' ')) }))

const indexFor = (role: GuideRole) => index.filter((entry) => entry.topic.roles.includes(role))
export const topicsFor = (role: GuideRole): Topic[] => indexFor(role).map((entry) => entry.topic)
const strongest = (word: string, against: string[]) => against.reduce((best, other) => Math.max(best, likeness(word, other)), 0)

/** The role's topics that share a word with `meant`, best first. `share` is how much of the question the topic accounts for. */
function rank(role: GuideRole, meant: string[]) {
  const entries = indexFor(role)
  const points = entries.map((entry) => meant.map((word) => Math.max(3 * strongest(word, entry.title), 2 * strongest(word, entry.keywords))))
  // A word many topics share says little about which one is meant.
  const rarity = meant.map((_, at) => Math.sqrt(Math.max(1, points.filter((row) => row[at]! > 0).length)))
  return entries.map((entry, at) => ({
    topic: entry.topic,
    score: points[at]!.reduce((sum, point, word) => sum + point / rarity[word]!, 0),
    share: points[at]!.filter((point) => point > 0).length / Math.max(1, meant.length),
  })).filter((entry) => entry.score > 0).sort((a, b) => b.score - a.score)
}

/** What someone who asked about `topic` may want next: the topics most like it, not merely like the words they typed. */
export function relatedTo(role: GuideRole, topic: Topic): Topic[] {
  return rank(role, useful(topic.keywords).slice(0, LONGEST)).map((entry) => entry.topic).filter((other) => other.id !== topic.id).slice(0, 3)
}

export function ask(role: GuideRole, text: string): Reply {
  const said = [...new Set(words(text))].slice(0, LONGEST)
  const unwell = said.some((word) => health.has(word))
  // A patient's health question is never answered as a question about the app, whatever else it mentions.
  if (unwell && role === 'patient') return { kind: 'health' }
  const meant = said.filter((word) => !ignore.has(word))
  if (meant.length > 0 && meant.every((word) => greetings.has(word))) return { kind: 'greeting' }
  if (meant.length > 0 && meant.every((word) => thanks.has(word))) return { kind: 'thanks' }

  // A suggested question always gets its own answer, even one made only of common words.
  const whole = said.join(' ')
  const ranked = rank(role, meant)
  const [best] = ranked
  const topic = indexFor(role).find((entry) => entry.asked.includes(whole))?.topic ?? (best && best.share >= 0.5 ? best.topic : undefined)
  if (topic) return { kind: 'topic', topic, related: relatedTo(role, topic) }
  if (unwell) return { kind: 'health' }
  return { kind: 'none', related: ranked.length > 0 ? ranked.slice(0, 3).map((entry) => entry.topic) : suggestions(role, null).slice(0, 3) }
}

/** Questions to offer before anything is typed: the current page's first, then the role's most useful. */
export function suggestions(role: GuideRole, place: string | null): Topic[] {
  const topics = topicsFor(role)
  const starters = guide.starters[role].flatMap((id) => topics.filter((topic) => topic.id === id))
  return [...new Set([...topics.filter((topic) => place !== null && topic.place === place), ...starters])].slice(0, 4)
}

export const placeOf = (role: GuideRole, id: string | null): Place | null => guide.places[role].find((place) => place.id === id) ?? null

/** The page a workspace address is on. A page inside another, such as moving a booking, counts as the one around it. */
export function placeAt(role: GuideRole, path: string): Place | null {
  const [page = ''] = path.split('/').filter(Boolean)
  return guide.places[role].find((place) => place.web === page) ?? null
}
