"use client";

import { ReactNode } from "react";
import { Button } from "./button";

interface AppbarProps {
  user?: {
    name?: string | null;
  };
  onSignin: () => void;
  onSignout: () => void;
  trailing?: ReactNode;
}

export const Appbar = ({ user, onSignin, onSignout, trailing }: AppbarProps) => {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-ink-950 text-white print:hidden">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <a href="/dashboard" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <span
            className="grid h-8 w-8 place-items-center rounded-xl bg-brand-500 text-sm font-bold text-ink-950"
            aria-hidden
          >
            ₹
          </span>
          PayTM
        </a>
        <div className="flex items-center gap-3">
          {trailing}
          {user?.name ? <span className="hidden text-sm text-white/80 sm:inline">{user.name}</span> : null}
          <Button variant="inverted" onClick={user ? onSignout : onSignin}>
            {user ? "Log out" : "Log in"}
          </Button>
        </div>
      </div>
    </header>
  );
};
