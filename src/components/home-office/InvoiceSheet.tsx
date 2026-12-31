import { DocumentOptions, SHEET_CSS, sheetHtml } from "@/lib/printReceipt";

/** On-screen version of the printed invoice. `sheetHtml` escapes every value it is given. */
export default function InvoiceSheet(props: DocumentOptions & { type?: "invoice" | "receipt" }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border">
      <style>{SHEET_CSS}</style>
      <div dangerouslySetInnerHTML={{ __html: sheetHtml(props, props.type ?? "invoice") }} />
    </div>
  );
}
