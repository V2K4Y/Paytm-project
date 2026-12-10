import Link from "next/link";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { TransactionBrowser } from "../../../components/TransactionBrowser";
import { getActivityPage } from "../../lib/activity";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "History · PayTM" };

export default async function TransactionsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const page = await getActivityPage({ userId: Number(session.user.id), limit: 20 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">History</h1>
        <p className="mt-1 text-sm text-ink-500">
          Sent, received, bank transfers, and locked amounts.{" "}
          <Link href="/statements" className="font-semibold text-brand-700">
            Monthly statement
          </Link>
        </p>
      </div>
      <TransactionBrowser initialItems={page.items} initialCursor={page.nextCursor} />
    </div>
  );
}
