"use server";

import { sendMoney as send } from "../services/wallet";

export async function sendMoney(input: unknown) {
  return send(input);
}
