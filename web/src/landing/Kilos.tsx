import { useId, type Ref } from 'react'
import { arcPath } from '@/motion/geometry'
import { DEMO } from './movement'
import { EYES, SHOULDER, kilosGaze } from './kilosPose'

const ARC = 74
/** Screen angle of a bend about the shoulder: the arm hangs at 90 degrees and turns toward the top as it rises. */
const screen = (bend: number) => 90 - bend

const armTransform = (bend: number) => `translate(${SHOULDER.x} ${SHOULDER.y}) rotate(${(-bend).toFixed(2)})`
const trackPath = (bend: number) => arcPath(SHOULDER.x, SHOULDER.y, ARC, screen(0), screen(Math.max(bend, 0.01)))

/** Moves Kilos to a bend without React: GSAP calls this on every frame of a scroll or a wave. */
export function poseKilos(svg: SVGSVGElement | null, bend: number) {
  if (!svg) return
  svg.querySelector('[data-kilos="arm"]')?.setAttribute('transform', armTransform(bend))
  svg.querySelector('[data-kilos="track"]')?.setAttribute('d', trackPath(bend))
  const gaze = kilosGaze(bend)
  svg.querySelectorAll('[data-kilos="pupil"]').forEach((pupil, index) => pupil.setAttribute('transform', `translate(${gaze[index]!.x.toFixed(1)} ${gaze[index]!.y.toFixed(1)})`))
}

/** A long tarsier arm with its three disc-tipped fingers, hanging from 0 0. */
function Arm() {
  return (
    <>
      <line x1={0} y1={0} x2={0} y2={88} strokeWidth={15} strokeLinecap="round" className="stroke-kilos-shade" />
      {[[-11, 120], [0, 124], [11, 120]].map(([x, y]) => (
        <g key={x}>
          <line x1={0} y1={94} x2={x} y2={y} strokeWidth={5} strokeLinecap="round" className="stroke-kilos-fur" />
          <circle cx={x} cy={y} r={5.5} className="fill-kilos-light" />
        </g>
      ))}
      <circle cx={0} cy={94} r={9} className="fill-kilos-fur" />
    </>
  )
}

/**
 * Kilos, a Philippine tarsier and the face of the public pages. In Filipino, kilos means movement, and a tarsier can turn its head
 * nearly all the way around, so it stands for range of motion. It wears the brand's lagoon sweatband and watches its own hand.
 */
export function Kilos({ ref, bend, label, arc = false, className }: { ref?: Ref<SVGSVGElement>; bend: number; label: string; /** Show the target band and the arc the arm has swept. */ arc?: boolean; className?: string }) {
  const id = useId().replace(/[^\w-]/g, '')
  const gaze = kilosGaze(bend)
  return (
    <svg ref={ref} viewBox="0 0 380 430" role="img" aria-label={label} className={className}>
      <defs>
        <clipPath id={`${id}-head`}><circle cx={184} cy={152} r={92} /></clipPath>
        <clipPath id={`${id}-eye`}><circle r={41} /></clipPath>
      </defs>

      {/* The long, thin tail with its tuft */}
      <path d="M 134 352 C 70 384 28 344 38 270" fill="none" strokeWidth={7} strokeLinecap="round" className="stroke-kilos-shade" />
      <ellipse cx={39} cy={258} rx={8} ry={18} className="fill-kilos-deep" />

      {/* Ears, behind the head */}
      {([[108, 74, -30], [260, 74, 30]] as const).map(([x, y, turn]) => (
        <g key={x} transform={`rotate(${turn} ${x} ${y})`}>
          <ellipse cx={x} cy={y} rx={28} ry={38} className="fill-kilos-fur" />
          <ellipse cx={x} cy={y + 4} rx={15} ry={25} className="fill-kilos-shade" />
        </g>
      ))}

      {/* Body, legs and the long feet a tarsier grips with */}
      <ellipse cx={184} cy={318} rx={60} ry={70} className="fill-kilos-fur" />
      <ellipse cx={184} cy={332} rx={36} ry={46} className="fill-kilos-light" />
      <ellipse cx={146} cy={366} rx={24} ry={28} className="fill-kilos-shade" />
      <ellipse cx={222} cy={366} rx={24} ry={28} className="fill-kilos-shade" />
      <ellipse cx={134} cy={400} rx={36} ry={10} className="fill-kilos-fur" />
      <ellipse cx={234} cy={400} rx={36} ry={10} className="fill-kilos-fur" />

      <g transform="translate(134 278) rotate(24)"><Arm /></g>

      {/* Head, with the sweatband clipped to its curve */}
      <circle cx={184} cy={152} r={92} className="fill-kilos-fur" />
      <rect x={80} y={80} width={210} height={20} clipPath={`url(#${id}-head)`} className="fill-lagoon" />
      <path d="M 274 92 q 18 4 24 20 M 274 92 q 20 -6 30 4" fill="none" strokeWidth={7} strokeLinecap="round" className="stroke-lagoon" />

      {/* The eyes that make a tarsier: each one larger than its brain */}
      {EYES.map((eye, index) => (
        <g key={eye.x}>
          <circle cx={eye.x} cy={eye.y} r={40} strokeWidth={4} className="fill-amber stroke-kilos-deep" />
          <g data-kilos="pupil" transform={`translate(${gaze[index]!.x.toFixed(1)} ${gaze[index]!.y.toFixed(1)})`}>
            <circle r={19} className="fill-ink" />
            <circle cx={-7} cy={-8} r={6} className="fill-paper" />
          </g>
          <g transform={`translate(${eye.x} ${eye.y})`} clipPath={`url(#${id}-eye)`}>
            <rect data-kilos="lid" x={-42} y={-42} width={84} height={0} className="fill-kilos-fur" />
          </g>
        </g>
      ))}

      <ellipse cx={184} cy={216} rx={24} ry={16} className="fill-kilos-light" />
      <ellipse cx={184} cy={208} rx={6} ry={4} className="fill-kilos-deep" />
      <path d="M 174 220 Q 184 229 194 220" fill="none" strokeWidth={3} strokeLinecap="round" className="stroke-kilos-deep" />

      {arc && (
        <>
          <path d={arcPath(SHOULDER.x, SHOULDER.y, ARC, screen(DEMO.low), screen(DEMO.high))} fill="none" strokeWidth={14} className="stroke-tide" />
          <path data-kilos="track" d={trackPath(bend)} fill="none" strokeWidth={6} strokeLinecap="round" className="stroke-lagoon" />
        </>
      )}

      <g data-kilos="arm" transform={armTransform(bend)}><Arm /></g>
    </svg>
  )
}
