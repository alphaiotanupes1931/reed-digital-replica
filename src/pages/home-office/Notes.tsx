import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { fetchAll, must, Note, useAccount, useSave } from "@/hooks/use-home-office";
import { addDays, addMonths, daysInMonth, formatDate, formatMonth, parseDate, todayISO } from "@/lib/home-office";
import { NoteDraft, NoteSaver, readDraft, recoverDrafts, SaveState, settled, toDraft } from "@/lib/note-autosave";
import { likeTerm } from "@/components/home-office/GlobalSearch";
import { copyText, EmptyState, ErrorState, inputCls, ListSkeleton, PageHeader, Panel, Segmented, Stepper, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const PAGE = 50;
const readNote = async (userId: string, id: string) => must(supabase.from("daily_notes").select("*").eq("id", id).eq("owner_user_id", userId).maybeSingle());
const writeNote = (userId: string) => async (id: string, d: NoteDraft) => {
  const row = await must(supabase.from("daily_notes").upsert({ id, owner_user_id: userId, title: d.title.trim() || null, content: d.content, note_date: d.note_date }).select("updated_at").single());
  return row!.updated_at;
};

export default function Notes() {
  const [params, setParams] = useSearchParams();
  const view = params.get("view") === "summary" ? "summary" : "notes";
  const { userId } = useAccount();
  const qc = useQueryClient();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    recoverDrafts(userId, (id) => readNote(userId, id), writeNote(userId))
      .then((n) => { if (n) { toast.success(n === 1 ? "Recovered unsaved text from last time" : `Recovered ${n} unsaved notes`); qc.invalidateQueries({ queryKey: ["ho", userId, "notes"] }); } })
      .catch((e) => console.warn("Unsaved text is still kept in this browser:", e.message))
      .finally(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [userId, qc]);
  const startNote = () => setParams({ note: crypto.randomUUID(), new: "1" });
  return (
    <>
      <PageHeader title="Notes" description="Everything saves as you type."
        actions={<><Segmented label="View" value={view} onChange={(v) => setParams(v === "summary" ? { view: "summary" } : {})} options={[{ value: "notes", label: "Notes" }, { value: "summary", label: "Summaries" }]} /><Button variant="ink" onClick={startNote}>New note</Button></>} />
      {!ready ? <Panel flush><ListSkeleton /></Panel> : view === "summary" ? <Summaries /> : <Workspace onNew={startNote} />}
    </>
  );
}

function Workspace({ onNew }: { onNew: () => void }) {
  const { userId } = useAccount();
  const [params, setParams] = useSearchParams();
  const selected = params.get("note");
  const [q, setQ] = useState("");
  const [term, setTerm] = useState("");
  useEffect(() => { const t = setTimeout(() => setTerm(q.trim()), 250); return () => clearTimeout(t); }, [q]);

  const list = useInfiniteQuery({
    queryKey: ["ho", userId, "notes", term],
    initialPageParam: 0,
    queryFn: async ({ pageParam }) => {
      let query = supabase.from("daily_notes").select("id, title, content, pinned, updated_at", { count: "exact" }).eq("owner_user_id", userId);
      if (term) query = query.or(`title.ilike.${likeTerm(term)},content.ilike.${likeTerm(term)}`);
      const { data, error, count } = await query.order("pinned", { ascending: false }).order("updated_at", { ascending: false }).order("id").range(pageParam, pageParam + PAGE - 1);
      if (error) throw error;
      return { rows: data, next: pageParam + data.length < (count ?? 0) && data.length ? pageParam + data.length : undefined };
    },
    getNextPageParam: (p) => p.next,
  });
  const notes = list.data?.pages.flatMap((p) => p.rows) ?? [];
  const nothing = !term && notes.length === 0 && !selected;

  if (list.isSuccess && nothing) return <Panel><EmptyState title="A clear page" body="Write down a call, an idea or what you got done today." action={<Button variant="ink" onClick={onNew}>New note</Button>} /></Panel>;
  return (
    <div className="grid items-start gap-6 md:grid-cols-[17rem_minmax(0,1fr)] lg:grid-cols-[20rem_minmax(0,1fr)]">
      <div className={cn("min-w-0", selected && "hidden md:block")}>
        <input type="search" aria-label="Search notes" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} className={cn(inputCls, "mb-3 rounded-full")} />
        <Panel flush>
          {list.isError ? <ErrorState error={list.error} retry={() => list.refetch()} /> : list.isPending ? <ListSkeleton /> : notes.length === 0
            ? <p className="px-5 py-10 text-center text-sm text-muted-foreground">{term ? `No notes mention “${term}”.` : "Your saved notes appear here."}</p>
            : (
              <ul className="max-h-[70svh] divide-y divide-border/70 overflow-y-auto">
                {notes.map((n) => {
                  const [first, ...rest] = n.content.trim().split("\n");
                  return (
                    <li key={n.id}>
                      <button type="button" aria-current={selected === n.id || undefined} onClick={() => setParams({ note: n.id })}
                        className={cn("block w-full px-5 py-3.5 text-left transition-colors focus-visible:outline-offset-[-2px]", selected === n.id ? "bg-accent" : "hover:bg-accent/60")}>
                        <span className="block truncate text-sm font-medium">{n.title || first || "Untitled note"}</span>
                        <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{(n.title ? first : rest.join(" ").trim()) || "No other text"}</span>
                        <span className="mt-1 block text-xs text-muted-foreground">{n.pinned && <span className="font-medium text-brand-ink">Pinned · </span>}{formatDate(n.updated_at)}</span>
                      </button>
                    </li>
                  );
                })}
                {list.hasNextPage && <li className="p-3 text-center"><Button variant="quiet" disabled={list.isFetchingNextPage} onClick={() => list.fetchNextPage()}>{list.isFetchingNextPage ? "Loading…" : "Show more"}</Button></li>}
              </ul>
            )}
        </Panel>
      </div>
      <div className={cn("min-w-0", !selected && "hidden md:block")}>
        {selected ? <OpenNote key={selected} id={selected} isNew={params.has("new")} onClose={() => setParams({}, { replace: true })} /> : (
          <Panel><EmptyState title="Choose a note" body="Pick one from the list, or start something new." action={<Button variant="soft" onClick={onNew}>New note</Button>} /></Panel>
        )}
      </div>
    </div>
  );
}

