export type DemoChoice = 'video' | 'animation'

/**
 * Which demonstration an exercise shows (#180; demoSource on Android). With no therapist video, the animation, and nothing to choose.
 * With one, the patient's choice for that exercise, or the video until they choose. A video that cannot play (offline, or its link
 * failed) gives way to the animation, with a line saying why unless the patient chose the animation anyway.
 */
export function demoSource({ hasVideo, choice, playable }: { hasVideo: boolean; choice: DemoChoice | null; playable: boolean }) {
  if (!hasVideo) return { shown: 'animation' as DemoChoice, offer: false, unavailable: false }
  const wanted: DemoChoice = choice ?? 'video'
  if (wanted === 'video' && !playable) return { shown: 'animation' as DemoChoice, offer: true, unavailable: true }
  return { shown: wanted, offer: true, unavailable: false }
}
