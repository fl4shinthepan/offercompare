import { describe, expect, it } from "vitest";
import type { PublishedCostOption } from "@/lib/api/offers";
import { fillYearsFromPublished, type YearValues } from "@/lib/published-costs";

const blankYear = (): YearValues => ({
  tuition: "",
  mandatory_fees: "",
  housing: "",
  food: "",
  transportation: "",
  health_insurance: "",
  other_expenses: "",
  scholarship_amount: "",
  additional_grants: "",
  personal_contribution: "",
});

const option: PublishedCostOption = {
  tuition_category: "nonresident",
  label: "Out-of-state",
  source_url: "https://law.example.edu/cost",
  notes: null,
  tuition: "55000.00",
  mandatory_fees: "1500.50",
  housing: "14000.00",
  food: "0.00",
  transportation: null,
  health_insurance: null,
  other_expenses: "3000.00",
};

describe("fillYearsFromPublished", () => {
  it("copies the published expenses into all three years", () => {
    const filled = fillYearsFromPublished(
      [blankYear(), blankYear(), blankYear()],
      option,
    );
    for (const year of filled) {
      expect(year.tuition).toBe("55000");
      expect(year.mandatory_fees).toBe("1500.50");
      expect(year.food).toBe("0"); // confirmed $0 stays 0
      expect(year.transportation).toBe(""); // not published stays blank
    }
  });

  it("never touches scholarship, grants or personal contribution", () => {
    const year = {
      ...blankYear(),
      tuition: "1",
      scholarship_amount: "30000",
      additional_grants: "0",
    };
    const [filled] = fillYearsFromPublished([year], option);
    expect(filled.scholarship_amount).toBe("30000");
    expect(filled.additional_grants).toBe("0");
    expect(filled.personal_contribution).toBe("");
    expect(filled.tuition).toBe("55000");
  });
});
