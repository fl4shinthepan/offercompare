import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import SiteHeader from "@/components/layout/SiteHeader";
import SiteFooter from "@/components/layout/SiteFooter";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "OfferCompare",
    template: "%s | OfferCompare",
  },
  description:
    "Compare law school offers, estimate three-year attendance costs, and test scholarship scenarios.",
};

/**
 * Root layout: every page in the app is rendered inside this component.
 * Because the header and footer live here (not in individual pages),
 * every route — including login, register, 404 and error pages — gets
 * the same header and the required "Made for MIS 325." footer.
 *
 * `flex min-h-full flex-col` + `flex-1` on <main> pushes the footer to
 * the bottom of short pages, while long pages simply scroll past it.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">
        {/* Lets keyboard users jump past the header; visible only when focused. */}
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-navy-900 focus:shadow"
        >
          Skip to content
        </a>
        <SiteHeader />
        <main id="main" className="flex-1">
          {children}
        </main>
        <SiteFooter />
      </body>
    </html>
  );
}
