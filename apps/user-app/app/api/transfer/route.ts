import { jsonResult, readJson } from "../../lib/api";
import { sendMoney } from "../../lib/services/wallet";

export async function POST(request: Request) {
  return jsonResult(await sendMoney(await readJson(request)));
}
