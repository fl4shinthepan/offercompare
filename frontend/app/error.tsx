"use client"; // Error boundaries must be Client Components

import { useEffect } from "react";
import ErrorMessage from "@/components/ui/ErrorMessage";

// Shown when a page throws an unexpected error. It renders inside the
// root layout, so the header and footer stay visible.
export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-4 py-24 sm:px-6">
      <ErrorMessage
        message="An unexpected error occurred. Please try again."
        onRetry={() => retry()}
      />
    </div>
  );
}
