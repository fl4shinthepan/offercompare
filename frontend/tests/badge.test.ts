import { describe, expect, it } from "vitest";
import { badgeInitials, contrastRatio, readableTextColor, relativeLuminance } from "@/lib/badge";

describe("badgeInitials", () => {
  it("uses the directory short name when there is one", () => {
    expect(badgeInitials("Sample Law School", "sls")).toBe("SLS");
  });

  it("skips filler words when deriving initials", () => {
    expect(badgeInitials("Sample University School of Law")).toBe("S");
    expect(badgeInitials("Lakeview Pinecrest College of Law")).toBe("LP");
    expect(badgeInitials("Faculté de droit de l'Université Riverside")).toBe("R");
  });

  it("falls back to the first word when every word is filler", () => {
    expect(badgeInitials("School of Law")).toBe("SOL");
    expect(badgeInitials("")).toBe("?");
  });
});

describe("contrast helpers", () => {
  it("computes WCAG luminance and contrast", () => {
    expect(relativeLuminance("#FFFFFF")).toBeCloseTo(1);
    expect(relativeLuminance("#000000")).toBeCloseTo(0);
    expect(contrastRatio("#FFFFFF", "#000000")).toBeCloseTo(21);
  });

  it("picks white text on dark colors and black text on light colors", () => {
    expect(readableTextColor("#1E3A5F")).toBe("#FFFFFF"); // navy
    expect(readableTextColor("#FFCD00")).toBe("#000000"); // bright gold
    expect(readableTextColor("#500000")).toBe("#FFFFFF"); // maroon
  });

  it("treats invalid colors as black backgrounds", () => {
    expect(readableTextColor("not-a-color")).toBe("#FFFFFF");
  });
});
