import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Brand } from "../../../components/Brand";
import { SignInForm } from "../../../components/SignInForm";
import { authOptions } from "../../lib/auth";

export const metadata = { title: "Sign in · PayTM" };

export default async function SignInPage({ searchParams }: { searchParams: { callbackUrl?: string } }) {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <Brand />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mt-1 text-sm text-ink-500">Use the mobile number on your wallet.</p>
      </div>
      <SignInForm callbackUrl={searchParams.callbackUrl} />
    </div>
  );
}
