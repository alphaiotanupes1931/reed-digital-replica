import { useState } from "react";
import { toast } from "sonner";
import { copyText, inputCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

/** Copies a link a client can open. If the browser won't copy, the link shows so it can be copied by hand. */
export function CopyLink({ link, label = "Copy the link to text it", before }: { link: string; label?: string; before?: () => Promise<unknown> }) {
  const [show, setShow] = useState(false);
  return (
    <>
      <Button type="button" variant="soft" onClick={async () => {
        const ok = await copyText(link);
        try { await before?.(); } catch { return; }
        if (ok) toast.success("Link copied. Paste it in a text or email."); else setShow(true);
      }}>{label}</Button>
      {show && <label className="block text-base">Press and hold this link to copy it:<input readOnly value={link} onFocus={(e) => e.target.select()} className={`${inputCls} mt-2`} /></label>}
    </>
  );
}
