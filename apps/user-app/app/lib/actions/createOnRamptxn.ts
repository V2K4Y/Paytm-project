"use server";

import { createOnRamp as createDeposit } from "../services/wallet";

export async function createOnRamp(input: unknown) {
  return createDeposit(input);
}
