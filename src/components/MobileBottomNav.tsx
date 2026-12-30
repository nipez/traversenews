"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  { href: "/", label: "Today" },
  { href: "/events", label: "Events" },
  { href: "/civic", label: "Civic" },
  { href: "/schools", label: "Schools" },
  { href: "/sports", label: "Sports" },
  { href: "/shows", label: "Shows" },
] as const;

export function MobileBottomNav({ active = "/" }: { active?: string }) {
  const pathname = usePathname() || active;
  return (
    <nav className="mobile-tabs" aria-label="Mobile">
      {ITEMS.map((item) => {
        const on =
          item.href === "/"
            ? pathname === "/"
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={on ? "mobile-tab mobile-tab-active" : "mobile-tab"}
            aria-current={on ? "page" : undefined}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
