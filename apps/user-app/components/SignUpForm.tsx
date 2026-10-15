"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { TextInput } from "@repo/ui/textinput";
import { signupSchema, zodFieldErrors } from "@repo/validators";
import { signup } from "../app/lib/actions/signup";

export function SignUpForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const payload = { name, phone, email, password, confirmPassword };
    const parsed = signupSchema.safeParse(payload);
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      setFormError("");
      return;
    }
    setErrors({});
    setFormError("");
    setLoading(true);
    const created = await signup(payload);
    if (!created.success) {
      setLoading(false);
      setFormError(created.message);
      setErrors(created.fieldErrors ?? {});
      return;
    }
    const signedIn = await signIn("credentials", {
      phone,
      password,
      redirect: false,
    });
    setLoading(false);
    if (!signedIn || signedIn.error) {
      toast.success("Account created. Sign in to continue.");
      router.push("/signin");
      return;
    }
    toast.success("Welcome to PayTM");
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
      {formError ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {formError}
        </p>
      ) : null}
      <TextInput label="Full name" name="name" value={name} onChange={setName} placeholder="Ananya Shah" autoComplete="name" error={errors.name} />
      <TextInput
        label="Mobile number"
        name="phone"
        value={phone}
        onChange={setPhone}
        placeholder="9876543210"
        inputMode="numeric"
        autoComplete="tel"
        error={errors.phone}
        maxLength={10}
      />
      <TextInput
        label="Email (optional)"
        name="email"
        type="email"
        value={email}
        onChange={setEmail}
        placeholder="you@email.com"
        autoComplete="email"
        inputMode="email"
        error={errors.email}
      />
      <TextInput
        label="Password"
        name="password"
        type="password"
        value={password}
        onChange={setPassword}
        autoComplete="new-password"
        error={errors.password}
        hint="At least 8 characters, with a letter and a number."
      />
      <TextInput
        label="Confirm password"
        name="confirmPassword"
        type="password"
        value={confirmPassword}
        onChange={setConfirmPassword}
        autoComplete="new-password"
        error={errors.confirmPassword}
      />
      <Button type="submit" loading={loading} className="w-full">
        Create account
      </Button>
      <p className="text-center text-sm text-ink-500">
        Already have a wallet?{" "}
        <Link href="/signin" className="font-semibold text-brand-700">
          Sign in
        </Link>
      </p>
    </form>
  );
}
