import { describe, expect, it } from "vitest";
import { COST_FIELDS } from "@/lib/api/offers";
import { isExcluded } from "@/lib/cost-scope";

const excluded = (scope: Parameters<typeof isExcluded>[0]) =>
  COST_FIELDS.filter((f) => isExcluded(scope, f.key)).map((f) => f.key);

describe("isExcluded", () => {
  it("counts every line by default", () => {
    expect(excluded("all")).toEqual([]);
  });

  it("tuition-only leaves out living costs", () => {
    expect(excluded("tuition_only")).toEqual([
      "housing",
      "food",
      "transportation",
      "health_insurance",
      "other_expenses",
    ]);
  });

  it("living-only leaves out tuition and fees", () => {
    expect(excluded("living_only")).toEqual(["tuition", "mandatory_fees"]);
  });

  it("never excludes aid or the student's contribution", () => {
    for (const scope of ["all", "tuition_only", "living_only"] as const) {
      for (const key of [
        "scholarship_amount",
        "additional_grants",
        "personal_contribution",
      ] as const) {
        expect(isExcluded(scope, key)).toBe(false);
      }
    }
  });
});
