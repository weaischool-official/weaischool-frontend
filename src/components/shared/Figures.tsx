/** A big number: its figures roll in one after the other, and again when the value changes. Screen readers hear it once. */
export function Figures({ value }: { value: string | number }) {
  const text = String(value);
  return (
    <span className="relative font-heading tracking-tight">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true" key={text} className="roll">
        {[...text].map((c, i) => <span key={i} style={{ animationDelay: `${Math.min(i, 12) * 35}ms` }}>{c}</span>)}
      </span>
    </span>
  );
}
