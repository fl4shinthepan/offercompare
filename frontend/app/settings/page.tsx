import { Suspense } from "react";
import { requireUser } from "@/lib/auth";
import SignOutButton from "@/components/auth/SignOutButton";
import LoadingState from "@/components/ui/LoadingState";

export const metadata = { title: "Account settings" };

export default function SettingsPage() {
  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold tracking-tight text-navy-900">Account settings</h1>
      <Suspense fallback={<div className="mt-8"><LoadingState /></div>}>
        <SettingsContent />
      </Suspense>
    </div>
  );
}

async function SettingsContent() {
  const user = await requireUser();

  return (
    <div className="mt-8 space-y-6">
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-navy-900">Account</h2>
        <dl className="mt-3 text-sm">
          <dt className="text-slate-500">Email address</dt>
          <dd className="mt-0.5 break-all font-medium text-slate-800">{user.email}</dd>
        </dl>
      </section>

      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <h2 className="font-semibold text-navy-900">Sign out</h2>
        <p className="mt-1 text-sm text-slate-600">
          Signing out ends your session on this device.
        </p>
        <SignOutButton className="mt-4 rounded-lg bg-navy-900 px-4 py-2.5 font-medium text-white hover:bg-navy-800 disabled:opacity-60" />
      </section>
    </div>
  );
}
