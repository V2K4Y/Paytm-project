"use client";

import Link from "next/link";
import { signIn, signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Appbar } from "@repo/ui/appbar";

export function AppbarClient({ unread = 0 }: { unread?: number }) {
  const session = useSession();
  const router = useRouter();
  const signedIn = Boolean(session.data?.user);

  return (
    <Appbar
      trailing={
        signedIn ? (
          <Link
            href="/notifications"
            aria-label={unread > 0 ? `Alerts, ${unread} unread` : "Alerts"}
            className="relative inline-flex h-11 items-center rounded-xl px-3 text-sm font-semibold text-white hover:bg-white/10"
          >
            Alerts
            {unread > 0 ? (
              <span className="ml-2 inline-flex min-w-5 items-center justify-center rounded-full bg-brand-500 px-1.5 text-xs font-bold text-ink-950">
                {unread > 9 ? "9+" : unread}
              </span>
            ) : null}
          </Link>
        ) : null
      }
      user={session.data?.user}
      onSignin={() => {
        void signIn();
      }}
      onSignout={() => {
        toast.dismiss();
        void signOut({ redirect: false }).then(() => {
          router.push("/signin");
          router.refresh();
        });
      }}
    />
  );
}
