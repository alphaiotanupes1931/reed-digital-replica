import { describe, expect, it } from "vitest";
import { joinNote, splitNote } from "@/lib/checklist";

describe("a checklist inside a note", () => {
  it.each(["", "Hello", "Hello\n", "\n", "Shop\n\nlist"])("never changes the words above it (%j)", (text) => {
    const items = [{ done: true, text: "Milk" }, { done: false, text: "Call  Bob" }];
    if (text) expect(splitNote(joinNote(text, items))).toEqual({ text, items });
    expect(splitNote(joinNote(text, []))).toEqual({ text, items: [] });
  });
});
