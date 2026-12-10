import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import bcrypt from "bcrypt";
import db from "@repo/db/client";
import { signinSchema } from "@repo/validators";
import { rateLimit } from "@repo/platform/rate-limit";
import { clientKey } from "./request";

const DUMMY_HASH = "$2b$12$H9kPNdvbpWlCfeH0mYd1p.3aCluUtRQ4zG1vAZBhkCNAlN4oSghMy";

export const authOptions: NextAuthOptions = {
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 7 },
  pages: { signIn: "/signin" },
  providers: [
    CredentialsProvider({
      name: "Mobile",
      credentials: {
        phone: { label: "Mobile number", type: "text" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = signinSchema.safeParse({
          phone: credentials?.phone,
          password: credentials?.password,
        });
        if (!parsed.success) return null;

        const ipLimit = await rateLimit(`signin:ip:${clientKey()}`, 20, 10 * 60 * 1000);
        const phoneLimit = await rateLimit(`signin:phone:${parsed.data.phone}`, 8, 10 * 60 * 1000);
        if (!ipLimit.ok || !phoneLimit.ok) return null;

        const existingUser = await db.user.findUnique({ where: { number: parsed.data.phone } });
        const passwordOk = await bcrypt.compare(parsed.data.password, existingUser?.password ?? DUMMY_HASH);
        if (!existingUser || !passwordOk) return null;

        return {
          id: existingUser.id.toString(),
          name: existingUser.name ?? "PayTM user",
          email: existingUser.email,
          phone: existingUser.number,
        };
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger, session }) {
      if (user) {
        token.id = user.id;
        token.phone = user.phone;
        token.name = user.name;
        token.email = user.email;
      }
      if (trigger === "update" && session && typeof session === "object") {
        const nextSession = session as { name?: string; email?: string | null };
        if (typeof nextSession.name === "string") token.name = nextSession.name;
        if (typeof nextSession.email === "string" || nextSession.email === null) {
          token.email = nextSession.email;
        }
      }
      return token;
    },
    async session({ session, token }) {
      session.user.id = typeof token.id === "string" ? token.id : token.sub ?? "";
      session.user.name = token.name ?? null;
      session.user.email = typeof token.email === "string" ? token.email : null;
      session.user.phone = typeof token.phone === "string" ? token.phone : null;
      return session;
    },
  },
  secret: process.env.NEXTAUTH_SECRET,
};
