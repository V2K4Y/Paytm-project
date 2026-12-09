import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { CheckoutCard } from "../../../../components/CheckoutCard";
import { authOptions } from "../../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Confirm payment · PayTM" };

export default async function CheckoutPage({ searchParams }: { searchParams: { token?: string } }) {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");

  const token = searchParams.token ?? "";
  const txn = token
    ? await db.onRampTransaction.findFirst({
        where: { token, userId: Number(session.user.id) },
      })
    : null;

  return (
    <div className="mx-auto max-w-lg">
      <CheckoutCard
        txn={
          txn
            ? { token: txn.token, amount: txn.amount, provider: txn.provider, status: txn.status }
            : null
        }
      />
    </div>
  );
}
