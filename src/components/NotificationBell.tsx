import { Link } from "react-router-dom";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { must, useAccount, useSave } from "@/hooks/use-home-office";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { formatDate } from "@/lib/home-office";

export default function NotificationBell() {
  const { userId } = useAccount();
  const [open, setOpen] = useState(false);
  const { data: items = [], isError } = useQuery({
    queryKey: ["ho", userId, "notifications"],
    refetchInterval: 60_000,
    queryFn: async () =>
      (await must(supabase.from("system_notifications").select("id, title, body, cta_url, created_at, read_at")
        .eq("user_id", userId).is("dismissed_at", null).order("created_at", { ascending: false }).limit(20))) ?? [],
  });
  const now = () => new Date().toISOString();
  const markRead = useSave(
    () => must(supabase.from("system_notifications").update({ read_at: now() }).eq("user_id", userId).is("read_at", null)), { quiet: true });
  const dismiss = useSave((id: string) => must(supabase.from("system_notifications").update({ dismissed_at: now() }).eq("id", id)));
  const unread = items.filter((i) => !i.read_at).length;

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o && unread) markRead.mutate(); }}>
      <PopoverTrigger asChild>
        <Button variant="quiet" className="px-3" aria-label={unread ? `Messages, ${unread} new` : "Messages"}>
          Messages
          {unread > 0 && <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-foreground px-1.5 text-sm font-semibold text-background">{unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-h-96 w-[min(22rem,calc(100vw-2rem))] overflow-y-auto rounded-sm p-0 shadow-lg">
        <p className="border-b border-border px-5 py-5 text-base font-semibold">Messages</p>
        {isError ? (
          <p role="alert" className="px-5 py-8 text-center text-base text-destructive">Your messages didn't open. Please try again.</p>
        ) : items.length === 0 ? (
          <p className="px-5 py-8 text-center text-base text-foreground/70">No new messages.</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((n) => (
              <li key={n.id} className="px-5 py-4">
                <p className="text-base font-medium">{n.title}</p>
                {n.body && <p className="mt-1 text-base leading-relaxed text-foreground/70">{n.body}</p>}
                <div className="mt-2 flex items-center gap-4 text-base">
                  {n.cta_url && <Link to={n.cta_url} onClick={() => setOpen(false)} className="font-medium text-brand-ink hover:underline">Open</Link>}
                  <button type="button" className="min-h-11 underline underline-offset-4" onClick={() => dismiss.mutate(n.id)}>Remove</button>
                  <span className="ml-auto text-foreground/70">{formatDate(n.created_at, { month: "short", day: "numeric" })}</span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}
