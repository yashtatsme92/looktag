import type { Sql } from "../../lib/db.ts";
import { storyLookImageSrc, type StoryLookCardInput, type StoryPiece } from "../../lib/og/story-card.ts";
import { readLookById } from "../services/looks.ts";

export type StoryLookRecord = StoryLookCardInput & {
  imageSrc: string;
  updatedAt: number;
};

/** Published looks only, same gates as `readLookById`, plus a disabled creator. */
export async function readPublicStoryLook(sql: Sql, rawId: string): Promise<StoryLookRecord | null> {
  let id = rawId;
  try {
    id = decodeURIComponent(rawId);
  } catch {
    id = rawId;
  }
  id = id.replace(/\.png$/i, "").trim();
  if (!id) return null;
  const look = await readLookById(sql, id);
  if (!look) return null;
  const profiles = await sql<{ disabled: boolean }>`
    select disabled from profiles where user_id = ${look.userId} limit 1
  `;
  if (profiles[0]?.disabled) return null;
  const pieces: StoryPiece[] = look.tags.map((tag) => ({ brand: tag.brand, name: tag.name }));
  return {
    id: look.id,
    title: look.title,
    handle: look.creatorHandle ?? "",
    pieces,
    imageSrc: storyLookImageSrc(look),
    updatedAt: look.updatedAt,
  };
}
