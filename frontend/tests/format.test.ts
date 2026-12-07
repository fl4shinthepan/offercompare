import { describe, expect, it } from "vitest";
import { formatMoney, formatMoneyChange, moneyForInput } from "@/lib/format";

describe("formatMoney", () => {
  it("shows unknown amounts as a dash, not $0", () => {
    expect(formatMoney(null)).toBe("—");
    expect(formatMoney("")).toBe("—");
  });

  it("shows a confirmed zero as $0", () => {
    expect(formatMoney("0.00")).toBe("$0");
  });

  it("adds thousands separators and keeps cents exactly", () => {
    expect(formatMoney("60000.00")).toBe("$60,000");
    expect(formatMoney("1234567.5")).toBe("$1,234,567.50");
    expect(formatMoney("9999999999.99")).toBe("$9,999,999,999.99");
  });
});

describe("moneyForInput", () => {
  it("drops .00 but keeps real cents", () => {
    expect(moneyForInput("60000.00")).toBe("60000");
    expect(moneyForInput("60000.50")).toBe("60000.50");
    expect(moneyForInput(null)).toBe("");
  });
});

describe("formatMoneyChange", () => {
  it("adds a sign to differences", () => {
    expect(formatMoneyChange("60000.00")).toBe("+$60,000");
    expect(formatMoneyChange("-15000.50")).toBe("−$15,000.50");
    expect(formatMoneyChange("0.00")).toBe("$0");
    expect(formatMoneyChange(null)).toBe("—");
  });
});
