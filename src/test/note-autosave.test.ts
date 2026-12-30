import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NoteSaver, readDraft, recoverDrafts } from "@/lib/note-autosave";
import type { Note } from "@/hooks/use-home-office";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
const blank = { title: "", content: "", note_date: "2026-12-30" };
const text = (content: string) => ({ ...blank, content });

beforeEach(() => { localStorage.clear(); vi.useFakeTimers(); });
afterEach(() => vi.useRealTimers());

it("keeps text in the browser until the account has it, and retries a failed save", async () => {
  const write = vi.fn().mockRejectedValueOnce(new Error("offline")).mockResolvedValue("v1");
  const saver = new NoteSaver("u", "n1", write, blank, null);
  saver.change(text("call the client"));
  expect(readDraft("u", "n1")?.content).toBe("call the client");
  await vi.advanceTimersByTimeAsync(700);
  expect(readDraft("u", "n1")?.content).toBe("call the client");
  await vi.advanceTimersByTimeAsync(5000);
  expect(write).toHaveBeenLastCalledWith("n1", text("call the client"));
  expect(readDraft("u", "n1")).toBeNull();
});

it("saves what was typed while an earlier save was still running", async () => {
  let finish!: (v: string) => void;
  const write = vi.fn().mockImplementationOnce(() => new Promise<string>((r) => { finish = r; })).mockResolvedValue("v2");
  const saver = new NoteSaver("u", "n2", write, blank, null);
  saver.change(text("a"));
  const done = saver.flush();
  saver.change(text("ab"));
  finish("v1");
  await done;
  expect(write).toHaveBeenLastCalledWith("n2", text("ab"));
});

it("recovers text from a closed tab, and never overwrites a newer version", async () => {
  localStorage.setItem("ho-note:u:gone", JSON.stringify({ ...text("never saved"), base: null }));
  localStorage.setItem("ho-note:u:old", JSON.stringify({ ...text("my edit"), base: "v1" }));
  const write = vi.fn().mockResolvedValue("v9");
  const read = async (id: string) => (id === "old" ? ({ ...text("edited elsewhere"), id, updated_at: "v2" } as unknown as Note) : null);
  await recoverDrafts("u", read, write);
  expect(write).toHaveBeenCalledWith("gone", text("never saved"));
  const copy = write.mock.calls.find(([, d]) => d.content === "my edit")!;
  expect(copy[0]).not.toBe("old");
  expect(localStorage.length).toBe(0);
});
