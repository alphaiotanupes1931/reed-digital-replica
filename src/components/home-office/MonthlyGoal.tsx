import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Budget, must, useAccount, useSave } from "@/hooks/use-home-office";
import { formatMoney, monthSummary, todayISO } from "@/lib/home-office";
import { Field, FormDialog, inputCls, Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

/** Hidden entries and the goal used to live only in one browser; move them to the account once. */
export function useLegacySettings(budget?: Budget) {
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  useEffect(() => {
    if (!budget) return;
    const read = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) || "[]"); } catch { return []; } };
    const known = new Set(budget.entries.map((e) => e.id));
    const keys = ["bills_hidden_extra", "bills_hidden_exp"];
    const ids = keys.flatMap(read).filter((id) => known.has(id));
    const goal = Number(localStorage.getItem("rdg-retainer-goal"));
    (async () => {
      if (ids.length) {
        await must(supabase.from("extra_income").update({ hidden: true }).in("id", ids).eq("owner_user_id", userId));
        keys.forEach((k) => localStorage.removeItem(k));
      }
      if (goal > 0 && profile && profile.monthly_income_goal == null) {
        await must(supabase.from("profiles").update({ monthly_income_goal: goal }).eq("user_id", userId));
        localStorage.removeItem("rdg-retainer-goal");
        await qc.invalidateQueries({ queryKey: ["account"] });
      }
      if (ids.length) await qc.invalidateQueries({ queryKey: ["ho"] });
    })().catch((e) => console.warn("Saved view settings will be moved next time:", e.message));
    // Runs when the entries first arrive.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!budget]);
}

/** One goal for all money coming in, so it sits outside the two trackers. */
export default function MonthlyGoal({ budget }: { budget: Budget }) {
  const { userId, profile } = useAccount();
  const qc = useQueryClient();
  useLegacySettings(budget);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const save = useSave((goal: number | null) => must(supabase.from("profiles").update({ monthly_income_goal: goal }).eq("user_id", userId).select("user_id").single()), {
    success: "Goal saved", onSuccess: () => { setOpen(false); qc.invalidateQueries({ queryKey: ["account"] }); },
  });
  const goal = Number(profile?.monthly_income_goal ?? 0);
  const sum = monthSummary(budget.entries, budget.payments, todayISO().slice(0, 7));
  const made = sum.income - sum.expenses;
  const progress = goal > 0 ? Math.max(0, Math.min(100, (made / goal) * 100)) : 0;
  return (
    <Panel title="My money goal this month">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-lg">{goal > 0 ? <><span className="font-medium tabular-nums">{formatMoney(made)}</span> of {formatMoney(goal)}</> : "Pick an amount you want to make each month."}</p>
        <Button variant="soft" onClick={() => { setDraft(goal ? String(goal) : ""); setOpen(true); }}>{goal > 0 ? "Change my goal" : "Set my goal"}</Button>
      </div>
      {goal > 0 && (
        <>
          <div role="progressbar" aria-label="Monthly goal" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100} className="mt-5 h-3 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-brand" style={{ width: `${progress}%` }} /></div>
          <p className="mt-3 text-base text-foreground/70">Counts personal and business income, minus business expenses.</p>
        </>
      )}
      <FormDialog open={open} onOpenChange={setOpen} title="My money goal" description="How much do you want to make each month?">
        <form className="mt-2 grid gap-5" onSubmit={(e) => { e.preventDefault(); save.mutate(Number(draft) > 0 ? Number(draft) : null); }}>
          <Field label="Goal in dollars" hint="Leave this empty if you don't want a goal.">{(p) => <input {...p} type="number" min="0" step="0.01" inputMode="decimal" value={draft} onChange={(e) => setDraft(e.target.value)} className={inputCls} autoFocus />}</Field>
          <div className="flex flex-wrap justify-end gap-2"><Button type="button" variant="quiet" onClick={() => setOpen(false)}>Cancel</Button><Button type="submit" variant="ink" disabled={save.isPending}>Save goal</Button></div>
        </form>
      </FormDialog>
    </Panel>
  );
}