function OpenNote({ id, isNew, onClose }: { id: string; isNew: boolean; onClose: () => void }) {
  const { userId } = useAccount();
  // Kept out of the shared refresh and never cached: the editor owns the text once it is open.
  const note = useQuery({
    queryKey: ["open-note", userId, id], gcTime: 0, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async () => { await settled(id); return readNote(userId, id); },
  });
  const local = readDraft(userId, id);
  if (note.isError) return <Panel><ErrorState error={note.error} retry={() => note.refetch()} /></Panel>;
  if (note.isPending) return <Panel flush><ListSkeleton rows={3} /></Panel>;
  if (!note.data && !isNew && !local) return <Panel><EmptyState title="Note not found" body="It may have been deleted." action={<Button variant="soft" onClick={onClose}>Back to notes</Button>} /></Panel>;
  return <NoteEditor id={id} note={note.data} onClose={onClose} />;
}

const STATE: Record<SaveState, string> = { idle: "", saving: "Saving…", saved: "Saved", error: "Not saved yet. Your text is safe here and we'll keep trying." };

function NoteEditor({ id, note, onClose }: { id: string; note: Note | null; onClose: () => void }) {
  const { userId } = useAccount();
  const qc = useQueryClient();
  const confirm = useConfirm();
  const [saved] = useState<NoteDraft>(() => (note ? toDraft(note) : { title: "", content: "", note_date: todayISO() }));
  const [draft, setDraft] = useState<NoteDraft>(() => {
    const local = readDraft(userId, id);
    return local ? { title: local.title, content: local.content, note_date: local.note_date } : saved;
  });
  const [state, setState] = useState<SaveState>("idle");
  const [exists, setExists] = useState(!!note);
  const [pinned, setPinned] = useState(note?.pinned ?? false);
  const saver = useRef<NoteSaver>();

  useEffect(() => {
    const s = new NoteSaver(userId, id, async (nid, d) => {
      const at = await writeNote(userId)(nid, d);
      setExists(true);
      qc.invalidateQueries({ queryKey: ["ho", userId, "notes"] });
      qc.invalidateQueries({ queryKey: ["ho", userId, "recent-notes"] });
      return at;
    }, saved, note?.updated_at ?? null, draft);
    s.onState = setState;
    saver.current = s;
    const flush = () => { s.flush(); };
    const onHide = () => { if (document.visibilityState === "hidden") flush(); };
    window.addEventListener("online", flush);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      window.removeEventListener("online", flush);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
    // One saver for the life of this editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const change = (patch: Partial<NoteDraft>) => { const next = { ...draft, ...patch }; setDraft(next); saver.current?.change(next); };
  const pin = useSave(async (value: boolean) => {
    await saver.current?.flush();
    await must(supabase.from("daily_notes").update({ pinned: value }).eq("id", id).eq("owner_user_id", userId).select("id").single());
  }, { onSuccess: (_, v) => setPinned(v) });
  const remove = useSave(async () => {
    await saver.current?.discard();
    await must(supabase.from("daily_notes").delete().eq("id", id).eq("owner_user_id", userId));
  }, { success: "Note deleted", onSuccess: onClose });

  return (
    <Panel flush className="flex min-h-[60svh] flex-col [&>div:last-child]:flex [&>div:last-child]:flex-1 [&>div:last-child]:flex-col">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-border/70 px-3 py-2.5 md:px-4">
        <Button variant="quiet" className="h-9 md:hidden" onClick={onClose}>‹ Notes</Button>
        <input type="date" aria-label="Note date" value={draft.note_date} onChange={(e) => e.target.value && change({ note_date: e.target.value })} className="h-9 rounded-full bg-transparent px-2.5 text-[13px] text-muted-foreground transition-colors hover:bg-accent" />
        <span role="status" className={cn("order-last w-full px-2.5 text-[13px] sm:order-none sm:w-auto", state === "error" ? "text-destructive" : "text-muted-foreground")}>{STATE[state] || (note ? `Edited ${formatDate(note.updated_at)}` : "")}</span>
        <span className="ml-auto flex">
          <Button variant="quiet" className={cn("h-9", pinned && "text-brand-ink")} aria-pressed={pinned} disabled={!exists || pin.isPending} onClick={() => pin.mutate(!pinned)}>{pinned ? "Unpin" : "Pin"}</Button>
          <Button variant="danger" className="h-9" disabled={remove.isPending} onClick={async () => { if (!exists && !draft.content.trim() && !draft.title.trim()) return onClose(); if (await confirm({ title: "Delete this note?", body: "This can't be undone.", confirm: "Delete note" })) remove.mutate(); }}>Delete</Button>
        </span>
      </div>
      <input aria-label="Title" placeholder="Title" value={draft.title} maxLength={200} autoFocus={!note} onChange={(e) => change({ title: e.target.value })}
        className="w-full bg-transparent px-5 pt-6 font-display text-2xl font-semibold tracking-tight placeholder:text-muted-foreground/50 focus:outline-none md:px-8" />
      <textarea aria-label="Note" placeholder="Start writing" value={draft.content} onChange={(e) => change({ content: e.target.value })}
        className="min-h-[45svh] w-full flex-1 resize-none bg-transparent px-5 pb-8 pt-3 text-[15px] leading-7 placeholder:text-muted-foreground/60 focus:outline-none md:px-8" />
    </Panel>
  );
}

type Period = "week" | "month" | "year";
function Summaries() {
  const { userId } = useAccount();
  const [period, setPeriod] = useState<Period>("week");
  const [anchor, setAnchor] = useState(todayISO());
  const { from, to, label } = useMemo(() => {
    if (period === "week") {
      const from = addDays(anchor, -((parseDate(anchor).getDay() + 6) % 7));
      const to = addDays(from, 6);
      return { from, to, label: `${formatDate(from, { month: "short", day: "numeric" })} – ${formatDate(to, { month: "short", day: "numeric" })}` };
    }
    const month = anchor.slice(0, 7);
    if (period === "month") return { from: `${month}-01`, to: `${month}-${daysInMonth(month)}`, label: formatMonth(month) };
    const year = anchor.slice(0, 4);
    return { from: `${year}-01-01`, to: `${year}-12-31`, label: year };
  }, [period, anchor]);
  const move = (n: number) => setAnchor(period === "week" ? addDays(anchor, 7 * n) : `${addMonths(anchor.slice(0, 7), period === "month" ? n : 12 * n)}-01`);
  const notes = useQuery({
    queryKey: ["ho", userId, "notes", "summary", from, to],
    queryFn: () => fetchAll<Note>((a, b) => supabase.from("daily_notes").select("*", { count: "exact" }).eq("owner_user_id", userId).gte("note_date", from).lte("note_date", to).order("note_date").order("created_at").order("id").range(a, b)),
  });
  const days = new Map<string, Note[]>();
  for (const n of notes.data ?? []) days.set(n.note_date, [...(days.get(n.note_date) ?? []), n]);
  const dayLabel = (d: string) => formatDate(d, { weekday: "long", month: "long", day: "numeric" });
  const copy = async () => {
    const body = [...days].map(([d, list]) => `${dayLabel(d)}\n${list.map((n) => `- ${[n.title, n.content].filter(Boolean).join(": ")}`).join("\n")}`).join("\n\n");
    if (await copyText(`Notes, ${label}\n\n${body}`)) toast.success("Summary copied");
    else toast.error("Your browser blocked copying. Select the text and copy it instead.");
  };
  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Period" value={period} onChange={(p) => { setPeriod(p); setAnchor(todayISO()); }} options={[{ value: "week", label: "Week" }, { value: "month", label: "Month" }, { value: "year", label: "Year" }]} />
        <Stepper unit={period} label={label} onPrev={() => move(-1)} onNext={() => move(1)} nextDisabled={to >= todayISO()} />
        <Button variant="soft" disabled={!days.size} onClick={copy}>Copy summary</Button>
      </div>
      <Panel flush>
        {notes.isError ? <ErrorState error={notes.error} retry={() => notes.refetch()} /> : notes.isPending ? <ListSkeleton /> : !days.size ? <EmptyState title="No notes in this period" body="Notes are grouped here by their date." /> : (
          <div className="divide-y divide-border/70">
            {[...days].map(([d, list]) => (
              <section key={d} className="px-5 py-5 md:px-6">
                <h2 className="mb-3 text-[15px] font-semibold">{dayLabel(d)}</h2>
                <div className="space-y-4">{list.map((n) => <div key={n.id} className="border-l-2 border-brand/40 pl-4 text-sm leading-relaxed">{n.title && <p className="font-medium">{n.title}</p>}<p className="whitespace-pre-wrap break-words">{n.content}</p></div>)}</div>
              </section>
            ))}
          </div>
        )}
      </Panel>
    </>
  );
}
