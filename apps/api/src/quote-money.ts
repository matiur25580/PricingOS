const MONEY_SCALE = 10_000n;
const MAX_SAFE_MONEY_UNITS = BigInt(Number.MAX_SAFE_INTEGER);

function parseUnitPrice(value: string): bigint {
  const match = /^(?:0|[1-9]\d{0,11})(?:\.(\d{1,4}))?$/.exec(value);
  if (!match) throw new RangeError("Unit price must be a non-negative decimal with at most four fractional digits.");
  const [whole, fraction = ""] = value.split(".");
  return BigInt(whole) * MONEY_SCALE + BigInt(fraction.padEnd(4, "0") || "0");
}

function decimalRatio(value: number): { numerator: bigint; denominator: bigint } {
  if (!Number.isFinite(value) || value < 0 || value > 100) {
    throw new RangeError("Discount percentage must be between 0 and 100.");
  }
  const match = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i.exec(value.toString());
  if (!match) throw new RangeError("Discount percentage is not a supported decimal.");
  const fraction = match[2] ?? "";
  const exponent = Number(match[3] ?? 0);
  let numerator = BigInt(match[1] + fraction);
  const decimalPlaces = fraction.length - exponent;
  let denominator = 1n;
  if (decimalPlaces > 0) denominator = 10n ** BigInt(decimalPlaces);
  else if (decimalPlaces < 0) numerator *= 10n ** BigInt(-decimalPlaces);
  return { numerator, denominator };
}

function divideHalfUp(numerator: bigint, denominator: bigint): bigint {
  const quotient = numerator / denominator;
  const remainder = numerator % denominator;
  return remainder * 2n >= denominator ? quotient + 1n : quotient;
}

export function assertQuoteAmountsSupported(...amounts: bigint[]): void {
  if (amounts.some(amount => amount < 0n || amount > MAX_SAFE_MONEY_UNITS)) {
    throw new RangeError("Quote amount is outside supported precision.");
  }
}

export function calculateQuoteLineAmounts(unitPrice: string, quantity: number, discountPercent: number) {
  if (!Number.isSafeInteger(quantity) || quantity < 1 || quantity > 1_000_000) {
    throw new RangeError("Quantity must be a supported positive integer.");
  }
  const unitPriceUnits = parseUnitPrice(unitPrice);
  const { numerator, denominator } = decimalRatio(discountPercent);
  const grossUnits = unitPriceUnits * BigInt(quantity);
  const discountUnits = divideHalfUp(grossUnits * numerator, denominator * 100n);
  const totalUnits = grossUnits - discountUnits;
  assertQuoteAmountsSupported(grossUnits, discountUnits, totalUnits);
  return { grossUnits, discountUnits, totalUnits };
}

export function formatQuoteAmount(units: bigint): string {
  const sign = units < 0n ? "-" : "";
  const absolute = units < 0n ? -units : units;
  const whole = absolute / MONEY_SCALE;
  const fraction = (absolute % MONEY_SCALE).toString().padStart(4, "0");
  return sign + whole.toString() + "." + fraction;
}
