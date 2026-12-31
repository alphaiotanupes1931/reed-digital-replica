import { FormEvent, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import type { TablesUpdate } from "@/integrations/supabase/types";
import { fetchAll, must, Task, useAccount, useSave, useTasks } from "@/hooks/use-home-office";
import { addDays, formatDate, parseDate, todayISO } from "@/lib/home-office";
import { Choice, copyText, EmptyState, ErrorState, Field, FormDialog, inputCls, ListSkeleton, PageHeader, Panel, tickCls, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

const REPEATS = [{ value: "none", label: "Just once" }, { value: "day", label: "Every day" }, { value: "week", label: "Every week" }, { value: "month", label: "Every month" }];
const repeatLabel = (r: string | null) => (r ? REPEATS.find((x) => x.value === r)?.label ?? null : null);

export const taskTime = (t?: string | null) => t ? new Date(2000, 0, 1, +t.slice(0, 2), +t.slice(3, 5)).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" }) : null;

export function useToggleTask() {
  const { userId } = useAccount();
  return useSave(({ id, completed }: { id: string; completed: boolean }) =>
    must(supabase.from("planner_tasks").update({ completed, completed_at: completed ? new Date().toISOString() : null }).eq("id", id).eq("owner_user_id", userId).select("id").single()));
}
/** Shows the new state while it saves, and falls back if saving fails. */
export const shownDone = (t: Task, toggle: ReturnType<typeof useToggleTask>) => (toggle.isPending && toggle.variables.id === t.id ? toggle.variables.completed : t.completed);

export default function Planner() {
  const { userId } = useAccount();
  const [params, setParams] = useSearchParams();
  const today = todayISO();
  const raw = params.get("day") ?? "";
  const day = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !isNaN(parseDate(raw).getTime()) ? raw : today;
  const go = (d: string) => setParams(d === today ? {} : { day: d }, { replace: true });
  const monday = addDays(day, -((parseDate(day).getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const tasks = useTasks(week[0], week[6]);
  const earlier = useQuery({
    queryKey: ["ho", userId, "tasks", "earlier", today],
    enabled: day === today,
    queryFn: () => fetchAll<Task>((a, b) => supabase.from("planner_tasks").select("*", { count: "exact" }).eq("owner_user_id", userId).eq("completed", false).lt("task_date", today).order("task_date").order("id").range(a, b)),
  });
  const [title, setTitle] = useState("");
  const [time, setTime] = useState("");
  const [repeat, setRepeat] = useState("none");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Task | null>(null);
  const toggle = useToggleTask();
  const add = useSave(() => must(supabase.from("planner_tasks").insert({ owner_user_id: userId, title: title.trim(), task_date: day, task_time: time || null, repeat: repeat === "none" ? null : repeat })), { onSuccess: () => { setTitle(""); setTime(""); setRepeat("none"); } });
  const carry = useSave((ids: string[]) => must(supabase.from("planner_tasks").update({ task_date: today }).in("id", ids).eq("owner_user_id", userId)), { success: "Moved to today" });

  const list = (tasks.data ?? []).filter((t) => t.task_date === day);
  const open = list.filter((t) => !shownDone(t, toggle)), done = list.filter((t) => shownDone(t, toggle));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Please type what you need to do.");
    setError("");
    add.mutate();
  };
  const dayName = day === today ? "Today" : day === addDays(today, 1) ? "Tomorrow" : day === addDays(today, -1) ? "Yesterday" : formatDate(day, { weekday: "long" });

  const copyUpdate = async () => {
    try {
      const previous = await must(supabase.from("planner_tasks").select("title").eq("owner_user_id", userId).eq("completed", true).eq("task_date", addDays(day, -1)).order("created_at"));
      const notes = await must(supabase.from("daily_notes").select("title, content").eq("owner_user_id", userId).eq("note_date", addDays(day, -1)).order("created_at"));
      const did = [...(previous ?? []).map((t) => t.title), ...(notes ?? []).map((n) => n.title || n.content.trim().split("\n")[0]).filter(Boolean)];
      const block = (items: string[], none: string) => (items.length ? items.map((i) => `- ${i}`).join("\n") : none);
      const ok = await copyText(`Yesterday\n${block(did, "Nothing recorded.")}\n\nToday\n${block(list.map((t) => t.title), "Nothing planned yet.")}\n\nProblems\nNone.`);
      if (ok) toast.success("Copied. You can paste it in an email or text."); else toast.error("Your browser blocked copying.");
    } catch {
      toast.error("The update couldn't be put together. Please try again.");
    }
  };

  const row = (t: Task) => (
    <li key={t.id} className="flex items-start gap-3.5 px-5 py-5 md:px-7">
      <Checkbox className={cn(tickCls, "mt-0.5 shrink-0")} checked={shownDone(t, toggle)} aria-label={`Done: ${t.title}`} disabled={toggle.isPending} onCheckedChange={(v) => toggle.mutate({ id: t.id, completed: v === true })} />
      <div className="min-w-0 flex-1">
        <span className={cn("block break-words text-lg", shownDone(t, toggle) && "text-foreground/70 line-through")}>{t.title}</span>
        {(t.task_time || t.repeat || t.task_date < day) && <span className="text-base text-foreground/70">{[t.task_date < day && `From ${formatDate(t.task_date, { weekday: "long", month: "short", day: "numeric" })}`, taskTime(t.task_time), repeatLabel(t.repeat)].filter(Boolean).join(" · ")}</span>}
      </div>
      <Button type="button" variant="soft" onClick={() => setEditing(t)} aria-label={`Change ${t.title}`}>Change</Button>
    </li>
  );

  return (
    <>
      <PageHeader title={dayName} description={formatDate(day, { weekday: "long", month: "long", day: "numeric", year: "numeric" })}
        actions={<>{day !== today && <Button variant="quiet" onClick={() => go(today)}>Go to today</Button>}<Button variant="soft" onClick={copyUpdate}>Copy my daily update</Button></>} />
      <div className="mb-8 flex items-center gap-2">
        <Button variant="soft" className="h-auto min-h-12 w-10 self-stretch rounded-lg p-0 text-2xl md:w-12" aria-label="Day before" onClick={() => go(addDays(day, -1))}>‹</Button>
        <div className="grid min-w-0 flex-1 grid-cols-7 gap-1 rounded-lg border border-border bg-card p-1.5">
          {week.map((d) => {
            const left = (tasks.data ?? []).filter((t) => t.task_date === d && !t.completed).length;
            return (
              <button key={d} type="button" onClick={() => go(d)} aria-pressed={d === day} aria-label={`${formatDate(d, { weekday: "long", month: "long", day: "numeric" })}, ${left} open`}
                className={cn("flex flex-col items-center rounded-md py-3", d === day ? "bg-foreground text-background" : "hover:bg-secondary")}>
                <span className={cn("text-sm sm:text-base", d === day ? "text-background/70" : "text-foreground/70")}>{formatDate(d, { weekday: "short" })}</span>
                <span className={cn("mt-0.5 font-display text-base font-semibold tabular-nums", d === today && d !== day && "text-brand-ink")}>{Number(d.slice(8))}</span>
                <span aria-hidden className={cn("mt-1 h-1 w-1 rounded-full", left ? "bg-brand" : "bg-transparent")} />
              </button>
            );
          })}
        </div>
        <Button variant="soft" className="h-auto min-h-12 w-10 self-stretch rounded-lg p-0 text-2xl md:w-12" aria-label="Day after" onClick={() => go(addDays(day, 1))}>›</Button>
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="grid min-w-0 gap-6">
          {day === today && !!earlier.data?.length && (
            <Panel flush className="border-2 border-foreground" title="Not done yet" description={earlier.data.length === 1 ? "1 thing left over from before today." : `${earlier.data.length} things left over from before today.`}
              action={<Button variant="soft" disabled={carry.isPending} onClick={() => carry.mutate(earlier.data.map((t) => t.id))}>{earlier.data.length === 1 ? "Move it to today" : "Move all to today"}</Button>}>
              <ul className="divide-y divide-border">{earlier.data.slice(0, 10).map(row)}</ul>
              {earlier.data.length > 10 && <p className="border-t border-border px-5 py-4 text-base text-foreground/70 md:px-7">and {earlier.data.length - 10} more</p>}
            </Panel>
          )}
          <Panel flush>
            <form onSubmit={submit} className="border-b border-border p-4 md:px-7">
              <div className="flex flex-wrap gap-2">
                <input id="new-task" aria-label="New task" aria-invalid={!!error} value={title} maxLength={300} placeholder={`What do you need to do ${day === today ? "today" : `on ${formatDate(day, { weekday: "long" })}`}?`} onChange={(e) => { setTitle(e.target.value); setError(""); }} className={cn(inputCls, "w-full flex-1 basis-52")} />
                <input aria-label="Time, optional" type="time" value={time} onChange={(e) => setTime(e.target.value)} className={cn(inputCls, "w-36 flex-none")} />
                <div className="w-44 flex-none"><Choice aria-label="How often" value={repeat} onChange={setRepeat} options={REPEATS} /></div>
                <Button type="submit" variant="ink" disabled={add.isPending}>{add.isPending ? "Adding…" : "Add"}</Button>
              </div>
              {error && <p role="alert" className="mt-2 text-base text-destructive">{error}</p>}
            </form>
            {tasks.isError ? <ErrorState error={tasks.error} retry={() => tasks.refetch()} /> : tasks.isPending ? <ListSkeleton rows={3} /> : list.length === 0
              ? <EmptyState title="Nothing to do yet" body={day < today ? "There was nothing on this day." : "Type something in the box above and press Add."} action={day < today ? <Button variant="soft" onClick={() => go(today)}>Go to today</Button> : <Button variant="soft" onClick={() => document.getElementById("new-task")?.focus()}>Add something</Button>} />
              : (
                <>
                  {open.length > 0 ? <ul className="divide-y divide-border">{open.map(row)}</ul> : <p className="px-6 py-8 text-center text-base text-foreground/70">Everything is done for this day.</p>}
                  {done.length > 0 && <><p className="border-t border-border bg-muted px-5 py-2.5 text-base font-medium text-foreground/70 md:px-7">Done · {done.length}</p><ul className="divide-y divide-border border-t border-border">{done.map(row)}</ul></>}
                </>
              )}
          </Panel>
        </div>
        <Goals />
      </div>
      {editing && <TaskDialog key={editing.id} task={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function TaskDialog({ task, onClose }: { task: Task; onClose: () => void }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [form, setForm] = useState({ title: task.title, task_date: task.task_date, task_time: task.task_time?.slice(0, 5) ?? "", repeat: task.repeat ?? "none" });
  const [error, setError] = useState("");
  const save = useSave((patch: TablesUpdate<"planner_tasks">) => must(supabase.from("planner_tasks").update(patch).eq("id", task.id).eq("owner_user_id", userId).select("id").single()), { success: "Changes saved", onSuccess: onClose });
  const remove = useSave(() => must(supabase.from("planner_tasks").delete().eq("id", task.id).eq("owner_user_id", userId).select("id").single()), { success: "Task deleted", onSuccess: onClose });
  return (
    <FormDialog open onOpenChange={(o) => !o && onClose()} title="Change this task" description="Change the words, or move it to another day.">
      <form noValidate className="mt-2 grid grid-cols-2 gap-4" onSubmit={(e) => { e.preventDefault(); if (!form.title.trim()) return setError("Please type what you need to do."); if (!form.task_date) return setError("Please choose a day."); save.mutate({
        title: form.title.trim(), task_date: form.task_date, task_time: form.task_time || null, repeat: form.repeat === "none" ? null : form.repeat,
        // A new day or a new "how often" starts the count again from here.
        ...(form.task_date !== task.task_date || form.repeat !== (task.repeat ?? "none") ? { repeat_from: null } : {}),
      }); }}>
        <Field label="What do you need to do?" error={error} className="col-span-2">{(p) => <input {...p} value={form.title} maxLength={300} onChange={(e) => setForm({ ...form, title: e.target.value })} className={inputCls} autoFocus />}</Field>
        <Field label="What day?">{(p) => <input {...p} type="date" value={form.task_date} onChange={(e) => setForm({ ...form, task_date: e.target.value })} className={inputCls} />}</Field>
        <Field label="What time?" optional>{(p) => <input {...p} type="time" value={form.task_time} onChange={(e) => setForm({ ...form, task_time: e.target.value })} className={inputCls} />}</Field>
        <Field label="How often?" className="col-span-2">{(p) => <Choice {...p} value={form.repeat} onChange={(v) => setForm({ ...form, repeat: v })} options={REPEATS} />}</Field>
        <div className="col-span-2 flex flex-wrap justify-between gap-2">
          <Button type="button" variant="danger" disabled={remove.isPending} onClick={async () => { if (await confirm({ title: "Delete this task?", body: task.repeat ? `“${task.title}” will stop repeating too.` : task.title, confirm: "Yes, delete it" })) remove.mutate(); }}>Delete</Button>
          <span className="flex gap-2"><Button type="button" variant="quiet" onClick={onClose}>Cancel</Button><Button type="submit" variant="ink" disabled={save.isPending}>Save</Button></span>
        </div>
      </form>
    </FormDialog>
  );
}

function Goals() {
  const { userId } = useAccount();
  const [title, setTitle] = useState("");
  const goals = useQuery({ queryKey: ["ho", userId, "goals"], queryFn: async () => (await must(supabase.from("goals").select("*").eq("owner_user_id", userId).order("completed").order("created_at"))) ?? [] });
  const add = useSave(() => must(supabase.from("goals").insert({ owner_user_id: userId, title: title.trim() })), { onSuccess: () => setTitle("") });
  const toggle = useSave(({ id, completed }: { id: string; completed: boolean }) => must(supabase.from("goals").update({ completed, completed_at: completed ? new Date().toISOString() : null }).eq("id", id).eq("owner_user_id", userId).select("id").single()));
  const remove = useSave((id: string) => must(supabase.from("goals").delete().eq("id", id).eq("owner_user_id", userId).select("id").single()), { success: "Goal removed" });
  return (
    <Panel title="Goals" description="Bigger things you want to get done.">
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (title.trim()) add.mutate(); }}>
        <input aria-label="New goal" placeholder="Type a goal" value={title} maxLength={200} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
        <Button type="submit" variant="soft" disabled={add.isPending || !title.trim()}>Add</Button>
      </form>
      {goals.isError ? <p role="alert" className="mt-4 text-base text-destructive">Goals couldn't be loaded. <button type="button" className="underline" onClick={() => goals.refetch()}>Try again</button></p>
        : goals.isPending ? <p role="status" className="mt-4 text-base text-foreground/70">Loading…</p>
        : goals.data.length === 0 ? <p className="mt-4 text-base text-foreground/70">No goals yet. Type your first one above.</p> : (
          <ul className="mt-4 space-y-3">
            {goals.data.map((g) => (
              <li key={g.id} className="flex items-start gap-3 text-base">
                <Checkbox className={cn(tickCls, "shrink-0")} checked={g.completed} aria-label={`Goal done: ${g.title}`} disabled={toggle.isPending} onCheckedChange={(v) => toggle.mutate({ id: g.id, completed: v === true })} />
                <span className={cn("min-w-0 flex-1 break-words", g.completed && "text-foreground/70 line-through")}>{g.title}</span>
                <button type="button" aria-label={`Remove goal ${g.title}`} onClick={() => remove.mutate(g.id)} className="text-base text-foreground/70 hover:text-destructive">Remove</button>
              </li>
            ))}
          </ul>
        )}
    </Panel>
  );
}
