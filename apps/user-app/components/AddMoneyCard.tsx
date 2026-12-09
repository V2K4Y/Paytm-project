"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@repo/ui/button";
import { Card } from "@repo/ui/card";
import { Select } from "@repo/ui/select";
import { TextInput } from "@repo/ui/textinput";
import { BANKS } from "@repo/validators";
import { createOnRamp } from "../app/lib/actions/createOnRamptxn";

export function AddMoney() {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [provider, setProvider] = useState<string>(BANKS[0] ?? "HDFC Bank");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function onSubmit(event: FormEvent) {
    event.preventDefault();
    setError("");
    setLoading(true);
    const result = await createOnRamp({ amount, provider });
    setLoading(false);
    if (!result.success || !result.data) {
      setError(result.message);
      toast.error(result.message);
      return;
    }
    router.push(`/transfer/checkout?token=${encodeURIComponent(result.data.token)}`);
  }

  return (
    <Card title="Add money">
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <p className="text-sm text-ink-500">
          Checkout is simulated. No real bank is contacted, and money is added only after you confirm.
        </p>
        {error ? (
          <p role="alert" className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-700">
            {error}
          </p>
        ) : null}
        <TextInput
          label="Amount"
          name="amount"
          value={amount}
          onChange={setAmount}
          placeholder="500.00"
          inputMode="decimal"
          error={error && !amount ? error : undefined}
        />
        <Select
          label="Bank"
          id="bank"
          value={provider}
          onSelect={setProvider}
          options={BANKS.map((bank) => ({ key: bank, value: bank }))}
        />
        <Button type="submit" loading={loading} className="w-full">
          Continue to bank
        </Button>
      </form>
    </Card>
  );
}
