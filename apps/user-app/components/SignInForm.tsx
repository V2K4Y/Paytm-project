"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { TextInput } from "@repo/ui/textinput";
import { signinSchema, zodFieldErrors } from "@repo/validators";

function safeCallback(value: string | undefined) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export function SignInForm({ callbackUrl }: { callbackUrl?: string }) {
  const router = useRouter();
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    const parsed = signinSchema.safeParse({ phone, password });
    if (!parsed.success) {
      setErrors(zodFieldErrors(parsed.error));
      setFormError("");
      return;
    }
    setErrors({});
    setFormError("");
    setLoading(true);
    const result = await signIn("credentials", {
      phone: parsed.data.phone,
      password: parsed.data.password,
      redirect: false,
    });
    setLoading(false);
    if (!result || result.error) {
      setFormError("Incorrect mobile number or password.");
      return;
    }
    toast.success("Signed in");
    router.push(safeCallback(callbackUrl));
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4 rounded-3xl border border-ink-200 bg-white p-6 shadow-card">
      {formError ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {formError}
        </p>
      ) : null}
      <TextInput
        label="Mobile number"
        name="phone"
        value={phone}
        onChange={setPhone}
        placeholder="9876543210"
        inputMode="numeric"
        autoComplete="username"
        error={errors.phone}
        maxLength={10}
      />
      <TextInput
        label="Password"
        name="password"
        type="password"
        value={password}
        onChange={setPassword}
        placeholder="Your password"
        autoComplete="current-password"
        error={errors.password}
      />
      <Button type="submit" loading={loading} className="w-full">
        Sign in
      </Button>
      <p className="text-center text-sm text-ink-500">
        New to PayTM?{" "}
        <Link href="/signup" className="font-semibold text-brand-700">
          Create an account
        </Link>
      </p>
    </form>
  );
}
