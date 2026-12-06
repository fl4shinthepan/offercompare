import Link from "next/link";

export const metadata = { title: "Page not found" };

// Custom 404 page. It renders inside the root layout, so it gets the shared footer.
export default function NotFound() {
  return (
    <div className="mx-auto max-w-xl px-4 py-24 text-center sm:px-6">
      <p className="text-sm font-semibold text-teal-600">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-navy-900">Page not found</h1>
      <p className="mt-3 text-slate-600">
        We couldn&apos;t find the page you were looking for.
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-navy-900 px-5 py-3 font-medium text-white hover:bg-navy-800"
      >
        Back to home
      </Link>
    </div>
  );
}
