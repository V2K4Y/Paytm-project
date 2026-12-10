"use server";

import { createHold as lock, releaseUserHold as release } from "../services/holds";

export async function createHold(input: unknown) {
  return lock(input);
}

export async function releaseUserHold(input: unknown) {
  return release(input);
}
