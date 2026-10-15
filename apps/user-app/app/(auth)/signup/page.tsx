import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { Brand } from "../../../components/Brand";
import { SignUpForm } from "../../../components/SignUpForm";
import { authOptions } from "../../lib/auth";

export const metadata = { title: "Create account · PayTM" };

export default async function SignUpPage() {
  const session = await getServerSession(authOptions);
  if (session?.user) redirect("/dashboard");

  return (
    <div className="space-y-6">
      <Brand />
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Create your wallet</h1>
        <p className="mt-1 text-sm text-ink-500">New accounts start at ₹0. Add money after you sign in.</p>
      </div>
      <SignUpForm />
    </div>
  );
}
