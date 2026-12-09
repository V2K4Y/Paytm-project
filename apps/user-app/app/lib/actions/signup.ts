"use server";

import { signup as signupAccount } from "../services/account";

export async function signup(input: unknown) {
  return signupAccount(input);
}
