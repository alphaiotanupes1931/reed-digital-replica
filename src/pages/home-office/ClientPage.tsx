import { FormEvent, ReactNode, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useMutation, useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { PublicMain, PublicState } from "@/components/home-office/PublicPage";
import { areaCls, EstimatePill, Field, inputCls, Panel, StatusPill } from "@/components/home-office/ui";
import MessageThread, { ThreadMessage } from "@/components/home-office/MessageThread";
import { Button } from "@/components/ui/button";
import { estimateState } from "@/lib/estimates";
import { billedAmount, depositDue, formatDate, formatMoney, friendlyError, invoiceBalance, InvoiceLike, invoiceStatus } from "@/lib/home-office";
import { openInTab } from "@/lib/files";
import { LINK_KEY, usePublicPage } from "@/hooks/use-public-page";
import { cn } from "@/lib/utils";

interface Data {
  business: { name: string; email: string | null; phone: string | null; logo_url: string | null };
  client: { name: string; person: string | null };
  project: string | null;
  phases: { name: string; status: "pending" | "in_progress" | "complete" }[];
  contract: { text: string; signed_name: string | null; signed_at: string | null } | null;
  invoices: (InvoiceLike & { invoice_number: string; due_date: string; paid_at: string | null; share_token: string })[];
  estimates: { estimate_number: string; service: string; price: number; status: string; valid_until: string; share_token: string }[];
  messages: ThreadMessage[];
  questions: { id: string; question: string; answer: string | null }[];
  files: { id: string; name: string; created_at: string }[];
}
const STEP = { pending: "Not started", in_progress: "Working on it now", complete: "Done" };

/** Everything one client needs from the business, on one page. Their private link is the key, so there is no password. */
export default function ClientPage() {
  const { token = "" } = useParams();
  const { data, isError, error, refetch } = useQuery({
    queryKey: ["client-page", token],
    enabled: LINK_KEY.test(token),
    refetchOnWindowFocus: true,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("get_client_page", { p_token: token });
      if (error) throw error;
      return data as unknown as Data | null;
    },
  });
  usePublicPage(data ? `${data.business.name} | ${data.client.name}` : "Your page");
  const write = useMutation({
    mutationFn: async (run: () => PromiseLike<{ error: unknown }>) => { const { error } = await run(); if (error) throw error; },
    onError: (e) => toast.error(friendlyError(e)),
    onSettled: () => refetch(),
  });
  if (!data) return <PublicState what="page" missing={!LINK_KEY.test(token) || data === null} error={isError && error} retry={() => refetch()} />;

  const { business, client, contract } = data;
  const phases = Array.isArray(data.phases) ? data.phases : [];
  const toPay = data.invoices.filter((i) => invoiceBalance(i) > 0);
  const toAnswer = data.estimates.filter((e) => estimateState(e) === "sent");
  const open = data.questions.filter((q) => !q.answer);
  const unsigned = contract && !contract.signed_at;
  const waiting: { key: string; text: ReactNode; to?: string; anchor?: string; label: string }[] = [
    ...toPay.map((i) => ({ key: i.share_token, text: <>Pay {formatMoney(depositDue(i) || invoiceBalance(i))} for {i.service}. {invoiceStatus(i) === "overdue" ? <span className="font-medium text-destructive">Late, was due {formatDate(i.due_date)}</span> : `Due ${formatDate(i.due_date)}`}</>, to: `/i/${i.share_token}`, label: "See and pay" })),
    ...toAnswer.map((e) => ({ key: e.share_token, text: `Say yes or no to the price for ${e.service}, ${formatMoney(e.price)}`, to: `/e/${e.share_token}`, label: "See the price" })),
    ...(unsigned ? [{ key: "contract", text: "Read and sign your contract", anchor: "#contract", label: "Read it" }] : []),
    ...(open.length ? [{ key: "questions", text: open.length === 1 ? "Answer 1 question" : `Answer ${open.length} questions`, anchor: "#questions", label: "Answer" }] : []),
  ];

  return (
    <PublicMain>
      <header className="mb-8">
        {business.logo_url ? <img src={business.logo_url} alt={business.name} className="max-h-16 max-w-52 object-contain" /> : <p className="text-xl font-medium">{business.name}</p>}
        <h1 className="mt-6 text-3xl font-medium tracking-tight md:text-4xl">Hello, {client.person || client.name}</h1>
        <p className="mt-2 text-lg text-foreground/70">Your page with {business.name}.{business.phone && <> Need to talk? Call <a className="underline underline-offset-4" href={`tel:${business.phone.replace(/[^\d+]/g, "")}`}>{business.phone}</a>.</>}</p>
      </header>
      <div className="grid gap-6">
        <Panel flush className={waiting.length ? "border-2 border-foreground" : ""} title="Waiting for you">
          {waiting.length === 0 ? <p className="px-5 py-6 text-lg md:px-7">Nothing right now. You are all caught up.</p> : (
            <ul className="divide-y divide-border">
              {waiting.map((w) => (
                <li key={w.key} className="flex flex-wrap items-center justify-between gap-3 px-5 py-5 md:px-7">
                  <span className="min-w-0 flex-1 basis-60 text-lg">{w.text}</span>
                  <Button variant="ink" asChild>{w.to ? <Link to={w.to}>{w.label}</Link> : <a href={w.anchor}>{w.label}</a>}</Button>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {phases.length > 0 && (
          <Panel title={data.project ? `Your project: ${data.project}` : "Your project"}>
            <ol className="space-y-3">
              {phases.map((p, n) => (
                <li key={n} className={cn("flex items-center justify-between gap-4 rounded-md border px-4 py-3 text-lg", p.status === "in_progress" ? "border-2 border-foreground" : "border-border")}>
                  <span className="min-w-0 break-words font-medium">{n + 1}. {p.name}</span>
                  <span className={cn("shrink-0 text-base", p.status === "complete" ? "font-medium text-success" : "text-foreground/70")}>{STEP[p.status] ?? ""}</span>
                </li>
              ))}
            </ol>
          </Panel>
        )}

        <Panel title="Messages" description={`Write to ${business.name} here. They see it in their office.`}>
          <MessageThread messages={data.messages} me="client" them={business.name} busy={write.isPending} onSend={async (body) => { await write.mutateAsync(() => supabase.rpc("client_page_message", { p_token: token, p_body: body })); }} />
        </Panel>

        {data.questions.length > 0 && (
          <div id="questions" className="scroll-mt-6"><Panel title="Questions for you">
            <div className="grid gap-6">{data.questions.map((q) => <Answer key={q.id + (q.answer ?? "")} q={q} busy={write.isPending} onSave={async (a) => { await write.mutateAsync(() => supabase.rpc("client_page_answer", { p_token: token, p_question: q.id, p_answer: a })); toast.success("Answer sent. Thank you."); }} />)}</div>
          </Panel></div>
        )}

        {contract && (
          <div id="contract" className="scroll-mt-6"><Panel title="Contract">
            <div tabIndex={0} role="region" aria-label="Contract words" className="max-h-[28rem] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-border p-4 text-base leading-relaxed">{contract.text}</div>
            {contract.signed_at ? <p className="mt-4 text-lg font-medium text-success">Signed by {contract.signed_name} on {formatDate(contract.signed_at)}</p>
              : <Sign busy={write.isPending} onSign={async (name) => { await write.mutateAsync(() => supabase.rpc("client_page_sign", { p_token: token, p_name: name })); toast.success("Signed. Thank you."); }} />}
          </Panel></div>
        )}

        {data.files.length > 0 && (
          <Panel flush title="Files for you">
            <ul className="divide-y divide-border">
              {data.files.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-7">
                  <span className="min-w-0 flex-1 basis-48"><span className="block break-words text-lg font-medium">{f.name}</span><span className="text-base text-foreground/70">{formatDate(f.created_at)}</span></span>
                  <Button variant="soft" aria-label={`Open ${f.name}`} onClick={() => openInTab(async () => {
                    const { data: res, error } = await supabase.functions.invoke("client-file", { body: { token, file_id: f.id } });
                    if (error || !res?.url) throw new Error("That file didn't open. Please try again.");
                    return res.url as string;
                  }).catch((e) => toast.error(friendlyError(e)))}>Open</Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}

        {data.invoices.length + data.estimates.length > 0 && (
          <Panel flush title="Invoices and prices">
            <ul className="divide-y divide-border">
              {data.estimates.map((e) => <Paper key={e.share_token} to={`/e/${e.share_token}`} title={e.service} detail={`${e.estimate_number}, price`} pill={<EstimatePill state={estimateState(e)} />} amount={formatMoney(e.price)} />)}
              {data.invoices.map((i) => <Paper key={i.share_token} to={`/i/${i.share_token}`} title={i.service} detail={`${i.invoice_number}, ${i.status === "paid" ? `paid ${formatDate(i.paid_at)}` : `due ${formatDate(i.due_date)}`}`} pill={<StatusPill status={invoiceStatus(i)} />} amount={formatMoney(billedAmount(i))} />)}
            </ul>
          </Panel>
        )}
      </div>
      <p className="mt-10 text-base text-foreground/70">This page is private. Please don't share its link.</p>
    </PublicMain>
  );
}

const Paper = ({ to, title, detail, pill, amount }: { to: string; title: string; detail: string; pill: ReactNode; amount: string }) => (
  <li><Link to={to} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 hover:bg-secondary focus-visible:outline-offset-[-2px] md:px-7">
    <span className="min-w-0 flex-1 basis-48"><span className="block break-words text-lg font-medium">{title}</span><span className="text-base text-foreground/70">{detail}</span></span>
    {pill}<span className="text-lg font-medium tabular-nums">{amount}</span>
  </Link></li>
);

function Answer({ q, busy, onSave }: { q: Data["questions"][number]; busy: boolean; onSave: (a: string) => Promise<void> }) {
  const [text, setText] = useState(q.answer ?? "");
  const [error, setError] = useState("");
  const changed = text.trim() !== (q.answer ?? "");
  return (
    <form noValidate onSubmit={(e: FormEvent) => { e.preventDefault(); if (!text.trim()) return setError("Please type your answer."); setError(""); onSave(text).catch(() => undefined); }}>
      <Field label={q.question} error={error}>{(p) => <textarea {...p} rows={2} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} className={areaCls} />}</Field>
      {(changed || !q.answer) ? <Button type="submit" variant="ink" className="mt-3" disabled={busy}>Send my answer</Button> : <p className="mt-2 text-base text-success">Answered. You can still change it.</p>}
    </form>
  );
}

function Sign({ busy, onSign }: { busy: boolean; onSign: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [sure, setSure] = useState(false);
  const [error, setError] = useState("");
  return (
    <form noValidate className="mt-5 grid gap-4" onSubmit={(e) => {
      e.preventDefault();
      if (name.trim().length < 2) return setError("Please type your full name.");
      setError("");
      if (!sure) return setSure(true);
      onSign(name).catch(() => setSure(false));
    }}>
      <Field label="Type your full name to sign" error={error}>{(p) => <input {...p} value={name} maxLength={120} autoComplete="name" onChange={(e) => { setName(e.target.value); setSure(false); }} className={inputCls} />}</Field>
      {sure && <p className="text-lg">You are agreeing to this contract. Your typed name counts as your signature.</p>}
      <div className="flex flex-wrap gap-3"><Button type="submit" variant="ink" disabled={busy}>{busy ? "Signing…" : sure ? "Yes, I agree and sign" : "Sign the contract"}</Button>{sure && <Button type="button" variant="soft" onClick={() => setSure(false)}>Go back</Button>}</div>
    </form>
  );
}
