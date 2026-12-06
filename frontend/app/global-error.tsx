"use client"; // Error boundaries must be Client Components

import "./globals.css";
import SiteFooter from "@/components/layout/SiteFooter";

/**
 * Last-resort error page used only if the root layout itself crashes.
 * It replaces the root layout entirely, so it must render its own
 * <html>/<body> — and its own footer, to keep "Made for MIS 325." on
 * every page.
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en" className="h-full">
      <body className="flex min-h-full flex-col">
        <main className="mx-auto flex max-w-xl flex-1 flex-col items-center justify-center px-4 text-center">
          <h1 className="text-2xl font-semibold text-navy-900">Something went wrong</h1>
          <p className="mt-2 text-slate-600">OfferCompare hit an unexpected error.</p>
          <button
            type="button"
            onClick={() => retry()}
            className="mt-6 rounded-lg bg-navy-900 px-5 py-3 font-medium text-white hover:bg-navy-800"
          >
            Try again
          </button>
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
