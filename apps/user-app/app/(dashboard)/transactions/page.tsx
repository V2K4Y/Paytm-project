import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { TransactionBrowser } from "../../../components/TransactionBrowser";
import { getActivity } from "../../lib/activity";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "History · PayTM" };

export default async function TransactionsPage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");
  const items = await getActivity(Number(session.user.id), 50);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">History</h1>
        <p className="mt-1 text-sm text-ink-500">Sent, received, and bank transfers on this wallet. Showing the latest 50.</p>
      </div>
      <TransactionBrowser items={items} />
    </div>
  );
}
