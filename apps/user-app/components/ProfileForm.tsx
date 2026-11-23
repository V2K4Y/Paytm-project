"use client";

import { FormEvent, useState } from "react";
import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { TextInput } from "@repo/ui/textinput";
import { changePassword, updateProfile } from "../app/lib/actions/profile";
import { formatPhone, formatWhen } from "../app/lib/money";

export function ProfileForm({
  name,
  email,
  phone,
  createdAt,
}: {
  name: string;
  email: string;
  phone: string;
  createdAt: string;
}) {
  const router = useRouter();
  const { update } = useSession();
  const [nextName, setNextName] = useState(name);
  const [nextEmail, setNextEmail] = useState(email);
  const [profileError, setProfileError] = useState("");
  const [profileFieldErrors, setProfileFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [passwordFieldErrors, setPasswordFieldErrors] = useState<Record<string, string>>({});
  const [changing, setChanging] = useState(false);

  async function onProfile(event: FormEvent) {
    event.preventDefault();
    setProfileError("");
    setSaving(true);
    const result = await updateProfile({ name: nextName, email: nextEmail });
    setSaving(false);
    if (!result.success || !result.data) {
      setProfileError(result.message);
      setProfileFieldErrors(result.fieldErrors ?? {});
      toast.error(result.message);
      return;
    }
    setProfileFieldErrors({});
    await update({ name: result.data.name, email: result.data.email });
    toast.success("Profile updated");
    router.refresh();
  }

  async function onPassword(event: FormEvent) {
    event.preventDefault();
    setPasswordError("");
    setChanging(true);
    const result = await changePassword({ currentPassword, newPassword, confirmPassword });
    setChanging(false);
    if (!result.success) {
      setPasswordError(result.message);
      setPasswordFieldErrors(result.fieldErrors ?? {});
      toast.error(result.message);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPasswordFieldErrors({});
    toast.success("Password updated");
  }

  return (
    <div className="space-y-6">
      <Card title="Your details">
        <form onSubmit={onProfile} noValidate className="space-y-4">
          {profileError ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {profileError}
            </p>
          ) : null}
          <TextInput label="Full name" name="name" value={nextName} onChange={setNextName} autoComplete="name" error={profileFieldErrors.name} />
          <TextInput
            label="Email"
            name="email"
            type="email"
            value={nextEmail}
            onChange={setNextEmail}
            autoComplete="email"
            inputMode="email"
            error={profileFieldErrors.email}
            hint="Leave blank if you do not want an email on the account."
          />
          <div>
            <p className="text-sm font-medium text-ink-900">Mobile number</p>
            <p className="mt-1 text-sm text-ink-950">{formatPhone(phone)}</p>
            <p className="mt-1 text-xs text-ink-500">Used to sign in. It cannot be changed here.</p>
          </div>
          <p className="text-xs text-ink-500">Member since {formatWhen(createdAt)}</p>
          <Button type="submit" loading={saving}>
            Save details
          </Button>
        </form>
      </Card>

      <Card title="Password">
        <form onSubmit={onPassword} noValidate className="space-y-4">
          {passwordError ? (
            <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {passwordError}
            </p>
          ) : null}
          <TextInput
            label="Current password"
            name="currentPassword"
            type="password"
            value={currentPassword}
            onChange={setCurrentPassword}
            autoComplete="current-password"
            error={passwordFieldErrors.currentPassword}
          />
          <TextInput
            label="New password"
            name="newPassword"
            type="password"
            value={newPassword}
            onChange={setNewPassword}
            autoComplete="new-password"
            error={passwordFieldErrors.newPassword}
            hint="At least 8 characters, with a letter and a number."
          />
          <TextInput
            label="Confirm new password"
            name="confirmPassword"
            type="password"
            value={confirmPassword}
            onChange={setConfirmPassword}
            autoComplete="new-password"
            error={passwordFieldErrors.confirmPassword}
          />
          <Button type="submit" loading={changing}>
            Update password
          </Button>
        </form>
      </Card>
    </div>
  );
}
