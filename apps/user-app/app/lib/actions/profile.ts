"use server";

import { changePassword as changeAccountPassword, updateProfile as updateAccountProfile } from "../services/account";

export async function updateProfile(input: unknown) {
  return updateAccountProfile(input);
}

export async function changePassword(input: unknown) {
  return changeAccountPassword(input);
}
