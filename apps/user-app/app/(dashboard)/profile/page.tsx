import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import db from "@repo/db/client";
import { ProfileForm } from "../../../components/ProfileForm";
import { authOptions } from "../../lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Profile · PayTM" };

export default async function ProfilePage() {
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) redirect("/signin");

  const user = await db.user.findUnique({
    where: { id: Number(session.user.id) },
    select: { name: true, email: true, number: true, createdAt: true },
  });
  if (!user) redirect("/signin");

  return (
    <div className="mx-auto max-w-xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Profile</h1>
        <p className="mt-1 text-sm text-ink-500">Update the name and email on your wallet, or change your password.</p>
      </div>
      <ProfileForm
        name={user.name ?? ""}
        email={user.email ?? ""}
        phone={user.number}
        createdAt={user.createdAt.toISOString()}
      />
    </div>
  );
}
