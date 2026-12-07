"use client";

/**
 * Searchable law school picker (ARIA 1.2 combobox pattern).
 *
 * - Typing searches the directory on the FastAPI backend (debounced).
 * - Arrow keys move through the options, Enter picks, Escape closes.
 * - The last option is always "My school isn't listed", for manual entry.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { ApiError } from "@/lib/api/client";
import {
  searchDirectory,
  type Country,
  type DirectorySchool,
} from "@/lib/api/directory";
import SchoolBadge from "@/components/schools/SchoolBadge";

const COUNTRY_FILTERS: { value: Country | null; label: string }[] = [
  { value: null, label: "All" },
  { value: "US", label: "U.S." },
  { value: "CA", label: "Canada" },
];

type Status = "idle" | "loading" | "ready" | "error";

export default function DirectoryCombobox({
  onSelect,
  onManual,
  autoFocus = false,
}: {
  onSelect: (school: DirectorySchool) => void;
  onManual: () => void;
  autoFocus?: boolean;
}) {
  const id = useId();
  const listboxId = `${id}-listbox`;
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [country, setCountry] = useState<Country | null>(null);
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<DirectorySchool[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [active, setActive] = useState(-1);

  // Search 200 ms after the user stops typing; cancel outdated requests.
  useEffect(() => {
    if (!open) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("loading");
      try {
        setResults(await searchDirectory(query, country, controller.signal));
        setStatus("ready");
        setActive(-1);
      } catch (err) {
        if (controller.signal.aborted) return;
        if (!(err instanceof ApiError && err.status === 401))
          setStatus("error");
      }
    }, 200);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, country, open]);

  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const manualIndex = results.length; // the "not listed" option is always last
  const optionId = (index: number) => `${id}-option-${index}`;

  function choose(index: number) {
    setOpen(false);
    if (index === manualIndex) onManual();
    else if (results[index]) onSelect(results[index]);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        if (!open) setOpen(true);
        else setActive((i) => Math.min(i + 1, manualIndex));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((i) => Math.max(i - 1, 0));
        break;
      case "Enter":
        if (open && active >= 0) {
          event.preventDefault(); // don't submit the surrounding form
          choose(active);
        }
        break;
      case "Escape":
        if (open) {
          event.preventDefault();
          setOpen(false);
        } else {
          setQuery("");
        }
        break;
    }
  }

  // Keep the highlighted option visible while arrowing through the list.
  useEffect(() => {
    if (active >= 0)
      document
        .getElementById(optionId(active))
        ?.scrollIntoView({ block: "nearest" });
    // optionId only depends on the stable useId value.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <label
          htmlFor={`${id}-input`}
          className="block text-sm font-medium text-slate-800"
        >
          Find your law school
        </label>
        <div
          role="group"
          aria-label="Filter by country"
          className="flex gap-1 text-xs"
        >
          {COUNTRY_FILTERS.map((filter) => (
            <button
              key={filter.label}
              type="button"
              aria-pressed={country === filter.value}
              onClick={() => {
                setCountry(filter.value);
                setOpen(true);
                inputRef.current?.focus();
              }}
              className={`rounded-full border px-2.5 py-1 font-medium ${
                country === filter.value
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-slate-300 text-slate-700 hover:bg-slate-50"
              }`}
            >
              {filter.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative mt-1">
        <input
          ref={inputRef}
          id={`${id}-input`}
          type="text"
          role="combobox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-autocomplete="list"
          aria-activedescendant={
            open && active >= 0 ? optionId(active) : undefined
          }
          aria-describedby={`${id}-hint`}
          autoComplete="off"
          placeholder="Search by name, abbreviation or city — e.g. “texas”"
          value={query}
          maxLength={100}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className="block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 shadow-sm outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100"
        />

        {open && (
          <ul
            id={listboxId}
            role="listbox"
            aria-label="Law schools"
            // Keep focus in the input when clicking an option.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute z-20 mt-1 max-h-80 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
          >
            {status === "loading" && results.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-500">Searching…</li>
            )}
            {status === "error" && (
              <li className="px-3 py-2 text-sm text-red-700">
                Couldn&apos;t load the directory. You can still enter the school
                manually.
              </li>
            )}
            {status === "ready" && results.length === 0 && (
              <li className="px-3 py-2 text-sm text-slate-500">
                No schools match “{query}”.
              </li>
            )}
            {results.map((school, index) => (
              <li
                key={school.id}
                id={optionId(index)}
                role="option"
                aria-selected={active === index}
                onClick={() => choose(index)}
                onMouseEnter={() => setActive(index)}
                className={`flex cursor-pointer items-center gap-2 px-2 py-1.5 ${
                  active === index ? "bg-teal-50" : ""
                }`}
              >
                <SchoolBadge
                  name={school.name}
                  shortName={school.short_name}
                  primaryColor={school.primary_color}
                  secondaryColor={school.secondary_color}
                  size="sm"
                />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-medium text-slate-900">
                    {school.name}
                  </span>
                  <span className="block truncate text-xs text-slate-500">
                    {school.city}, {school.region}
                    {school.country === "CA" ? ", Canada" : ""}
                  </span>
                </span>
              </li>
            ))}
            <li
              id={optionId(manualIndex)}
              role="option"
              aria-selected={active === manualIndex}
              onClick={() => choose(manualIndex)}
              onMouseEnter={() => setActive(manualIndex)}
              className={`cursor-pointer border-t border-slate-100 px-3 py-2.5 text-sm font-medium text-teal-700 ${
                active === manualIndex ? "bg-teal-50" : ""
              }`}
            >
              My school isn&apos;t listed — enter it manually
            </li>
          </ul>
        )}
      </div>
      <p id={`${id}-hint`} className="mt-1 text-xs text-slate-500">
        Includes every ABA-approved U.S. law school and every Canadian law
        faculty. Picking one fills in the details below.
      </p>
    </div>
  );
}
