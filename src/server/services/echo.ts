import { isLabelUserId } from "../../lib/labels/model.ts";
import type { Sql } from "../../lib/db.ts";
import { parseLook, type LookRow } from "../../lib/looks/looks-shared.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import type { Look } from "../../lib/looks/types.ts";
import type { EchoMatch, EchoResult } from "../../lib/echo/types.ts";
import {
  compareEchoMatches,
  diversifyEchoMatches,
  ECHO_CANDIDATE_CAP,
  ECHO_DEFAULT_LIMIT,
  echoWhy,
  extractEchoFeatures,
  pageWhyThese,
  qualifiesEchoMatch,
  scoreEchoCandidate,
  toEchoCard,
  type EchoFeatures,
} from "../../lib/echo/score.ts";

export type { EchoHouse, EchoLookCard, EchoMatch, EchoResult, EchoSignal } from "../../lib/echo/types.ts";
export {
  brandCategoryScorer,
  categoryOf,
  compareEchoMatches,
  creatorScorer,
  diversifyEchoMatches,
  echoWhy,
  extractEchoFeatures,
  houseScorer,
  moodScorer,
  normalizePieceUrl,
  pageWhyThese,
  pieceScorer,
  qualifiesEchoMatch,
  scoreEchoCandidate,
  toEchoCard,
  visualScorer,
} from "../../lib/echo/score.ts";

type EchoRow = LookRow & {
  collection_label_id?: string | null;
  collection_house_name?: string | null;
};

async function loadStyleLabels(sql: Sql): Promise<Map<string, { labelId: string; houseName?: string }>> {
  const rows = await sql.query<{ id: string; label_id: string; house_name: string | null }>(
    `select s.id, s.label_id, l.name as house_name
     from fashion_styles s
     left join fashion_labels l on l.id = s.label_id`,
  );
  return new Map(rows.map((row) => [row.id, { labelId: row.label_id, houseName: row.house_name ?? undefined }]));
}

function featuresFor(row: EchoRow, look: Look, styleLabels: Map<string, { labelId: string; houseName?: string }>): EchoFeatures {
  return extractEchoFeatures(look, {
    collectionLabelId: row.collection_label_id,
    collectionHouseName: row.collection_house_name,
    styleLabels,
  });
}

export async function getEchoLooks(sql: Sql, lookId: string, { limit = ECHO_DEFAULT_LIMIT }: { limit?: number } = {}): Promise<EchoResult | null> {
  const settings = await readPublicSettings(sql);
  const sourceRows = await sql<EchoRow>`
    select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json,
           l.moods_json, l.tags_json, l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json,
           c.label_id as collection_label_id, fl.name as collection_house_name
    from looks l
    left join profiles p on p.user_id = l.user_id
    left join fashion_collections c on c.id = l.collection_id
    left join fashion_labels fl on fl.id = c.label_id
    where l.id = ${lookId} and l.published = true
    limit 1
  `;
  const sourceRow = sourceRows[0];
  if (!sourceRow || !sourceRow.image_src) return null;
  const sourceLook = parseLook(sourceRow);
  if (isLabelUserId(sourceLook.userId) && !settings.labelsEnabled) return null;

  const styleLabels = await loadStyleLabels(sql);
  const sourceFeatures = featuresFor(sourceRow, sourceLook, styleLabels);
  const houseId = [...sourceFeatures.houseIds][0] ?? null;
  const house = houseId
    ? { id: houseId, name: sourceFeatures.houseNames.get(houseId) || sourceRow.collection_house_name || "House" }
    : null;

  const candidateRows = await sql.query<EchoRow>(
    `select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json,
            l.moods_json, l.tags_json, l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json,
            c.label_id as collection_label_id, fl.name as collection_house_name
     from looks l
     left join profiles p on p.user_id = l.user_id
     left join fashion_collections c on c.id = l.collection_id
     left join fashion_labels fl on fl.id = c.label_id
     where l.published = true and l.image_src <> '' and l.id <> $1
     ${settings.labelsEnabled ? "" : "and l.user_id not in (select id from fashion_labels)"}
     order by l.created_at desc, l.id desc
     limit $2`,
    [lookId, ECHO_CANDIDATE_CAP],
  );

  const ranked: EchoMatch[] = [];
  for (const row of candidateRows) {
    const look = parseLook(row);
    const scored = scoreEchoCandidate(sourceFeatures, featuresFor(row, look, styleLabels));
    if (!qualifiesEchoMatch(scored.score, scored.signals)) continue;
    ranked.push({
      look: toEchoCard(look),
      score: scored.score,
      signals: scored.signals,
      why: echoWhy(scored.signals),
    });
  }
  ranked.sort(compareEchoMatches);
  const matches = diversifyEchoMatches(ranked).slice(0, Math.max(1, limit));
  return {
    source: toEchoCard(sourceLook),
    matches,
    isSparse: matches.length >= 1 && matches.length <= 3,
    isEmpty: matches.length === 0,
    version: "echo-v1",
    whyThese: pageWhyThese(matches, house?.name),
    house,
  };
}
