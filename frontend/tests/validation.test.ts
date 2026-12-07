import { describe, expect, it } from "vitest";
import { passwordProblems, safeNextPath, validateEmail } from "@/lib/validation";

describe("validateEmail", () => {
  it("accepts a normal address", () => {
    expect(validateEmail("student@example.com")).toBeNull();
  });
  it("rejects blank and malformed addresses", () => {
    expect(validateEmail("")).not.toBeNull();
    expect(validateEmail("not-an-email")).not.toBeNull();
    expect(validateEmail("a@b")).not.toBeNull();
  });
});

describe("passwordProblems", () => {
  it("accepts a strong password", () => {
    expect(passwordProblems("Offer2026compare")).toEqual([]);
  });
  it("lists every unmet rule", () => {
    expect(passwordProblems("abc")).toEqual([
      "At least 8 characters",
      "An uppercase letter",
      "A number",
    ]);
  });
  it("rejects passwords over 72 characters", () => {
    expect(passwordProblems(`Aa1${"x".repeat(70)}`)).toContain("No more than 72 characters");
  });
});

describe("safeNextPath (prevents open redirects)", () => {
  it("keeps internal paths", () => {
    expect(safeNextPath("/dashboard")).toBe("/dashboard");
    expect(safeNextPath("/schools/123?tab=offer")).toBe("/schools/123?tab=offer");
  });
  it("falls back for external or protocol-relative URLs", () => {
    expect(safeNextPath("https://evil.example")).toBe("/dashboard");
    expect(safeNextPath("//evil.example")).toBe("/dashboard");
    expect(safeNextPath("/\\evil.example")).toBe("/dashboard");
    expect(safeNextPath(null)).toBe("/dashboard");
  });
});
