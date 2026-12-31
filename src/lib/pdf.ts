import { DocumentOptions, documentParts, documentTitle, DocumentType, printDocument } from "@/lib/printReceipt";
import { deliverFile } from "@/lib/files";

// The PDF's built-in letters cover English and western European names. Anything else goes through the print window, which can draw it.
const plain = (v: string) => v.replace(/[−–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/\u00a0|\u202f/g, " ");
const drawable = (v: string) => /^[\n\r\t\x20-\x7e\u00a1-\u00ff]*$/.test(plain(v));

const IN = 72, MARGIN = 0.75 * IN, WIDTH = 8.5 * IN - 2 * MARGIN, BOTTOM = 11 * IN - MARGIN;
const INK: [number, number, number] = [23, 21, 18], SOFT: [number, number, number] = [110, 104, 97], LINE: [number, number, number] = [214, 209, 201];

async function start() {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { doc: new jsPDF({ unit: "pt", format: "letter" }), autoTable };
}
type Doc = Awaited<ReturnType<typeof start>>["doc"];

function writer(doc: Doc) {
  const text = (v: string, x: number, y: number, o: { size?: number; bold?: boolean; soft?: boolean; right?: boolean; width?: number } = {}) => {
    doc.setFont("helvetica", o.bold ? "bold" : "normal").setFontSize(o.size ?? 10).setTextColor(...(o.soft ? SOFT : INK));
    const lines: string[] = doc.splitTextToSize(plain(v), o.width ?? WIDTH);
    doc.text(lines, x, y, { align: o.right ? "right" : "left", lineHeightFactor: 1.4 });
    return y + lines.length * (o.size ?? 10) * 1.4;
  };
  /** Starts a new page when what comes next won't fit. */
  const room = (y: number, need: number) => { if (y + need <= BOTTOM) return y; doc.addPage(); return MARGIN + 10; };
  return { text, room };
}

async function logoOf(src?: string | null) {
  if (!src) return null;
  try {
    const img = new Image();
    if (!src.startsWith("data:")) img.crossOrigin = "anonymous";
    img.src = src;
    await img.decode();
    const c = document.createElement("canvas");
    [c.width, c.height] = [img.naturalWidth, img.naturalHeight];
    c.getContext("2d")!.drawImage(img, 0, 0);
    const scale = Math.min(137 / c.width, 43 / c.height, 1);
    return { data: c.toDataURL("image/png"), w: c.width * scale, h: c.height * scale };
  } catch { return null; }
}

const table = { theme: "plain" as const, margin: MARGIN, styles: { font: "helvetica", fontSize: 10, textColor: INK, cellPadding: { top: 7, bottom: 7, left: 0, right: 8 }, lineColor: LINE }, headStyles: { textColor: SOFT, fontStyle: "normal" as const, fontSize: 9 }, bodyStyles: { lineWidth: { bottom: 0.5 } }, rowPageBreak: "avoid" as const };
const endOf = (doc: Doc) => (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY;

/** Downloads an invoice, receipt or estimate. Gives back false only when the browser blocked the print window it needed instead. */
export async function downloadDocument(opts: DocumentOptions, type: DocumentType): Promise<boolean> {
  const d = documentParts(opts, type);
  if (!drawable(JSON.stringify([d.from, d.to, d.rows, d.message]))) return printDocument(opts, type);
  const [{ doc, autoTable }, logo] = await Promise.all([start(), logoOf(d.business.logo_url)]);
  const { text, room } = writer(doc);
  const right = MARGIN + WIDTH;
  text(d.title, MARGIN, MARGIN + 16, { size: 20, bold: true });
  text(d.number, MARGIN, MARGIN + 34, { soft: true });
  if (logo) doc.addImage(logo.data, "PNG", right - logo.w, MARGIN, logo.w, logo.h);
  else text(d.business.name, right, MARGIN + 14, { size: 13, bold: true, right: true, width: WIDTH / 2 });
  let y = MARGIN + 74;
  const cols = [["From", d.from], [type === "estimate" ? "For" : "Bill to", d.to], ["Details", d.details]] as [string, string[]][];
  y = Math.max(...cols.map(([title, rows], n) => {
    const x = MARGIN + n * (WIDTH / 3);
    return rows.reduce((at, l) => text(l, x, at, { width: WIDTH / 3 - 14 }), text(title, x, y, { bold: true }) + 1);
  })) + 16;
  text(d.headline.amount + d.headline.rest, MARGIN, y, { size: 14, bold: true });
  autoTable(doc, {
    ...table, startY: y + 12, head: [["Description", "Qty", "Unit price", "Amount"]], body: d.rows.map((r) => [r.description, r.quantity, r.price, r.amount].map(plain)),
    columnStyles: { 1: { halign: "right", cellWidth: 48 }, 2: { halign: "right", cellWidth: 82 }, 3: { halign: "right", cellWidth: 86, cellPadding: { top: 7, bottom: 7, left: 0, right: 0 } } },
    didParseCell: (c) => { if (c.section === "head" && c.column.index > 0) c.cell.styles.halign = "right"; if (c.section === "head" && c.column.index === 3) c.cell.styles.cellPadding = { top: 7, bottom: 7, left: 0, right: 0 }; },
  });
  const totals = [...d.totals, d.final, ...(d.deposit ? [d.deposit] : [])];
  y = room(endOf(doc) + 22, totals.length * 18 + 20);
  for (const t of totals) {
    const final = t === d.final;
    if (final) { doc.setDrawColor(...INK).setLineWidth(0.75).line(right - 210, y - 11, right, y - 11); y += 4; }
    text(t[0], right - 210, y, { bold: final, size: final ? 12 : 10 });
    text(t[1], right, y, { bold: final, size: final ? 12 : 10, right: true });
    y += final ? 22 : 17;
  }
  if (d.message) {
    y += 12;
    const lines: string[] = doc.splitTextToSize(plain(d.message), WIDTH);
    for (const l of lines) { y = room(y, 14); text(l, MARGIN, y); y += 14; }
  }
  if (d.history) {
    y = room(y + 20, 70);
    text("Payment history", MARGIN, y, { size: 12, bold: true });
    autoTable(doc, { ...table, startY: y + 8, head: [["Payment method", "Date", "Amount paid"]], body: [[d.history.method, d.history.date, d.history.amount].map(plain)], columnStyles: { 2: { halign: "right" } }, didParseCell: (c) => { if (c.column.index === 2) c.cell.styles.halign = "right"; } });
    y = endOf(doc) + 6;
  }
  y = room(y + 22, 14);
  text(d.footer, MARGIN, y, { size: 9, soft: true });
  await deliverFile(doc.output("blob"), `${documentTitle(opts.invoice, type)}.pdf`);
  return true;
}

export interface Report { title: string; subtitle: string; facts: [string, string][]; tables: { title: string; head: string[]; rows: string[][]; empty: string }[]; note?: string }
/** A plain list on paper: a year of taxes or a bill tracker. The last column holds the amounts. */
export async function reportPdf(r: Report): Promise<Blob> {
  const { doc, autoTable } = await start();
  const { text, room } = writer(doc);
  let y = text(r.title, MARGIN, MARGIN + 16, { size: 20, bold: true });
  y = text(r.subtitle, MARGIN, y, { soft: true }) + 14;
  for (const [label, value] of r.facts) {
    y = room(y, 18);
    text(label, MARGIN, y, { size: 11 });
    text(value, MARGIN + WIDTH, y, { size: 11, bold: true, right: true });
    y += 18;
  }
  for (const t of r.tables) {
    y = room(y + 22, 70);
    text(t.title, MARGIN, y, { size: 13, bold: true });
    if (!t.rows.length) { y = text(t.empty, MARGIN, y + 18, { soft: true }); continue; }
    const last = t.head.length - 1;
    autoTable(doc, { ...table, startY: y + 6, head: [t.head], body: t.rows.map((x) => x.map((v) => plain(v))), styles: { ...table.styles, fontSize: 9, overflow: "linebreak" }, didParseCell: (c) => { if (c.column.index === last) Object.assign(c.cell.styles, { halign: "right", cellPadding: { top: 7, bottom: 7, left: 0, right: 0 } }); } });
    y = endOf(doc);
  }
  if (r.note) text(r.note, MARGIN, room(y + 26, 40), { size: 9, soft: true });
  return doc.output("blob");
}
