import { useEffect, useRef, useState } from "react";
import { areaCls } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export interface ThreadMessage { id: string; author: string; body: string; created_at: string }

/** One conversation, oldest first, with the box to write in underneath. */
export default function MessageThread({ messages, me, them, busy, onSend }: { messages: ThreadMessage[]; me: "owner" | "client"; them: string; busy: boolean; onSend: (body: string) => Promise<void> }) {
  const [text, setText] = useState("");
  const list = useRef<HTMLUListElement>(null);
  const last = messages[messages.length - 1]?.id;
  useEffect(() => { if (list.current) list.current.scrollTop = list.current.scrollHeight; }, [last]);
  return (
    <>
      {messages.length === 0 ? <p className="mb-5 text-lg text-foreground/70">No messages yet. Write the first one below.</p> : (
        <ul ref={list} tabIndex={0} aria-label="Messages" className="mb-5 max-h-[26rem] space-y-3 overflow-y-auto">
          {messages.map((m) => (
            <li key={m.id} className={cn("max-w-[85%] rounded-lg border px-4 py-3", m.author === me ? "ml-auto border-foreground bg-foreground text-background" : "border-border bg-secondary")}>
              <p className="whitespace-pre-wrap break-words text-lg">{m.body}</p>
              <p className={cn("mt-1 text-base", m.author === me ? "text-background/80" : "text-foreground/70")}>{m.author === me ? "You" : them}, {new Date(m.created_at).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}</p>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSend(text.trim()).then(() => setText("")).catch(() => undefined); }}>
        <textarea aria-label="Your message" placeholder="Type your message" rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} className={areaCls} />
        <div className="mt-3 flex justify-end"><Button type="submit" variant="ink" disabled={busy || !text.trim()}>{busy ? "Sending…" : "Send message"}</Button></div>
      </form>
    </>
  );
}
