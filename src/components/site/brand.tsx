/** The portal's mark: four answer bubbles, one filled in. Takes the text colour around it. */
export function BrandMark({ className = "size-8" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden>
      <g fill="none" stroke="currentColor" strokeWidth="2.75">
        <circle cx="8.5" cy="8.5" r="5.6" />
        <circle cx="8.5" cy="23.5" r="5.6" />
        <circle cx="23.5" cy="23.5" r="5.6" />
      </g>
      <circle cx="23.5" cy="8.5" r="7" fill="currentColor" />
    </svg>
  );
}
