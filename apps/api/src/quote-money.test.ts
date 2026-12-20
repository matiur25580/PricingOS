import { describe, expect, it } from "vitest";
import {
  assertQuoteAmountsSupported,
  calculateQuoteLineAmounts,
  formatQuoteAmount
} from "./quote-money.js";

describe("exact quote money arithmetic", () => {
  it("multiplies fractional unit prices without binary floating-point drift", () => {
    const result = calculateQuoteLineAmounts("0.1", 3, 0);
    expect(formatQuoteAmount(result.grossUnits)).toBe("0.3000");
    expect(formatQuoteAmount(result.discountUnits)).toBe("0.0000");
    expect(formatQuoteAmount(result.totalUnits)).toBe("0.3000");
  });

  it("calculates decimal percentage discounts at four-decimal currency precision", () => {
    const result = calculateQuoteLineAmounts("100.0000", 1, 12.345);
    expect(formatQuoteAmount(result.discountUnits)).toBe("12.3450");
    expect(formatQuoteAmount(result.totalUnits)).toBe("87.6550");
  });

  it("uses half-up rounding when a discount falls between the smallest money unit", () => {
    const result = calculateQuoteLineAmounts("0.0003", 1, 50);
    expect(formatQuoteAmount(result.discountUnits)).toBe("0.0002");
    expect(formatQuoteAmount(result.totalUnits)).toBe("0.0001");
  });

  it("handles zero and full discounts exactly", () => {
    expect(formatQuoteAmount(calculateQuoteLineAmounts("19.9999", 2, 0).totalUnits)).toBe("39.9998");
    expect(formatQuoteAmount(calculateQuoteLineAmounts("19.9999", 2, 100).totalUnits)).toBe("0.0000");
  });

  it("rejects amounts outside the supported safe precision", () => {
    expect(() => calculateQuoteLineAmounts("999999999999.9999", 1, 0)).toThrow(RangeError);
    expect(() => assertQuoteAmountsSupported(BigInt(Number.MAX_SAFE_INTEGER) + 1n)).toThrow(RangeError);
  });

  it("rejects invalid price, quantity and discount inputs", () => {
    expect(() => calculateQuoteLineAmounts("1.00001", 1, 0)).toThrow(RangeError);
    expect(() => calculateQuoteLineAmounts("1.00", 0, 0)).toThrow(RangeError);
    expect(() => calculateQuoteLineAmounts("1.00", 1, 100.01)).toThrow(RangeError);
  });
});
