export const MIN_PAISE = 100;
export const MAX_PAISE = 10_000_000;

export function rupeesToPaise(input: string): number | null {
  const value = input.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(value)) return null;
  const [rupees, fraction = ""] = value.split(".");
  if (rupees === undefined) return null;
  const paise = Number(rupees) * 100 + Number(fraction.padEnd(2, "0"));
  if (!Number.isSafeInteger(paise)) return null;
  return paise;
}
