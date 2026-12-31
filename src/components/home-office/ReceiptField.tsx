import { useRef } from "react";
import { toast } from "sonner";
import { friendlyError } from "@/lib/home-office";
import { FILE_TYPES, openFile, removeFiles, saveFile } from "@/lib/files";
import { Button } from "@/components/ui/button";

export interface Receipt { receipt_path: string | null; receipt_name: string | null }
/** undefined keeps what is there, null takes it off, a file replaces it. */
export type Picked = File | null | undefined;

/** Saves the entry together with its photo. A photo is only thrown away once nothing points at it. */
export async function saveWithReceipt<T>(userId: string, old: Receipt | null | undefined, picked: Picked, write: (r: Partial<Receipt>) => Promise<T>): Promise<T> {
  if (picked === undefined) return write({});
  const path = picked ? await saveFile(userId, "receipts", picked) : null;
  let result: T;
  try { result = await write({ receipt_path: path, receipt_name: picked?.name.slice(0, 255) ?? null }); } catch (e) { if (path) await removeFiles([path]).catch(() => undefined); throw e; }
  await removeFiles([old?.receipt_path]).catch((e) => console.warn("Old photo not removed:", e.message));
  return result;
}

export const SeePhoto = ({ path, name }: { path: string; name: string }) => (
  <Button type="button" variant="quiet" className="px-2" aria-label={`See the photo for ${name}`} onClick={() => openFile(path).catch((e) => toast.error(friendlyError(e)))}>See photo</Button>
);

export default function ReceiptField({ saved, picked, onPick, label = "Photo of the bill or receipt" }: { saved?: Receipt | null; picked: Picked; onPick: (p: Picked) => void; label?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const name = picked === undefined ? (saved?.receipt_path ? saved.receipt_name ?? "Photo" : null) : picked?.name ?? null;
  return (
    <div>
      <p className="mb-2 text-base font-medium">{label} <span className="font-normal text-foreground/70">(optional)</span></p>
      <input ref={input} type="file" accept={FILE_TYPES} aria-label={label} className="sr-only" tabIndex={-1} onChange={(e) => {
        const f = e.target.files?.[0];
        e.target.value = "";
        if (!f) return;
        if (f.size > 20 * 1024 * 1024) return void toast.error("That file is too big. Pick one smaller than 20 MB.");
        onPick(f);
      }} />
      <div className="flex flex-wrap items-center gap-2">
        {name && <span className="min-w-0 max-w-full truncate text-base">{name}</span>}
        <Button type="button" variant="soft" onClick={() => input.current?.click()}>{name ? "Change photo" : "Add a photo"}</Button>
        {name && <Button type="button" variant="quiet" onClick={() => onPick(saved?.receipt_path ? null : undefined)}>Take it off</Button>}
      </div>
    </div>
  );
}
