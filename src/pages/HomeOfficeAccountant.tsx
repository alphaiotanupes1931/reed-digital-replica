import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useSave } from "@/hooks/use-home-office";
import { formatDate } from "@/lib/home-office";
import { copyText, EmptyState, ErrorState, ListSkeleton, PageHeader, Panel, useConfirm } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";

export default function HomeOfficeAccountant() {
  const { userId, profile, displayName } = useAccount();
  const confirm = useConfirm();
  const links = useQuery({
    queryKey: ["ho", userId, "accountant-clients"],
    queryFn: async () => {
      const [rows, names] = await Promise.all([
        must(supabase.from("accountant_clients").select("id, client_user_id, status, requested_at, accepted_at").eq("accountant_user_id", userId).order("requested_at", { ascending: false })),
        must(supabase.rpc("linked_profile_names")),
      ]);
      const name = new Map((names ?? []).map((n) => [n.user_id, n.business_name || n.full_name || "Client"]));
      return (rows ?? []).map((r) => ({ ...r, name: name.get(r.client_user_id) ?? "Client" }));
    },
  });
  const respond = useSave(({ id, accept }: { id: string; accept: boolean }) =>
    must(supabase.from("accountant_clients").update(accept ? { status: "active", accepted_at: new Date().toISOString() } : { status: "removed" }).eq("id", id).eq("accountant_user_id", userId).select("id").single()),
    { success: (v) => (v.accept ? "Client connected" : "Client removed") });
  const id = profile?.accountant_id;
  const pending = links.data?.filter((l) => l.status === "pending") ?? [], active = links.data?.filter((l) => l.status === "active") ?? [];
  return (
    <>
      <PageHeader title={`Hello, ${displayName.split(" ")[0]}`} description="Requests and updates from the businesses you work with." />
      <div className="grid max-w-3xl gap-6">
        <Panel title="Your accountant ID" description="Clients enter this on their Taxes page to connect with you.">
          <div className="flex flex-wrap items-center justify-between gap-3"><span className="font-display text-3xl font-semibold tracking-wide">{id ?? "Not assigned"}</span>
            {id && <Button variant="soft" onClick={async () => { if (await copyText(id)) toast.success("ID copied"); else toast.error("Your browser blocked copying."); }}>Copy ID</Button>}</div>
        </Panel>
        {links.isError ? <Panel><ErrorState error={links.error} retry={() => links.refetch()} /></Panel> : links.isPending ? <Panel flush><ListSkeleton /></Panel> : (
          <>
            {pending.length > 0 && (
              <Panel flush title="Requests"><ul className="divide-y divide-border/70">{pending.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 md:px-6"><div><p className="text-[15px] font-medium">{l.name}</p><p className="text-[13px] text-muted-foreground">Asked {formatDate(l.requested_at)}</p></div>
                  <div className="flex gap-2"><Button variant="quiet" disabled={respond.isPending} onClick={() => respond.mutate({ id: l.id, accept: false })}>Decline</Button><Button variant="ink" disabled={respond.isPending} onClick={() => respond.mutate({ id: l.id, accept: true })}>Accept</Button></div></li>
              ))}</ul></Panel>
            )}
            <Panel flush title="Clients" description={active.length ? "To read a client's books, ask them for the link and passcode from their Accounting page." : undefined}>
              {active.length === 0 ? <EmptyState title="No clients yet" body="Share your ID above. New requests appear here for you to accept." /> : (
                <ul className="divide-y divide-border/70">{active.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-3 px-5 py-4 md:px-6"><div><p className="text-[15px] font-medium">{l.name}</p><p className="text-[13px] text-muted-foreground">Connected {formatDate(l.accepted_at)}</p></div>
                    <Button variant="danger" className="h-8 text-[13px]" onClick={async () => { if (await confirm({ title: `Remove ${l.name}?`, body: "They'll need to send a new request to reconnect.", confirm: "Remove" })) respond.mutate({ id: l.id, accept: false }); }}>Remove</Button></li>
                ))}</ul>
              )}
            </Panel>
          </>
        )}
      </div>
    </>
  );
}
