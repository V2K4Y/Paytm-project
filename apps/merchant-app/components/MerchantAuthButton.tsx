"use client";

import { signIn, signOut } from "next-auth/react";

export function MerchantAuthButton({ signedIn }: { signedIn: boolean }) {
  if (signedIn) {
    return (
      <button
        type="button"
        onClick={() => void signOut()}
        className="inline-flex h-11 items-center justify-center rounded-xl border border-ink-200 bg-white px-4 text-sm font-semibold"
      >
        Log out
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => void signIn("google")}
      className="inline-flex h-11 items-center justify-center rounded-xl bg-ink-950 px-4 text-sm font-semibold text-white"
    >
      Continue with Google
    </button>
  );
}
