/**
 * Form validation for the auth pages. This is only for friendly, instant
 * feedback — Supabase Auth enforces its own password rules on the server.
 */

export const PASSWORD_MIN_LENGTH = 8;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(email: string): string | null {
  const value = email.trim();
  if (!value) return "Enter your email address.";
  if (value.length > 254 || !EMAIL_PATTERN.test(value)) return "Enter a valid email address.";
  return null;
}

/** Returns a list of unmet password rules (empty list = valid). */
export function passwordProblems(password: string): string[] {
  const problems: string[] = [];
  if (password.length < PASSWORD_MIN_LENGTH) problems.push(`At least ${PASSWORD_MIN_LENGTH} characters`);
  if (!/[a-z]/.test(password)) problems.push("A lowercase letter");
  if (!/[A-Z]/.test(password)) problems.push("An uppercase letter");
  if (!/[0-9]/.test(password)) problems.push("A number");
  if (password.length > 72) problems.push("No more than 72 characters");
  return problems;
}

/**
 * Only allow redirects to paths inside this site, e.g. "/dashboard".
 * Blocks "https://evil.example" and protocol-relative "//evil.example".
 */
export function safeNextPath(next: string | null | undefined, fallback = "/dashboard"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) {
    return fallback;
  }
  return next;
}
