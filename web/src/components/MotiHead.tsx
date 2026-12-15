/**
 * Moti's head, the guide's logo. It is drawn for small sizes: fewer, thicker lines than the whole Moti on the public page, in the
 * same colours. Android has the same drawing in ic_moti_head.xml. It is always beside a name, so it has none of its own.
 */
export function MotiHead({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" aria-hidden className={className}>
      <rect x={2} y={24} width={12} height={21} rx={6} className="fill-moti-teal-deep" />
      <rect x={50} y={24} width={12} height={21} rx={6} className="fill-moti-teal-deep" />
      <rect x={6.5} y={7} width={51} height={51} rx={24} strokeWidth={1.5} className="fill-paper stroke-moti-line" />
      <path d="M22.5 8.9 Q32 6.7 41.5 8.9 L38.5 14 Q36.5 17 32 17 Q27.5 17 25.5 14 Z" className="fill-moti-teal" />
      <rect x={12} y={20} width={40} height={30} rx={13} className="fill-moti-visor" />
      {[23.5, 40.5].map((x) => (
        <g key={x}>
          <circle cx={x} cy={33} r={6} className="fill-moti-glow" />
          <circle cx={x} cy={33} r={3.4} className="fill-moti-visor" />
          <circle cx={x + 1.6} cy={31.4} r={1.5} className="fill-paper" />
        </g>
      ))}
      <path d="M27.5 42.5 Q32 46 36.5 42.5" fill="none" strokeWidth={2.2} strokeLinecap="round" className="stroke-moti-glow" />
    </svg>
  )
}
