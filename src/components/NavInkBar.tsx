"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { NavSearch } from "@/components/NavSearch";

const NAV = [
  { href: "/", label: "Today" },
  { href: "/events", label: "Events" },
  { href: "/civic", label: "Civic" },
  { href: "/schools", label: "Schools" },
  { href: "/sports", label: "Sports" },
  { href: "/shows", label: "Shows" },
] as const;

export function NavInkBar({
  active,
  siteName,
}: {
  active: string;
  siteName: string;
}) {
  const pathname = usePathname() || active;
  return (
    <div className="nav-ink-bar">
      <div className="nav-ink-bar-inner">
        <nav className="nav-links" aria-label="Primary">
          {NAV.map((item) => {
            const on =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={on ? "nav-link nav-link-active-chip" : "nav-link"}
                aria-current={on ? "page" : undefined}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="nav-ink-actions">
          <NavSearch siteName={siteName} />
          <Link href="/email" className="btn-email">
            Morning email
          </Link>
        </div>
      </div>
    </div>
  );
}
