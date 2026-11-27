import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import type { AuthType } from "@prisma/client";
import db from "@repo/db/client";

function authType(provider: string | undefined): AuthType {
  return provider === "github" ? "Github" : "Google";
}

export const authOptions: NextAuthOptions = {
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID || "missing-client-id",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || "missing-client-secret",
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (!user.email) return false;
      const kind = authType(account?.provider);
      await db.merchant.upsert({
        where: { email: user.email },
        create: {
          email: user.email,
          name: user.name ?? null,
          auth_type: kind,
        },
        update: {
          name: user.name ?? undefined,
          auth_type: kind,
        },
      });
      return true;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
