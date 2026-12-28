import { colors, fonts, radii } from "@looktag/shared";

function color(token: string): string {
  const found = colors.find((row) => row.token === token);
  if (!found) throw new Error(`Missing design color: ${token}`);
  return found.hex;
}

function radius(token: string): number {
  const found = radii.find((row) => row.token === token);
  if (!found) throw new Error(`Missing design radius: ${token}`);
  return Number.parseFloat(found.value);
}

export const theme = {
  background: color("background"),
  foreground: color("foreground"),
  card: color("card"),
  muted: color("muted"),
  mutedForeground: color("muted-foreground"),
  border: color("border"),
  destructive: color("destructive"),
  radiusSm: radius("radius-sm"),
  radiusMd: radius("radius-md"),
  radiusLg: radius("radius-lg"),
  radiusXl: radius("radius-xl"),
  fontSans: "Figtree_400Regular",
  fontSansMedium: "Figtree_500Medium",
  fontSansSemibold: "Figtree_600SemiBold",
  fontDisplay: "PlayfairDisplay_400Regular",
  fontDisplayItalic: "PlayfairDisplay_400Regular_Italic",
  sansFamily: fonts.find((font) => font.token === "font-sans")?.family ?? "Figtree",
  displayFamily: fonts.find((font) => font.token === "font-display")?.family ?? "Playfair Display",
  /** Editorial ink for look titles. */
  titleInk: "#1C1B1A",
  hairline: "#E5E5E5",
  meta: "#666666",
} as const;
