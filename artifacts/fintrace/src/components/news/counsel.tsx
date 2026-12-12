export type NewsCounsel = { name: string; firm: string | null; side: "petitioner" | "respondent" | "other"; senior: boolean; government: boolean };

/** Judgments often print names in capitals ("G.V. SHASHI KUMAR"); show them in title case, keeping initials. */
export function counselName(n: string): string {
  if (n !== n.toUpperCase()) return n;
  return n.toLowerCase().replace(/(^|[\s.&(-])([a-z])/g, (_m, p: string, c: string) => p + c.toUpperCase());
}

/** Who appeared for each side, for the "For lawyers" view. */
export function CounselList({ counsel }: { counsel: NewsCounsel[] }) {
  const sides = [
    { id: "petitioner", label: "For the petitioner / appellant" },
    { id: "respondent", label: "For the respondent" },
    { id: "other", label: "Also appeared" },
  ] as const;
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      {sides.map((s) => {
        const list = counsel.filter((c) => c.side === s.id);
        if (!list.length) return null;
        return (
          <div key={s.id} className="min-w-0 border p-4">
            <p className="mb-3 text-sm font-semibold">{s.label}</p>
            <ul className="space-y-2 text-sm">
              {list.map((c) => (
                <li key={c.name} className="leading-snug">
                  {counselName(c.name)}
                  {c.senior && <span className="text-muted-foreground">, Senior Advocate</span>}
                  {c.firm && <span className="text-muted-foreground"> · {c.firm}</span>}
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
