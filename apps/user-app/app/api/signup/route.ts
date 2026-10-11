import { jsonResult, readJson } from "../../lib/api";
import { signup } from "../../lib/services/account";

export async function POST(request: Request) {
  return jsonResult(await signup(await readJson(request)));
}
