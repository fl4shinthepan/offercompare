/**
 * Shared site footer. Rendered once in app/layout.tsx (and in
 * app/global-error.tsx, which replaces the root layout), so it appears
 * on every page.
 *
 * PROJECT REQUIREMENT: the text must be exactly "Made for MIS 325."
 * It is exported as a constant so tests can check the exact wording.
 */
export const FOOTER_TEXT = "Made for MIS 325.";

export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-col items-center gap-1 px-4 py-6 text-center sm:px-6">
        <p className="text-sm font-medium text-slate-700" data-testid="site-footer-text">
          {FOOTER_TEXT}
        </p>
        <p className="text-xs text-slate-500">
          OfferCompare is an educational planning tool. All figures are estimates
          based on information you enter.
        </p>
      </div>
    </footer>
  );
}
