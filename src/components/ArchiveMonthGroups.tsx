import type { ReactNode } from "react";
import type { ArchiveMonthGroup } from "@/lib/email-archive";

export function ArchiveMonthGroups<T extends { date: string }>({
  groups,
  children,
}: {
  groups: ArchiveMonthGroup<T>[];
  children: (item: T) => ReactNode;
}) {
  return (
    <div className="mt-8">
      {groups.map((group) => (
        <details
          key={group.monthKey}
          className="border-t border-rule"
          open={group.current}
        >
          <summary className="cursor-pointer py-3 font-display text-lg font-black tracking-tight text-ink">
            {group.label}
          </summary>
          <ul>{group.items.map((item) => children(item))}</ul>
        </details>
      ))}
    </div>
  );
}
