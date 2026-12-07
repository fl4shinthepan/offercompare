import { describe, expect, it } from "vitest";
import { describeMissing } from "@/lib/missing";

describe("describeMissing", () => {
  it("groups years per field in form order", () => {
    expect(
      describeMissing([
        { academic_year: 2, field: "additional_grants" },
        { academic_year: 1, field: "housing" },
        { academic_year: 3, field: "housing" },
        { academic_year: 2, field: "housing" },
      ]),
    ).toBe("Housing (Years 1–3), Other grants (Year 2)");
  });

  it("names two years and handles an empty list", () => {
    expect(
      describeMissing([
        { academic_year: 3, field: "tuition" },
        { academic_year: 1, field: "tuition" },
      ]),
    ).toBe("Tuition (Years 1 and 3)");
    expect(describeMissing([])).toBe("");
  });
});
