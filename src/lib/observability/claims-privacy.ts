import { isPrivateClaimsPath } from "../analytics/config.ts";

export function privateClaimsTelemetry(pathname: string, message = ""): boolean {
  return isPrivateClaimsPath(pathname) || /(?:\/|%2f)preview(?:\/|%2f)/i.test(message);
}
