import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { render, screen, cleanup } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import SiteFooter, { FOOTER_TEXT } from "@/components/layout/SiteFooter";

const ROOT = join(__dirname, "..");

function read(relativePath: string) {
  return readFileSync(join(ROOT, relativePath), "utf8");
}

/** All .ts/.tsx files under a folder (recursively). */
function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(name) ? [full] : [];
  });
}

afterEach(cleanup);

describe("SiteFooter (project requirement)", () => {
  it("uses the exact required wording", () => {
    expect(FOOTER_TEXT).toBe("Made for MIS 325.");
  });

  it("renders the exact text inside a <footer>", () => {
    render(<SiteFooter />);
    const text = screen.getByTestId("site-footer-text");
    expect(text.textContent).toBe("Made for MIS 325.");
    expect(text.closest("footer")).not.toBeNull();
  });

  it("is rendered by the root layout, so every page gets it", () => {
    expect(read("app/layout.tsx")).toMatch(/<SiteFooter\s*\/>/);
  });

  it("is rendered by global-error, which replaces the root layout", () => {
    expect(read("app/global-error.tsx")).toMatch(/<SiteFooter\s*\/>/);
  });

  it("no source file contains incorrect footer variants", () => {
    const wrong = /Made for MIS325|Created for MIS 325|Made For MIS 325/;
    const files = [...sourceFiles(join(ROOT, "app")), ...sourceFiles(join(ROOT, "components"))];
    for (const file of files) {
      expect(readFileSync(file, "utf8"), file).not.toMatch(wrong);
    }
  });

  it("only the root layout and global-error define <html> (no layout bypasses the footer)", () => {
    const appFiles = sourceFiles(join(ROOT, "app"));
    const withHtml = appFiles
      .filter((f) => /<html[\s>]/.test(readFileSync(f, "utf8")))
      .map((f) => f.replace(ROOT, "").replaceAll("\\", "/"));
    expect(withHtml.sort()).toEqual(["/app/global-error.tsx", "/app/layout.tsx"]);
  });
});
