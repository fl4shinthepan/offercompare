"use client";

import { useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { safeNextPath, validateEmail } from "@/lib/validation";
import FormField from "@/components/auth/FormField";
import ErrorMessage from "@/components/ui/ErrorMessage";

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = safeNextPath(searchParams.get("next"));
  const signedOut = searchParams.get("signed_out") === "1";
  const expired = searchParams.get("expired") === "1";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string | null; password?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const nextErrors = {
      email: validateEmail(email),
      password: password ? null : "Enter your password.",
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password) return;

    setSubmitting(true);
    const supabase = createClient();
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });

    if (error) {
      setFormError(
        error.status === 429
          ? "Too many attempts. Please wait a few minutes and try again."
          : // Same message for unknown email and wrong password.
            "Incorrect email or password.",
      );
      setSubmitting(false);
      return;
    }

    router.replace(nextPath);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {signedOut && !formError && (
        <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm text-teal-700">
          You have been signed out.
        </p>
      )}
      {expired && !formError && (
        <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          Your session expired. Please log in again.
        </p>
      )}
      {formError && <ErrorMessage title="Login failed" message={formError} />}

      <FormField
        id="email"
        label="Email address"
        type="email"
        autoComplete="email"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={errors.email}
      />
      <FormField
        id="password"
        label="Password"
        type="password"
        autoComplete="current-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
      />

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-navy-900 px-4 py-3 font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}
