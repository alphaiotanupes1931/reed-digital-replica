import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { callFunction, Client, must, useAccount, useSave, useSendEmail } from "@/hooks/use-home-office";
import { formatDate, friendlyError } from "@/lib/home-office";
import { openFile, removeFiles, saveFile, SHARE_TYPES } from "@/lib/files";
import { EmptyState, ErrorState, inputCls, ListSkeleton, More, Panel, useConfirm } from "@/components/home-office/ui";
import { CopyLink } from "@/components/home-office/SendButtons";
import MessageThread from "@/components/home-office/MessageThread";
import { Button } from "@/components/ui/button";

/** The link to the page this client can open. */
export function TheirPage({ client }: { client: Client }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const email = useSendEmail();
  const renew = useSave(() => must(supabase.from("clients").update({ portal_token: crypto.randomUUID() }).eq("id", client.id).eq("owner_user_id", userId).select("id").single()), { success: "New link made. Send it to your client." });
  const link = `${window.location.origin}/c/${client.portal_token}`;
  return (
    <Panel className="mb-6" title="Their own page" description="One private page where this client sees their project, files and invoices, and writes to you. No password needed.">
      <div className="flex flex-wrap gap-3">
        <Button variant="ink" disabled={email.isPending} onClick={() => email.mutate({ kind: "page", id: client.id })}>{email.isPending ? "Sending…" : "Email them the link"}</Button>
        <CopyLink link={link} />
        <Button variant="soft" asChild><a href={link} target="_blank" rel="noreferrer">See their page</a></Button>
      </div>
      <More className="mt-2" label="Did the wrong person get the link?">
        <Button variant="soft" disabled={renew.isPending} onClick={async () => { if (await confirm({ title: "Make a new link?", body: "The old link stops working right away. You will need to send your client the new one.", confirm: "Yes, make a new one" })) renew.mutate(); }}>Make a new link</Button>
      </More>
    </Panel>
  );
}

export function Messages({ client }: { client: Client }) {
  const { userId } = useAccount();
  const qc = useQueryClient();
  // The message is already on their page, so a failed email must not look like a lost message.
  const tell = () => callFunction("invoice-admin", { action: "send_email", kind: "message", id: client.id })
    .then(() => toast.success("Message sent")).catch((e) => toast.warning(`Your message is on their page, but the email about it didn't go out. ${friendlyError(e)}`));
  const query = useQuery({
    queryKey: ["ho", userId, "messages", client.id], refetchInterval: 30_000,
    queryFn: async () => (await must(supabase.from("client_messages").select("id, author, body, created_at, read_at").eq("client_id", client.id).eq("owner_user_id", userId).order("created_at", { ascending: false }).order("id").limit(200)))!.reverse(),
  });
  const unread = query.data?.some((m) => m.author === "client" && !m.read_at);
  useEffect(() => {
    if (!unread) return;
    must(supabase.from("client_messages").update({ read_at: new Date().toISOString() }).eq("client_id", client.id).eq("owner_user_id", userId).eq("author", "client").is("read_at", null))
      .then(() => qc.invalidateQueries({ queryKey: ["ho", userId] })).catch((e) => console.warn("Not marked as read:", e.message));
  }, [unread, client.id, userId, qc]);
  const send = useSave((body: string) => must(supabase.from("client_messages").insert({ owner_user_id: userId, client_id: client.id, author: "owner", body })));
  return (
    <div className="grid gap-6">
      <Panel title="Messages" description={`Your client gets an email that says you wrote, with a link to read it.`}>
        {query.isError ? <ErrorState error={query.error} retry={() => query.refetch()} /> : query.isPending ? <ListSkeleton rows={2} /> : (
          <MessageThread messages={query.data} me="owner" them={client.company_name} busy={send.isPending} onSend={async (body) => { await send.mutateAsync(body); void tell(); }} />
        )}
      </Panel>
      <Questions client={client} />
    </div>
  );
}

