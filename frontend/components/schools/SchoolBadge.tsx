import { DEFAULT_BADGE_COLORS, badgeInitials, readableTextColor } from "@/lib/badge";

const SIZES = {
  sm: "h-8 w-8 text-[0.6rem]",
  md: "h-10 w-10 text-xs",
  lg: "h-14 w-14 text-sm",
} as const;

/**
 * Circular monogram badge in a school's official colors. Decorative only
 * (aria-hidden) — the school's name is always shown next to it.
 */
export default function SchoolBadge({
  name,
  shortName,
  primaryColor,
  secondaryColor,
  size = "md",
}: {
  name: string;
  shortName?: string | null;
  primaryColor?: string | null;
  secondaryColor?: string | null;
  size?: keyof typeof SIZES;
}) {
  const background = primaryColor ?? DEFAULT_BADGE_COLORS.primary;
  const ring = secondaryColor ?? DEFAULT_BADGE_COLORS.secondary;
  const initials = badgeInitials(name, shortName);

  return (
    <span
      aria-hidden="true"
      data-testid="school-badge"
      className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-bold tracking-tight ${SIZES[size]}`}
      style={{
        backgroundColor: background,
        color: readableTextColor(background),
        // Inner white gap + outer ring in the school's second color.
        boxShadow: `0 0 0 2px #FFFFFF, 0 0 0 4px ${ring}`,
        margin: 4,
      }}
    >
      <span className={initials.length > 3 ? "scale-90" : undefined}>{initials}</span>
    </span>
  );
}
