"use client";

import { useEffect, useState } from "react";
import { ApiError } from "@/lib/api/client";
import { getSchool, type School } from "@/lib/api/schools";
import SchoolForm from "@/components/schools/SchoolForm";
import { SchoolNotFound } from "@/components/schools/SchoolDetail";
import ErrorMessage from "@/components/ui/ErrorMessage";
import LoadingState from "@/components/ui/LoadingState";

/** Loads the current values, then shows them in the edit form. */
export default function EditSchool({ schoolId }: { schoolId: string }) {
  const [school, setSchool] = useState<School | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "not-found" | "error">("loading");
  const [message, setMessage] = useState("");

  useEffect(() => {
    getSchool(schoolId)
      .then((s) => {
        setSchool(s);
        setStatus("ready");
      })
      .catch((err) => {
        if (err instanceof ApiError && (err.status === 404 || err.status === 422)) {
          setStatus("not-found");
        } else if (!(err instanceof ApiError && err.status === 401)) {
          setMessage(err instanceof Error ? err.message : "Unknown error.");
          setStatus("error");
        }
      });
  }, [schoolId]);

  if (status === "loading") return <LoadingState label="Loading school…" />;
  if (status === "not-found") return <SchoolNotFound />;
  if (status === "error") return <ErrorMessage title="Couldn't load this school" message={message} />;

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight text-navy-900">Edit school</h1>
      <p className="mt-1 text-slate-600">Update the details for {school!.name}.</p>
      <div className="mt-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <SchoolForm school={school!} />
      </div>
    </>
  );
}
