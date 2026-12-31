import { supabase } from "@/integrations/supabase/client";

const BUCKET = "home-office-files";
export const FILE_TYPES = "image/*,application/pdf";
export const SHARE_TYPES = "image/*,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx";

/** Saves a file in the signed-in person's own private folder and gives back where it is. */
export async function saveFile(userId: string, folder: string, file: File) {
  if (file.size > 20 * 1024 * 1024) throw new Error("That file is too big. Pick one smaller than 20 MB.");
  const path = `${userId}/${folder}/${crypto.randomUUID()}-${file.name.replace(/\.{2,}/g, ".").replace(/[^a-zA-Z0-9._-]/g, "_").slice(-80)}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type || undefined });
  if (error) throw error;
  return path;
}

export async function removeFiles(paths: (string | null | undefined)[]) {
  const list = paths.filter((p): p is string => !!p);
  for (let i = 0; i < list.length; i += 100) {
    const { error } = await supabase.storage.from(BUCKET).remove(list.slice(i, i + 100));
    if (error) throw error;
  }
}

/** Opens in a new tab. The tab is made first, because browsers block one that opens after a wait. */
export async function openInTab(link: () => Promise<string>) {
  const tab = window.open("", "_blank");
  try {
    const url = await link();
    if (tab) tab.location.href = url; else window.location.href = url;
  } catch (e) {
    tab?.close();
    throw e;
  }
}

export const openFile = (path: string) => openInTab(async () => {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 300);
  if (error) throw error;
  return data.signedUrl;
});

/** Saves to the computer, or opens the share sheet on a phone, where "Save to Files" is. */
export async function deliverFile(blob: Blob, filename: string) {
  const file = new File([blob], filename, { type: blob.type });
  if (matchMedia("(pointer: coarse)").matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: filename }); return; } catch (e) { if ((e as DOMException).name === "AbortError") return; }
  }
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
}

export type Cell = string | number | null | undefined;
export interface Sheet { name: string; head: string[]; rows: Cell[][] }

/** A spreadsheet that opens in Excel, Numbers or Google Sheets, with one page for each list. */
export async function makeSpreadsheet(sheets: Sheet[]): Promise<Blob> {
  const { default: write } = await import("write-excel-file/browser");
  return write(sheets.map((s) => ({
    sheet: s.name.replace(/[\\/?*[\]:]/g, " ").slice(0, 31),
    columns: s.head.map((h, n) => ({ width: Math.min(60, Math.max(h.length, ...s.rows.map((r) => String(r[n] ?? "").length)) + 3) })),
    data: [s.head.map((value) => ({ value, fontWeight: "bold" as const })), ...s.rows.map((r) => r.map((value) => (value == null || value === "" ? null : typeof value === "number" ? { value, type: Number } : { value: value.slice(0, 32_000), type: String })))],
  })) as never).toBlob();
}
