import { useId, type Ref } from 'react'
import { arcPath } from '@/motion/geometry'
import { DEMO } from './movement'
import { EYES, SHOULDER, motiGaze } from './motiPose'

const ARC = 74
/** Screen angle of a bend about the shoulder: the arm hangs at 90 degrees and turns outward and up as it rises. */
const screen = (bend: number) => 90 + bend

const armTransform = (bend: number) => `translate(${SHOULDER.x} ${SHOULDER.y}) rotate(${bend.toFixed(2)})`
const trackPath = (bend: number) => arcPath(SHOULDER.x, SHOULDER.y, ARC, screen(0), screen(Math.max(bend, 0.01)))

/** Moves Moti to a bend without React: GSAP calls this on every frame of a scroll or a wave. */
export function poseMoti(svg: SVGSVGElement | null, bend: number) {
  if (!svg) return
  svg.querySelector('[data-moti="arm"]')?.setAttribute('transform', armTransform(bend))
  svg.querySelector('[data-moti="track"]')?.setAttribute('d', trackPath(bend))
  const gaze = motiGaze(bend)
  svg.querySelectorAll('[data-moti="pupil"]').forEach((pupil, index) => pupil.setAttribute('transform', `translate(${gaze[index]!.x.toFixed(1)} ${gaze[index]!.y.toFixed(1)})`))
}

/** A jointed robot arm hanging from 0 0: shoulder pad, upper arm, elbow, forearm, wrist and a hand with teal knuckles. */
function Arm() {
  return (
    <>
      <rect x={-17} y={8} width={34} height={46} rx={17} strokeWidth={2.5} className="fill-paper stroke-moti-line" />
      <rect x={-12} y={50} width={24} height={11} rx={4} className="fill-moti-joint" />
      <rect x={-18} y={58} width={36} height={42} rx={18} strokeWidth={2.5} className="fill-paper stroke-moti-line" />
      <rect x={-11} y={96} width={22} height={9} rx={4} className="fill-moti-joint" />
      <rect x={-17} y={102} width={34} height={22} rx={10} strokeWidth={2.5} className="fill-paper stroke-moti-line" />
      {[-11, 0, 11].map((x) => (
        <g key={x}>
          <rect x={x - 4.5} y={118} width={9} height={15} rx={4.5} strokeWidth={2} className="fill-paper stroke-moti-line" />
          <rect x={x - 4.5} y={121} width={9} height={4.5} rx={2} className="fill-moti-teal" />
        </g>
      ))}
      <circle r={19} className="fill-moti-teal" />
      <circle r={10} className="fill-moti-teal-deep" opacity={0.35} />
    </>
  )
}

/**
 * Moti, a small care robot and the face of the public pages, after the owner's MotiMascot.png. White shell, teal trim, a dark
 * visor with glowing eyes that follow its own hand, and a medical cross in the light on its chest. It floats rather than stands.
 */
