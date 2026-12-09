import { jsonResult, readJson } from "../../lib/api";
import { createOnRamp } from "../../lib/services/wallet";

export async function POST(request: Request) {
  return jsonResult(await createOnRamp(await readJson(request)));
}
