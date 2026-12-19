import { formatProfileCount, profileCountLabel } from "@/lib/profile/stats";
import "@/styles.profile-stats.css";

function Count({ value }: { value: number }) {
  return <span className="profile-stats-count">
    <span aria-hidden="true">{formatProfileCount(Math.max(0, value - 1))}</span>
    <span aria-hidden="true">{formatProfileCount(value + 1)}</span>
    <span>{formatProfileCount(value)}</span>
  </span>;
}

export function ProfileStats({ count, followerCount, label }: {
  count: number | undefined;
  followerCount: number | undefined;
  label: "look" | "line";
}) {
  const ready = count !== undefined && followerCount !== undefined;
  return <div className="profile-stats" aria-label={ready ? undefined : "Profile statistics loading"}>
    {ready && <span className="profile-stats-content">
      <span><Count value={count} /> {profileCountLabel(count, label)}</span>
      <span className="profile-stats-dot" aria-hidden="true">·</span>
      <span><Count value={followerCount} /> {profileCountLabel(followerCount, "follower")}</span>
    </span>}
  </div>;
}
