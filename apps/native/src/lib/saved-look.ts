import { feedImageUrl } from "./media";

export const UNTITLED_LOOK = "Untitled look";

/** Title for a saved look. Empty and missing titles use the fallback. */
export function savedLookTitle(title: string | null | undefined): string {
  const trimmed = title?.trim() ?? "";
  return trimmed ? trimmed : UNTITLED_LOOK;
}

type SavedLookSource = {
  id: string;
  title: string;
  imageSrc: string;
  images?: Parameters<typeof feedImageUrl>[1]["images"];
};

/** Saved rows from the existing looks list. Cover only when that look already has one. */
export function savedLookEntries(
  saves: { lookId: string }[],
  looks: SavedLookSource[],
  baseUrl: string,
): { lookId: string; title: string; imageUrl: string | null }[] {
  const byId = new Map(looks.map((look) => [look.id, look]));
  return saves.map((save) => {
    const look = byId.get(save.lookId);
    const imageUrl = look ? feedImageUrl(baseUrl, look) : "";
    return {
      lookId: save.lookId,
      title: savedLookTitle(look?.title),
      imageUrl: imageUrl || null,
    };
  });
}
