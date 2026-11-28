/** The three rising bands of the Anuma symbol, drawn in a 362 × 187 box. */
export const SYMBOL_PATH =
  "M0 187L153.6 16.4Q168.3 0 190.3 0L235 0Q252 0 260.6 14.7L270.8 32L232.5 32Q216.5 32 205.8 43.9L97.1 164.7Q77 187 47 187ZM109.5 187L212.7 72.4Q227.4 56 249.4 56L267.9 56Q284.9 56 293.5 70.7L303.7 88L291.6 88Q275.6 88 264.9 99.9L206.6 164.7Q186.5 187 156.5 187ZM219 187L264 137Q305.5 90.9 332.6 137L362 187Z";

/** The Anuma mark: three rising bands, trust that grows with each on-time repayment, in champagne on ink. */
export function Mark({ className = "size-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 28 28" aria-hidden className={className}>
      <rect width="28" height="28" rx="8" fill="#030712" />
      <path transform="translate(4.5 8.9) scale(0.0525)" fill="#e6dccf" d={SYMBOL_PATH} />
    </svg>
  );
}