const STARTERS = ["What is the best phone number to reach you?", "What do you want us to do for you?", "When do you need it done?", "How much do you want to spend?"];
function Questions({ client }: { client: Client }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const [text, setText] = useState("");
  const query = useQuery({ queryKey: ["ho", userId, "questions", client.id], queryFn: async () => (await must(supabase.from("client_questions").select("*").eq("client_id", client.id).eq("owner_user_id", userId).order("created_at").order("id"))) ?? [] });
  const add = useSave((questions: string[]) => must(supabase.from("client_questions").insert(questions.map((question, n) => ({ owner_user_id: userId, client_id: client.id, question, created_at: new Date(Date.now() + n).toISOString() })))), { success: "Added to their page", onSuccess: () => setText("") });
  const remove = useSave((id: string) => must(supabase.from("client_questions").delete().eq("id", id).eq("owner_user_id", userId).select("id").single()), { success: "Question deleted" });
  return (
    <Panel title="Questions for them" description="They answer on their page, and the answers show here.">
      {query.isError ? <ErrorState error={query.error} retry={() => query.refetch()} /> : query.isPending ? <ListSkeleton rows={2} /> : (
        <>
          {query.data.length > 0 && (
            <ul className="mb-6 divide-y divide-border">
              {query.data.map((q) => (
                <li key={q.id} className="flex items-start justify-between gap-4 py-4 first:pt-0">
                  <div className="min-w-0"><p className="break-words text-lg font-medium">{q.question}</p><p className="mt-1 whitespace-pre-wrap break-words text-lg text-foreground/70">{q.answer ?? "No answer yet"}</p></div>
                  <Button variant="quiet" aria-label={`Delete question: ${q.question}`} onClick={async () => { if (await confirm({ title: "Delete this question?", body: q.answer ? "Their answer is deleted too." : "It comes off their page.", confirm: "Yes, delete it" })) remove.mutate(q.id); }}>Delete</Button>
                </li>
              ))}
            </ul>
          )}
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) add.mutate([text.trim()]); }}>
            <input aria-label="New question" placeholder="Type a question" value={text} maxLength={500} onChange={(e) => setText(e.target.value)} className={`${inputCls} flex-1 basis-60`} />
            <Button type="submit" variant="soft" disabled={add.isPending || !text.trim()}>Add question</Button>
          </form>
          {query.data.length === 0 && <Button variant="soft" className="mt-3 h-auto min-h-12 whitespace-normal py-2" disabled={add.isPending} onClick={() => add.mutate(STARTERS)}>Use our 4 common questions</Button>}
        </>
      )}
    </Panel>
  );
}

export function Files({ client }: { client: Client }) {
  const { userId } = useAccount();
  const confirm = useConfirm();
  const input = useRef<HTMLInputElement>(null);
  const query = useQuery({ queryKey: ["ho", userId, "files", client.id], queryFn: async () => (await must(supabase.from("client_files").select("*").eq("client_id", client.id).eq("owner_user_id", userId).order("created_at", { ascending: false }).order("id"))) ?? [] });
  const add = useSave(async (files: File[]) => {
    for (const f of files) {
      const path = await saveFile(userId, `clients/${client.id}`, f);
      try { await must(supabase.from("client_files").insert({ owner_user_id: userId, client_id: client.id, name: f.name.slice(0, 255), path, size_bytes: f.size })); } catch (e) { await removeFiles([path]).catch(() => undefined); throw e; }
    }
  }, { success: "Your client can see it now" });
  const remove = useSave(async (f: { id: string; path: string }) => {
    await must(supabase.from("client_files").delete().eq("id", f.id).eq("owner_user_id", userId).select("id").single());
    await removeFiles([f.path]);
  }, { success: "File deleted" });
  const pick = <Button variant="ink" disabled={add.isPending} onClick={() => input.current?.click()}>{add.isPending ? "Adding…" : "Add a file"}</Button>;
  return (
    <Panel flush title="Files" description="Photos and papers you add here show on this client's page." action={!!query.data?.length && pick}>
      <input ref={input} type="file" multiple accept={SHARE_TYPES} aria-label="Choose files" className="sr-only" tabIndex={-1} onChange={(e) => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) add.mutate(files); }} />
      {query.isError ? <ErrorState error={query.error} retry={() => query.refetch()} /> : query.isPending ? <ListSkeleton rows={2} /> : query.data.length === 0 ? <EmptyState title="No files yet" body="Add a photo, a PDF or any paper you want this client to have." action={pick} /> : (
        <ul className="divide-y divide-border">
          {query.data.map((f) => (
            <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-7">
              <span className="min-w-0 flex-1 basis-48"><span className="block break-words text-lg font-medium">{f.name}</span><span className="text-base text-foreground/70">Added {formatDate(f.created_at)}</span></span>
              <span className="flex gap-1"><Button variant="soft" aria-label={`Open ${f.name}`} onClick={() => openFile(f.path).catch((e) => toast.error(friendlyError(e)))}>Open</Button>
              <Button variant="danger" aria-label={`Delete ${f.name}`} disabled={remove.isPending} onClick={async () => { if (await confirm({ title: `Delete ${f.name}?`, body: "Your client won't be able to open it any more.", confirm: "Yes, delete it" })) remove.mutate(f); }}>Delete</Button></span>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
