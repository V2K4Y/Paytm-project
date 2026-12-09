import { jsonResult, readJson } from "../../../lib/api";
import { changePassword } from "../../../lib/services/account";

export async function POST(request: Request) {
  return jsonResult(await changePassword(await readJson(request)));
}
