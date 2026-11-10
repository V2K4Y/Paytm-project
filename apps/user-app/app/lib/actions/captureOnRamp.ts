"use server";

import { cancelOnRamp as cancelDeposit, captureOnRamp as captureDeposit } from "../services/wallet";

export async function captureOnRamp(input: unknown) {
  return captureDeposit(input);
}

export async function cancelOnRamp(input: unknown) {
  return cancelDeposit(input);
}
