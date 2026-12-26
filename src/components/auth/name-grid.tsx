// The candidate's name block of an answer sheet: a column for each letter, A to Z down the side.
// The bubbles fill in as the username is typed.
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const COLUMNS = 12;
const STEP = 30;
const TOP = 46;

export function NameGrid({ name, className = "" }: { name: string; className?: string }) {
  const typed = name.toUpperCase().slice(0, COLUMNS).padEnd(COLUMNS, " ");
  return (
    <svg viewBox={`0 0 ${COLUMNS * STEP + 2} ${TOP + LETTERS.length * STEP}`} className={className} aria-hidden>
      {[...typed].map((char, col) => {
        const x = col * STEP + 1;
        return (
          <g key={col}>
            <rect x={x + 1} y={1} width={STEP - 4} height={32} rx={7} className={char === " " ? "fill-none stroke-white/35" : "fill-white stroke-white"} strokeWidth={1.5} />
            <text x={x + STEP / 2 - 1} y={23} textAnchor="middle" fontSize={17} fontWeight={800} className="fill-exam-dark font-heading">
              {char}
            </text>
            {[...LETTERS].map((letter, row) => {
              const on = letter === char;
              const cx = x + STEP / 2 - 1;
              const cy = TOP + row * STEP + STEP / 2;
              return (
                <g key={letter}>
                  <circle cx={cx} cy={cy} r={10.5} className="fill-none stroke-white/30" strokeWidth={1.25} />
                  <text x={cx} y={cy + 3.5} textAnchor="middle" fontSize={10} fontWeight={600} className="fill-white/55">
                    {letter}
                  </text>
                  {on && (
                    <circle
                      key={`${col}${letter}`}
                      cx={cx}
                      cy={cy}
                      r={11.5}
                      className="bubble-filled fill-exam-pop"
                      style={{ transformBox: "fill-box", transformOrigin: "center", animationDelay: `${col * 25}ms`, animationFillMode: "backwards" }}
                    />
                  )}
                </g>
              );
            })}
          </g>
        );
      })}
    </svg>
  );
}
