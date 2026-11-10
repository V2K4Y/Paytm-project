import { jsonResult, readJson } from "../../../lib/api";
import { cancelOnRamp } from "../../../lib/services/wallet";

export async function POST(request: Request) {
  return jsonResult(await cancelOnRamp(await readJson(request)));
}
