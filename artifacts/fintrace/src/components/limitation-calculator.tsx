import { useMemo, useState } from "react";
import { CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Notice, nativeSelect } from "@/components/common";
import { fdate } from "@/lib/format";
import { LIMITATION_RULES, daysUntil, limitationDeadline, periodLabel, type LimitationRule } from "@/lib/practice";

export type LimitationResult = { rule: LimitationRule | null; label: string; provision: string | null; startDate: string; excludedDays: number; deadline: string };

const groups = [...new Set(LIMITATION_RULES.map((r) => r.group))];

/** Works out the last date to file. With onSave, the result can be kept on a case as an alert. */
export function LimitationCalculator({ onSave, saving }: { onSave?: (r: LimitationResult) => void; saving?: boolean }) {
  const [key, setKey] = useState(LIMITATION_RULES[4]!.key);
  const [start, setStart] = useState("");
  const [excluded, setExcluded] = useState("0");
  const [custom, setCustom] = useState({ label: "", n: "30", unit: "days" as "days" | "months" | "years" });
  const rule = key === "custom" ? null : LIMITATION_RULES.find((r) => r.key === key) ?? null;
  const period = rule ? rule.period : { n: Math.max(1, Number(custom.n) || 0), unit: custom.unit };
  const ex = Math.max(0, Math.floor(Number(excluded) || 0));
  const deadline = useMemo(() => (/^\d{4}-\d{2}-\d{2}$/.test(start) ? limitationDeadline(start, period, ex) : null), [start, period.n, period.unit, ex]);
  const left = deadline ? daysUntil(deadline) : null;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <Field label="What are you filing?" className="md:col-span-2">
          <select className={nativeSelect + " w-full"} value={key} onChange={(e) => setKey(e.target.value)} data-testid="select-limitation-rule">
            {groups.map((g) => (
              <optgroup key={g} label={g}>
                {LIMITATION_RULES.filter((r) => r.group === g).map((r) => <option key={r.key} value={r.key}>{r.label} — {periodLabel(r.period)}</option>)}
              </optgroup>
            ))}
            <option value="custom">Other — enter the period myself</option>
          </select>
        </Field>
        {rule ? (
          <div className="md:col-span-2 rounded-md bg-muted/50 px-3 py-2 text-xs leading-relaxed" data-testid="text-limitation-rule">
            <div><span className="font-semibold">{rule.provision}</span> · {periodLabel(rule.period)}</div>
            <div className="text-muted-foreground">Starts from: {rule.from}</div>
            {rule.note && <div className="text-muted-foreground">{rule.note}</div>}
          </div>
        ) : (
          <>
            <Field label="Describe it"><Input value={custom.label} onChange={(e) => setCustom({ ...custom, label: e.target.value })} placeholder="e.g. Appeal under the Rent Act" data-testid="input-custom-label" /></Field>
            <Field label="Period">
              <div className="flex flex-wrap gap-2">
                <Input type="number" min={1} value={custom.n} onChange={(e) => setCustom({ ...custom, n: e.target.value })} className="w-24" data-testid="input-custom-period" />
                <select className={nativeSelect} value={custom.unit} onChange={(e) => setCustom({ ...custom, unit: e.target.value as "days" })}>
                  <option value="days">days</option><option value="months">months</option><option value="years">years</option>
                </select>
              </div>
            </Field>
          </>
        )}
        <Field label="Starting date"><Input type="date" value={start} onChange={(e) => setStart(e.target.value)} data-testid="input-limitation-start" /></Field>
        <Field label="Days to exclude" hint="e.g. time taken to get the certified copy (s.12) or time spent in a wrong court in good faith (s.14)">
          <Input type="number" min={0} value={excluded} onChange={(e) => setExcluded(e.target.value)} data-testid="input-limitation-excluded" />
        </Field>
      </div>
      {deadline && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border px-4 py-3" data-testid="result-limitation">
          <div className="flex items-center gap-3">
            <CalendarClock className="h-6 w-6 text-[hsl(var(--teal))]" />
            <div>
              <div className="text-xs text-muted-foreground">Last date to file</div>
              <div className="text-lg font-semibold" data-testid="text-limitation-deadline">{fdate(deadline)}</div>
              <div className={left! < 0 ? "text-xs text-destructive font-medium" : left! <= 7 ? "text-xs text-[hsl(var(--brass))] font-medium" : "text-xs text-muted-foreground"}>
                {left! < 0 ? `Expired ${-left!} day${left === -1 ? "" : "s"} ago — consider a delay-condonation application (s.5)` : left === 0 ? "Today is the last day" : `${left} day${left === 1 ? "" : "s"} left`}
              </div>
            </div>
          </div>
          {onSave && (
            <Button disabled={saving || (!rule && !custom.label.trim())} data-testid="button-save-limitation"
              onClick={() => onSave({ rule, label: rule?.label ?? custom.label.trim(), provision: rule?.provision ?? null, startDate: start, excludedDays: ex, deadline })}>
              Save to this case
            </Button>
          )}
        </div>
      )}
      <Notice tone="brass">If the last day falls on a court holiday, it can be filed on the day the court reopens (s.4). Check the starting point and any special law that changes the period before relying on this date.</Notice>
    </div>
  );
}
