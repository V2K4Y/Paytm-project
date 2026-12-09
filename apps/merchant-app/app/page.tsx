import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { MerchantAuthButton } from "../components/MerchantAuthButton";
import { authOptions } from "../lib/auth";

export const dynamic = "force-dynamic";

export default async function Page() {
  const session = await getServerSession(authOptions);
  const googleReady = Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
  const merchant = session?.user?.email
    ? await db.merchant.findUnique({
        where: { email: session.user.email },
        select: { name: true, email: true, auth_type: true },
      })
    : null;

  return (
    <main id="main" className="mx-auto flex min-h-screen max-w-lg flex-col justify-center px-4 py-12">
      <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">PayTM</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">Merchant</h1>
      <p className="mt-2 text-sm text-ink-500">
        Merchant accounts sign in with Google. Customer wallets live in the user app.
      </p>

      <section className="mt-8 rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
        {merchant ? (
          <div className="space-y-4">
            <div>
              <p className="text-sm text-ink-500">Signed in</p>
              <p className="text-lg font-semibold">{merchant.name || "Merchant"}</p>
              <p className="text-sm text-ink-700">{merchant.email}</p>
              <p className="mt-1 text-xs text-ink-500">Auth: {merchant.auth_type}</p>
            </div>
            <MerchantAuthButton signedIn />
          </div>
        ) : googleReady ? (
          <div className="space-y-4">
            <p className="text-sm text-ink-700">Sign in to create or open your merchant profile.</p>
            <MerchantAuthButton signedIn={false} />
          </div>
        ) : (
          <p className="text-sm text-ink-700">
            Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET to the merchant environment, then restart the app, to enable Google sign-in.
          </p>
        )}
      </section>
    </main>
  );
}
