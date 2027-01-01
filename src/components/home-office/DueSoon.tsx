import { dueSoon, formatDate, formatMoney } from "@/lib/home-office";
import { Panel } from "@/components/home-office/ui";

/** Due dates and entered amounts, with no paid check-in. */
export default function DueSoon({ items }: { items: ReturnType<typeof dueSoon> }) {
  return (
    <Panel flush className="border-2 border-foreground" title="Late or due this week">
      <ul className="divide-y divide-border">
        {items.map(({ entry, month, due }) => (
          <li key={entry.id + month} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-4 md:px-7">
            <span className="min-w-0 flex-1 basis-40">
              <span className="block break-words text-lg font-medium">{entry.name}</span>
              <span className="text-base text-foreground/70">Due {formatDate(due, { weekday: "short", month: "short", day: "numeric" })}</span>
            </span>
            <span className="text-lg font-medium tabular-nums">{formatMoney(entry.amount)}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
