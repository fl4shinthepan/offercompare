import Link from "next/link";

/**
 * Shared site header with the OfferCompare brand and top navigation.
 * In Phase 2 the right-hand links will switch between
 * "Log in / Register" and "Dashboard / Sign out" based on the session.
 */
export default function SiteHeader() {
  return (
    <header className="bg-navy-900 text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2" aria-label="OfferCompare home">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-lg bg-teal-500 text-sm font-bold text-navy-950"
          >
            OC
          </span>
          <span className="text-lg font-semibold tracking-tight">OfferCompare</span>
        </Link>

        <nav aria-label="Main" className="flex items-center gap-2 text-sm">
          <Link
            href="/login"
            className="rounded-md px-3 py-2 text-slate-200 hover:bg-navy-800 hover:text-white"
          >
            Log in
          </Link>
          <Link
            href="/register"
            className="rounded-md bg-teal-500 px-3 py-2 font-medium text-navy-950 hover:bg-teal-100"
          >
            Register
          </Link>
        </nav>
      </div>
    </header>
  );
}
