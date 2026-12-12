/**
 * Genkō yōshi square: the light writing grid used in Japanese school notebooks.
 * A solid frame with dashed centre cross guides, drawn behind the character.
 */
export default function GenkoGrid({
  className = "",
  diagonals = false,
}: {
  className?: string;
  /** Kanji practice sheets sometimes add diagonals; off by default. */
  diagonals?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 100 100"
      className={`pointer-events-none absolute inset-0 h-full w-full ${className}`}
      aria-hidden="true"
    >
      <rect x="0.75" y="0.75" width="98.5" height="98.5" rx="2" fill="none" stroke="var(--color-rule)" strokeWidth="1.5" />
      <g stroke="var(--color-rule)" strokeWidth="0.6" strokeDasharray="2.2 2.2" vectorEffect="non-scaling-stroke">
        <line x1="50" y1="2" x2="50" y2="98" />
        <line x1="2" y1="50" x2="98" y2="50" />
        {diagonals && (
          <>
            <line x1="2" y1="2" x2="98" y2="98" />
            <line x1="98" y1="2" x2="2" y2="98" />
          </>
        )}
      </g>
    </svg>
  );
}
