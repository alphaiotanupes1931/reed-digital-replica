import { useEffect } from "react";
import { createPortal } from "react-dom";
import { DocumentOptions, documentTitle, DocumentType, SHEET_CSS, sheetHtml } from "@/lib/printReceipt";

/** Printing the page itself (Ctrl+P, a phone's Share menu) gives the invoice alone, without the website around it. */
const PRINT_ONLY = `
.inv-print { display:none; }
@media print { body { background:#fff !important; } body > *:not(.inv-print) { display:none !important; } body > .inv-print { display:block; } }`;

/** On-screen version of the printed invoice. `sheetHtml` escapes every value it is given. */
export default function InvoiceSheet({ type = "invoice", ...doc }: DocumentOptions & { type?: DocumentType }) {
  const html = { __html: sheetHtml(doc, type) };
  const title = documentTitle(doc.invoice, type);
  useEffect(() => {
    // Browsers print the tab's title at the top of the paper.
    let was = "";
    const before = () => { was = document.title; document.title = title; };
    const after = () => { document.title = was; };
    window.addEventListener("beforeprint", before);
    window.addEventListener("afterprint", after);
    return () => { window.removeEventListener("beforeprint", before); window.removeEventListener("afterprint", after); };
  }, [title]);
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <style>{SHEET_CSS + PRINT_ONLY}</style>
      <div dangerouslySetInnerHTML={html} />
      {createPortal(<div className="inv-print" aria-hidden dangerouslySetInnerHTML={html} />, document.body)}
    </div>
  );
}
