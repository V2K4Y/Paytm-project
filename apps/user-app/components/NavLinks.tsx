"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function IconHome() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="h-5 w-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-5.5v-6h-3V21H5a1 1 0 0 1-1-1v-9.5Z" />
    </svg>
  );
}

function IconPlus() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="h-5 w-5">
      <path strokeLinecap="round" d="M12 5v14M5 12h14" />
    </svg>
  );
}

function IconSend() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="h-5 w-5">
      <path strokeLinecap="round" strokeLinejoin="round" d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

function IconClock() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="h-5 w-5">
      <circle cx="12" cy="12" r="8" />
      <path strokeLinecap="round" d="M12 8v5l3 2" />
    </svg>
  );
}

function IconUser() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} aria-hidden className="h-5 w-5">
      <circle cx="12" cy="8" r="3" />
      <path strokeLinecap="round" d="M5.5 19c1.4-2.4 3.6-3.5 6.5-3.5s5.1 1.1 6.5 3.5" />
    </svg>
  );
}

const links = [
  { href: "/dashboard", short: "Home", label: "Home", icon: IconHome },
  { href: "/transfer", short: "Add", label: "Add money", icon: IconPlus },
  { href: "/p2ptransfer", short: "Send", label: "Send money", icon: IconSend },
  { href: "/transactions", short: "History", label: "History", icon: IconClock },
  { href: "/profile", short: "Profile", label: "Profile", icon: IconUser },
];

function selectedPath(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Wallet" className="sticky top-16 hidden px-3 py-6 print:hidden md:block">
      <ul className="space-y-1">
        {links.map((link) => {
          const selected = selectedPath(pathname, link.href);
          const Icon = link.icon;
          return (
            <li key={link.href}>
              <Link
                href={link.href}
                aria-current={selected ? "page" : undefined}
                className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium ${selected ? "bg-brand-50 text-brand-700" : "text-ink-700 hover:bg-white"}`}
              >
                <Icon />
                {link.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

export function MobileNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="Wallet" className="fixed inset-x-0 bottom-0 z-40 border-t border-ink-200 bg-white/95 backdrop-blur print:hidden md:hidden">
      <ul className="flex">
        {links.map((link) => {
          const selected = selectedPath(pathname, link.href);
          const Icon = link.icon;
          return (
            <li key={link.href} className="flex-1">
              <Link
                href={link.href}
                aria-current={selected ? "page" : undefined}
                className={`flex flex-col items-center gap-1 px-1 py-2 text-[11px] font-medium ${selected ? "text-brand-700" : "text-ink-500"}`}
              >
                <Icon />
                {link.short}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
