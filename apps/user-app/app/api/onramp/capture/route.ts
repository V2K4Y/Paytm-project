import { jsonResult, readJson } from "../../../lib/api";
import { captureOnRamp } from "../../../lib/services/wallet";

export async function POST(request: Request) {
  return jsonResult(await captureOnRamp(await readJson(request)));
}
