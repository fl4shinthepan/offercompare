"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { passwordProblems, validateEmail, PASSWORD_MIN_LENGTH } from "@/lib/validation";
import FormField from "@/components/auth/FormField";
import ErrorMessage from "@/components/ui/ErrorMessage";

type FieldErrors = { email?: string | null; password?: string | null; confirm?: string | null };

/** Turn a Supabase Auth error into a message that's safe to show. */
function friendlySignUpError(code: string | undefined, status: number | undefined): string {
  if (code === "weak_password") {
    return `That password is too weak. Use at least ${PASSWORD_MIN_LENGTH} characters with upper- and lowercase letters and a number.`;
  }
  if (code === "over_request_rate_limit" || status === 429) {
    return "Too many attempts. Please wait a few minutes and try again.";
  }
  if (code === "user_already_exists" || code === "email_exists") {
    // Kept general so the form doesn't advertise which emails have accounts.
    return "We couldn't create an account with those details. If you already have an account, log in instead.";
  }
  return "We couldn't create your account. Please check your details and try again.";
}

export default function RegisterForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const problems = passwordProblems(password);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const nextErrors: FieldErrors = {
      email: validateEmail(email),
      password: problems.length ? "Your password doesn't meet all the requirements." : null,
      confirm: confirm !== password ? "Passwords don't match." : null,
    };
    setErrors(nextErrors);
    if (nextErrors.email || nextErrors.password || nextErrors.confirm) return;

    setSubmitting(true);
    const supabase = createClient();
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });

    if (error) {
      setFormError(friendlySignUpError(error.code, error.status));
      setSubmitting(false);
      return;
    }

    if (!data.session) {
      // Only happens if "Confirm email" is still ON in Supabase.
      setFormError(
        "Your account was created, but you weren't signed in automatically. Please try logging in.",
      );
      setSubmitting(false);
      return;
    }

    // Session cookies are set; go straight to the dashboard.
    setSuccess(true);
    router.replace("/dashboard?welcome=1");
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-4">
      {formError && <ErrorMessage title="Registration failed" message={formError} />}
      {success && (
        <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm font-medium text-teal-700">
          Account created! Taking you to your dashboard…
        </p>
      )}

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
        autoComplete="new-password"
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        error={errors.password}
        hint={
          <ul className="mt-1 grid grid-cols-1 gap-0.5 sm:grid-cols-2">
            {[
              `At least ${PASSWORD_MIN_LENGTH} characters`,
              "A lowercase letter",
              "An uppercase letter",
              "A number",
            ].map((rule) => {
              const met = password.length > 0 && !problems.includes(rule);
              return (
                <li key={rule} className={met ? "text-teal-700" : undefined}>
                  <span aria-hidden="true">{met ? "✓" : "•"}</span> {rule}
                  <span className="sr-only">{met ? " (met)" : " (not met)"}</span>
                </li>
              );
            })}
          </ul>
        }
      />

      <FormField
        id="confirm"
        label="Confirm password"
        type="password"
        autoComplete="new-password"
        required
        value={confirm}
        onChange={(e) => setConfirm(e.target.value)}
        error={errors.confirm}
      />

      <button
        type="submit"
        disabled={submitting || success}
        className="w-full rounded-lg bg-navy-900 px-4 py-3 font-medium text-white hover:bg-navy-800 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {submitting ? "Creating account…" : "Create account"}
      </button>
    </form>
  );
}
