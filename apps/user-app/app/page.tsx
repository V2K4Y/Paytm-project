import Link from "next/link";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Brand } from "../components/Brand";
import { authOptions } from "./lib/auth";

export default async function Page() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <div className="min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-4 py-5">
        <Brand />
        <Link href="/signin" className="text-sm font-semibold text-ink-700">
          Sign in
        </Link>
      </header>
      <main id="main" className="mx-auto grid max-w-6xl items-center gap-10 px-4 pb-16 pt-6 lg:grid-cols-2 lg:pt-12">
        <div>
          <p className="text-sm font-semibold uppercase tracking-wide text-brand-700">Wallet</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-tight text-ink-950 sm:text-5xl">
            Send money to anyone, instantly.
          </h1>
          <p className="mt-4 max-w-xl text-base text-ink-700 sm:text-lg">
            Add money from a bank, pay people by mobile number, and keep a clear history of every transfer.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <Link href="/signup" className="inline-flex h-11 items-center justify-center rounded-xl bg-ink-950 px-5 text-sm font-semibold text-white">
              Create account
            </Link>
            <Link href="/signin" className="inline-flex h-11 items-center justify-center rounded-xl border border-ink-200 bg-white px-5 text-sm font-semibold">
              Sign in
            </Link>
          </div>
          <ul className="mt-10 space-y-3 text-sm text-ink-700">
            <li>Transfers move both balances together, or not at all.</li>
            <li>Sign in with your mobile number. Passwords are stored hashed.</li>
            <li>Bank checkout in this demo is simulated and never leaves the app.</li>
          </ul>
        </div>
        <div className="rounded-3xl bg-ink-950 p-6 text-white shadow-card sm:p-8">
          <p className="text-sm text-white/70">Preview</p>
          <p className="mt-6 text-sm text-white/70">Available balance</p>
          <p className="mt-2 text-4xl font-semibold tabular-nums">₹12,450.00</p>
          <div className="mt-8 space-y-3 text-sm">
            <div className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3">
              <span>Received from Riya</span>
              <span className="font-semibold text-emerald-300">+₹500.00</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3">
              <span>Sent to Arjun</span>
              <span className="font-semibold">−₹120.00</span>
            </div>
            <div className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3">
              <span>Added from HDFC Bank</span>
              <span className="font-semibold text-emerald-300">+₹2,000.00</span>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
