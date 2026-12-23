/** Subtle single-line fit note. Renders nothing when the pin has no note. */
export function FitNoteLine({
  note,
  className,
}: {
  note?: string | null;
  className?: string;
}) {
  const text = typeof note === "string" ? note.trim() : "";
  if (!text) return null;
  return (
    <span
      className={
        className
          ? `${className} [overflow-wrap:anywhere]`
          : "mt-0.5 block text-caption leading-snug text-muted-foreground [overflow-wrap:anywhere]"
      }
    >
      {text}
    </span>
  );
}
