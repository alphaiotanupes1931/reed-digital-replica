/** A note's checklist is kept as plain lines at the end of its text, so saving, searching and copying need nothing extra. */
export interface CheckItem { done: boolean; text: string }
const ITEM = /^([☐☑]) (.*)$/;

export function splitNote(content: string): { text: string; items: CheckItem[] } {
  const lines = content.split("\n");
  let n = lines.length;
  while (n > 0 && ITEM.test(lines[n - 1])) n--;
  return {
    text: lines.slice(0, n).join("\n"),
    items: lines.slice(n).map((l) => { const [, mark, text] = ITEM.exec(l)!; return { done: mark === "☑", text }; }),
  };
}

export function joinNote(text: string, items: CheckItem[]): string {
  const list = items.map((i) => `${i.done ? "☑" : "☐"} ${i.text.replace(/\n/g, " ")}`).join("\n");
  return !list ? text : text ? `${text}\n${list}` : list;
}