export function Moti({ ref, bend, label, arc = false, className }: { ref?: Ref<SVGSVGElement>; bend: number; /** Leave out when the picture sits inside something that already names it. */ label?: string; /** Show the target band and the arc the arm has swept. */ arc?: boolean; className?: string }) {
  const id = useId().replace(/[^\w-]/g, '')
  const gaze = motiGaze(bend)
  return (
    <svg ref={ref} viewBox="-44 0 420 470" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} className={className}>
      <defs>
        <clipPath id={`${id}-head`}><ellipse cx={190} cy={146} rx={118} ry={108} /></clipPath>
        <clipPath id={`${id}-body`}><path d="M 122 300 C 122 262 258 262 258 300 L 260 344 C 260 400 222 430 190 432 C 158 430 120 400 120 344 Z" /></clipPath>
        <radialGradient id={`${id}-glow`}><stop offset="0%" className="[stop-color:var(--color-moti-glow)]" stopOpacity={0.55} /><stop offset="100%" className="[stop-color:var(--color-moti-glow)]" stopOpacity={0} /></radialGradient>
      </defs>

      {/* It floats: a soft shadow below, nothing touching the ground */}
      <ellipse cx={190} cy={456} rx={62} ry={8} className="fill-ink" opacity={0.12} />

      {/* Body: a white egg with a teal lower shell and the glowing chest light */}
      <rect x={170} y={244} width={40} height={26} rx={8} className="fill-moti-joint" />
      <path d="M 122 300 C 122 262 258 262 258 300 L 260 344 C 260 400 222 430 190 432 C 158 430 120 400 120 344 Z" className="fill-paper" />
      <g clipPath={`url(#${id}-body)`}>
        <path d="M 100 372 Q 190 336 280 372 L 280 440 L 100 440 Z" className="fill-moti-teal" />
        <ellipse cx={236} cy={330} rx={30} ry={90} className="fill-moti-shade" opacity={0.45} />
      </g>
      <path d="M 122 300 C 122 262 258 262 258 300 L 260 344 C 260 400 222 430 190 432 C 158 430 120 400 120 344 Z" fill="none" strokeWidth={3} className="stroke-moti-line" />
      <circle cx={190} cy={318} r={30} fill={`url(#${id}-glow)`} />
      <circle cx={190} cy={318} r={16} className="fill-moti-teal" />
      <rect x={187.5} y={310} width={5} height={16} rx={1.5} className="fill-paper" />
      <rect x={182} y={315.5} width={16} height={5} rx={1.5} className="fill-paper" />

      {/* The resting arm, on Moti's left */}
      <g transform="translate(262 296) rotate(-10)"><Arm /></g>

      {/* Ear pods, then the helmet with its teal crown */}
      {[72, 308].map((x) => (
        <g key={x}>
          <rect x={x - 16} y={112} width={32} height={74} rx={16} strokeWidth={2.5} className="fill-moti-teal stroke-moti-teal-deep" />
          <rect x={x - 8} y={124} width={16} height={50} rx={8} className="fill-moti-teal-deep" opacity={0.35} />
        </g>
      ))}
      <ellipse cx={190} cy={146} rx={118} ry={108} className="fill-paper" />
      <g clipPath={`url(#${id}-head)`}>
        <path d="M 140 30 Q 190 20 240 30 L 226 74 Q 190 82 154 74 Z" className="fill-moti-teal" />
        <ellipse cx={262} cy={170} rx={40} ry={90} className="fill-moti-shade" opacity={0.4} />
      </g>
      <ellipse cx={190} cy={146} rx={118} ry={108} fill="none" strokeWidth={3} className="stroke-moti-line" />

      {/* The visor, with eyes, brows and a smile in glowing teal */}
      <rect x={96} y={88} width={188} height={130} rx={50} strokeWidth={5} className="fill-moti-visor stroke-moti-shade" />
      <path d="M 136 120 Q 152 111 168 120 M 212 120 Q 228 111 244 120" fill="none" strokeWidth={4} strokeLinecap="round" className="stroke-moti-glow" />
      {EYES.map((eye, index) => (
        <g key={eye.x} data-moti="eye">
          <circle cx={eye.x} cy={eye.y} r={21} className="fill-moti-glow" />
          <circle cx={eye.x} cy={eye.y} r={16} className="fill-moti-visor" />
          <g data-moti="pupil" transform={`translate(${gaze[index]!.x.toFixed(1)} ${gaze[index]!.y.toFixed(1)})`}>
            <circle r={11} className="fill-moti-teal-deep" />
            <circle r={7} className="fill-moti-visor" />
            <circle cx={-4} cy={-5} r={4} className="fill-paper" />
          </g>
        </g>
      ))}
      <path d="M 176 186 Q 190 196 204 186" fill="none" strokeWidth={4} strokeLinecap="round" className="stroke-moti-glow" />

      {arc && (
        <>
          <path d={arcPath(SHOULDER.x, SHOULDER.y, ARC, screen(DEMO.low), screen(DEMO.high))} fill="none" strokeWidth={14} className="stroke-tide" />
          <path data-moti="track" d={trackPath(bend)} fill="none" strokeWidth={6} strokeLinecap="round" className="stroke-lagoon" />
        </>
      )}

      <g data-moti="arm" transform={armTransform(bend)}><Arm /></g>
    </svg>
  )
}
