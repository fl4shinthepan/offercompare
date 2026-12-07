import { Suspense } from "react";
import Link from "next/link";
import { getOptionalUser } from "@/lib/auth";
import SignOutButton from "@/components/auth/SignOutButton";

const linkClass = "rounded-md px-3 py-2 text-slate-200 hover:bg-navy-800 hover:text-white";

/**
 * Shared site header. The brand is static; the right-hand links depend on
 * who is signed in, so they stream in behind a <Suspense> boundary (with
 * Cache Components, reading cookies must happen inside one).
 */
export default function SiteHeader() {
  return (
    <header className="bg-navy-900 text-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="flex shrink-0 items-center gap-2" aria-label="OfferCompare home">
          <span
            aria-hidden="true"
            className="grid h-8 w-8 place-items-center rounded-lg bg-teal-500 text-sm font-bold text-navy-950"
          >
            OC
          </span>
          <span className="hidden text-lg font-semibold tracking-tight min-[380px]:inline">
            OfferCompare
          </span>
        </Link>

        <nav aria-label="Main" className="flex items-center gap-1 text-sm sm:gap-2">
          <Suspense fallback={<span className="h-9 w-32" aria-hidden="true" />}>
            <HeaderLinks />
          </Suspense>
        </nav>
      </div>
    </header>
  );
}

async function HeaderLinks() {
  const user = await getOptionalUser();

  if (user) {
    return (
      <>
        <Link href="/dashboard" className={linkClass}>
          Dashboard
        </Link>
        <Link href="/settings" className={linkClass}>
          Settings
        </Link>
        <SignOutButton />
      </>
    );
  }

  return (
    <>
      <Link href="/login" className={linkClass}>
        Log in
      </Link>
      <Link
        href="/register"
        className="rounded-md bg-teal-500 px-3 py-2 font-medium text-navy-950 hover:bg-teal-100"
      >
        Register
      </Link>
    </>
  );
}
