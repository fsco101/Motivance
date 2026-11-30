import { encode, fitWithin, PREVIEW_LONG_SIDE } from '@/features/chat/media'
import { DEMO_VIDEO, demoPlan, type DemoDraft } from './plan'

/**
 * Makes a therapist's chosen video ready to upload with Mediabunny, which decodes and encodes with the browser's WebCodecs: 720p,
 * the first two minutes, about 2.5 Mbps, as an ordinary MP4 that every player opens, with its sound where the browser can encode
 * it. A still from the first frame is the preview. `onProgress` goes from 0 to 1.
 */
export async function prepareDemoVideo(file: Blob, onProgress: (share: number) => void = () => undefined): Promise<DemoDraft> {
  if (!file.type.startsWith('video/')) throw new Error('demo_video_unreadable')
  let mb: typeof import('mediabunny')
  try { mb = await import('mediabunny') } catch (error) { throw new Error('demo_video_unreadable', { cause: error }) }
  try {
    const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS })
    const track = await input.getPrimaryVideoTrack()
    if (!track) throw new Error('demo_video_unreadable')
    const plan = demoPlan(track.displayWidth, track.displayHeight, Math.round((await input.computeDuration()) * 1000))
    // The still: the first frame, small.
    const sink = new mb.CanvasSink(track, { poolSize: 1 })
    const first = await sink.getCanvas(await track.getFirstTimestamp())
    if (!first) throw new Error('demo_video_unreadable')
    const small = fitWithin(plan.width, plan.height, PREVIEW_LONG_SIDE)
    const preview = (await encode(first.canvas as CanvasImageSource, small.width, small.height, DEMO_VIDEO.previewBytes)).blob
    const convert = async (sound: boolean) => {
      const target = new mb.BufferTarget()
      const output = new mb.Output({ format: new mb.Mp4OutputFormat({ fastStart: 'in-memory' }), target })
      const conversion = await mb.Conversion.init({
        input, output,
        video: { width: plan.width, height: plan.height, fit: 'contain', codec: 'avc', bitrate: DEMO_VIDEO.bits, forceTranscode: true },
        audio: sound ? { codec: 'aac', bitrate: 96_000 } : { discard: true },
        trim: { start: 0, end: plan.durationMs / 1000 },
        showWarnings: false,
      })
      return { conversion, target }
    }
    // A browser that cannot write AAC sends the picture without sound.
    let made = await convert(true)
    if (!made.conversion.isValid) made = await convert(false)
    if (!made.conversion.isValid) throw new Error('demo_video_unreadable')
    made.conversion.onProgress = (progress) => onProgress(Math.min(Math.max(progress, 0), 1))
    await made.conversion.execute()
    const video = new Blob([made.target.buffer!], { type: 'video/mp4' })
    if (video.size > DEMO_VIDEO.bytes) throw new Error('demo_video_too_large')
    onProgress(1)
    return { file: video, preview, width: plan.width, height: plan.height, durationMs: plan.durationMs }
  } catch (error) {
    const message = (error as Error).message
    if (message.startsWith('demo_video_')) throw error
    throw new Error('demo_video_unreadable', { cause: error })
  }
}
