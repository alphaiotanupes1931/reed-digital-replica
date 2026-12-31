import { useSettle } from "@/hooks/use-home-office";
import { dueSoon, formatDate, formatMoney, todayISO } from "@/lib/home-office";
import { Panel } from "@/components/home-office/ui";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/** Bills that are late or due in the next 7 days, each with one button to say it's paid. */
export default function DueSoon({ items }: { items: ReturnType<typeof dueSoon> }) {
  const settle = useSettle();
  const today = todayISO();
  return (
    <Panel flush className="border-2 border-foreground" title="Late or due this week">
      <ul className="divide-y divide-border">
        {items.map(({ entry, month, due }) => (
          <li key={entry.id + month} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 md:px-7">
            <span className="min-w-0 flex-1 basis-40">
              <span className="block break-words text-lg font-medium">{entry.name}</span>
              <span className={cn("text-base", due < today ? "font-medium text-destructive" : "text-foreground/70")}>{due < today ? "Late, was due" : due === today ? "Due today," : "Due"} {formatDate(due, { weekday: "short", month: "short", day: "numeric" })}</span>
            </span>
            <span className="text-lg font-medium tabular-nums">{formatMoney(entry.amount)}</span>
            <Button variant="soft" disabled={settle.isPending} aria-label={`I paid ${entry.name}`} onClick={() => settle.mutate({ entry, month, paid: true })}>I paid this</Button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
