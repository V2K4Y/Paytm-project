"use client";

import { signIn, signOut, useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Appbar } from "@repo/ui/appbar";

export function AppbarClient() {
  const session = useSession();
  const router = useRouter();

  return (
    <Appbar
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
