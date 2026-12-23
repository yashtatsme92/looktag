import { isCreatorHandlePath } from "../../lib/looks/handle.ts";

/** Consumer chrome. Houses is the 2nd item while the global Houses switch is on. */
export const APP_NAV = [
  { id: "looks", label: "Looks", to: "/" },
  { id: "houses", label: "Houses", to: "/houses" },
  { id: "create", label: "Create", to: "/create" },
] as const;

export type AppNavId = (typeof APP_NAV)[number]["id"];

export function isLooksPath(pathname: string) {
  return pathname === "/" || pathname.startsWith("/looks/") || pathname.startsWith("/echo/");
}

/** Houses index, profile, Line, and Style. */
export function isHousesPath(pathname: string) {
  return pathname === "/houses" || pathname.startsWith("/houses/");
}

export function isYouPath(pathname: string) {
  return (
    pathname.startsWith("/login") ||
    pathname.startsWith("/creators/") ||
    isCreatorHandlePath(pathname) ||
    pathname.startsWith("/settings/profile") ||
    pathname.startsWith("/admin")
  );
}

export function navItemActive(id: AppNavId, pathname: string) {
  if (id === "looks") return isLooksPath(pathname);
  if (id === "houses") return isHousesPath(pathname);
  const item = APP_NAV.find((row) => row.id === id);
  if (!item) return false;
  return pathname === item.to || pathname.startsWith(`${item.to}/`);
}
