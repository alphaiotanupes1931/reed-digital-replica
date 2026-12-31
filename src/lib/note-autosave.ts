import type { Note } from "@/hooks/use-home-office";

/**
 * Autosave that never drops text. Every keystroke is kept in this browser first,
 * then saved to the account; the local copy is only cleared once the account has it.
 */
export interface NoteDraft { title: string; content: string; note_date: string }
export type SaveState = "idle" | "saving" | "saved" | "error";
interface Stored extends NoteDraft { base: string | null }
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;
/** Writes the note and returns the stored version's `updated_at`. */
export type WriteNote = (id: string, draft: NoteDraft) => Promise<string>;

const prefix = (userId: string) => `ho-note:${userId}:`;
const same = (a: NoteDraft, b: NoteDraft) => a.title === b.title && a.content === b.content && a.note_date === b.note_date;
export const toDraft = (n: Pick<Note, "title" | "content" | "note_date">): NoteDraft => ({ title: n.title ?? "", content: n.content, note_date: n.note_date });

const active = new Map<string, NoteSaver>();
/** Resolves once any save still running for this note has finished. */
export const settled = (id: string) => active.get(id)?.flush() ?? Promise.resolve();

export function readDraft(userId: string, id: string, store: Store = localStorage): Stored | null {
  try { return JSON.parse(store.getItem(prefix(userId) + id) || "null"); } catch { return null; }
}

export class NoteSaver {
  private latest: NoteDraft;
  private saved: NoteDraft;
  private timer?: ReturnType<typeof setTimeout>;
  private running?: Promise<void>;
  private discarded = false;
  onState: (s: SaveState) => void = () => {};

  constructor(private userId: string, readonly id: string, private write: WriteNote, saved: NoteDraft, private base: string | null, initial = saved, private store: Store = localStorage) {
    this.saved = saved;
    this.latest = initial;
    if (!same(saved, initial)) this.schedule(0);
  }

  change(draft: NoteDraft) {
    this.latest = draft;
    this.keepLocal();
    this.onState("saving");
    this.schedule(700);
  }

  flush(): Promise<void> {
    clearTimeout(this.timer);
    this.running ??= this.run().finally(() => { this.running = undefined; });
    return this.running;
  }

  /** The note is being deleted: stop saving and forget the local copy. */
  async discard() {
    this.discarded = true;
    clearTimeout(this.timer);
    await this.running;
    this.store.removeItem(prefix(this.userId) + this.id);
  }

  private schedule(ms: number) {
    clearTimeout(this.timer);
    active.set(this.id, this);
    this.timer = setTimeout(() => this.flush(), ms);
  }
  private keepLocal() {
    try { this.store.setItem(prefix(this.userId) + this.id, JSON.stringify({ ...this.latest, base: this.base })); } catch { /* storage full: the account save still runs */ }
  }

  private async run() {
    while (!this.discarded && !same(this.latest, this.saved)) {
      const draft = this.latest;
      if (this.base === null && !draft.title.trim() && !draft.content.trim()) break;
      this.onState("saving");
      try {
        this.base = await this.write(this.id, draft);
        this.saved = draft;
        if (same(this.latest, draft)) this.store.removeItem(prefix(this.userId) + this.id);
        else this.keepLocal();
      } catch {
        this.onState("error");
        if (!this.discarded) this.schedule(5000);
        return;
      }
    }
    if (active.get(this.id) === this) active.delete(this.id);
    this.onState(this.base === null ? "idle" : "saved");
  }
}

/** After a notes reset: drops text kept in this browser, so deleted notes don't come back. */
export function forgetDrafts(userId: string, store: Store = localStorage) {
  Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k?.startsWith(prefix(userId))).forEach((k) => store.removeItem(k));
}

/**
 * Saves text left behind by a closed tab or a lost connection. When the note has
 * changed elsewhere since, the local text becomes its own note instead of replacing it.
 */
export async function recoverDrafts(userId: string, read: (id: string) => Promise<Note | null>, write: WriteNote, store: Store = localStorage): Promise<number> {
  const keys = Array.from({ length: store.length }, (_, i) => store.key(i)!).filter((k) => k?.startsWith(prefix(userId)));
  let recovered = 0;
  for (const key of keys) {
    const id = key.slice(prefix(userId).length);
    if (active.has(id)) continue;
    const draft = readDraft(userId, id, store);
    if (draft && (draft.title.trim() || draft.content.trim() || draft.base)) {
      const note = await read(id);
      const text = { title: draft.title, content: draft.content, note_date: draft.note_date };
      if (!note || !same(toDraft(note), text)) {
        await write(note && note.updated_at !== draft.base ? crypto.randomUUID() : id, note && note.updated_at !== draft.base ? { ...text, title: `${draft.title || "Untitled note"} (recovered)` } : text);
        recovered++;
      }
    }
    store.removeItem(key);
  }
  return recovered;
}
