/** Small success banner, e.g. "School saved." */
export default function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p role="status" className="rounded-lg bg-teal-50 p-3 text-sm font-medium text-teal-700">
      {children}
    </p>
  );
}
