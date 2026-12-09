import { describe, expect, it } from 'vitest'
import { chooseGuideRenderer, frameWatch, SLOW_FRAME_MS } from './renderer'

describe('choosing 3D or the flat drawing', () => {
  const capable = { webgl: true, gpu: 'ANGLE (NVIDIA GeForce)', cores: 8, memory: 8 }

  it('draws in 3D on a device with a graphics card, enough cores and memory', () => {
    expect(chooseGuideRenderer(capable)).toBe('3d')
    // Browsers that do not report cores or memory are not held back for it.
    expect(chooseGuideRenderer({ webgl: true })).toBe('3d')
  })

  it('falls back to the flat drawing without WebGL, on software graphics, few cores, little memory or saved data', () => {
    expect(chooseGuideRenderer({ ...capable, webgl: false })).toBe('2d')
    for (const gpu of ['Google SwiftShader', 'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero)))', 'llvmpipe (LLVM 15.0.7, 256 bits)', 'Microsoft Basic Render Driver']) {
      expect(chooseGuideRenderer({ ...capable, gpu }), gpu).toBe('2d')
    }
    expect(chooseGuideRenderer({ ...capable, cores: 2 })).toBe('2d')
    expect(chooseGuideRenderer({ ...capable, memory: 2 })).toBe('2d')
    expect(chooseGuideRenderer({ ...capable, saveData: true })).toBe('2d')
  })
})

describe('watching frames', () => {
  const run = (gap: number, frames: number) => {
    const watch = frameWatch()
    let slow = false
    for (let i = 0; i <= frames; i++) slow = watch.tick(i * gap) || slow
    return slow
  }

  it('says nothing at a smooth frame rate, however long it runs', () => {
    expect(run(16.7, 2000)).toBe(false)
    expect(run(33, 2000)).toBe(false)
  })

  it('says so once a full sample of frames is too slow', () => {
    expect(run(SLOW_FRAME_MS + 15, 200)).toBe(true)
    // Not before the warm-up and a full sample.
    expect(run(SLOW_FRAME_MS + 15, 30)).toBe(false)
  })

  it('counts frames that are all very slow, rather than taking each for an interruption', () => {
    expect(run(900, 200)).toBe(true)
  })

  it('does not count a pause, a hidden tab or a scroll back into view as slowness', () => {
    const watch = frameWatch()
    let now = 0
    let slow = false
    for (let round = 0; round < 10; round++) {
      for (let i = 0; i < 30; i++) slow = watch.tick((now += 16.7)) || slow
      now += 5000
    }
    expect(slow).toBe(false)
    watch.reset()
    expect(watch.tick(now)).toBe(false)
  })
})
