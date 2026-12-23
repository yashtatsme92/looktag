import type { Sql } from "../../lib/db.ts";
import { lookStats, rankScore } from "../../lib/looks/rank.ts";
import { EDITORIAL_USER_ID } from "../../lib/looks/types.ts";
import { readPublicSettings } from "../../lib/looks/public-read.ts";
import { filterPublicLooks } from "../../lib/looks/seed-content.ts";
import { withSpan } from "../../lib/observability/instrument.ts";
import { rankWeights } from "../../lib/settings/model.ts";
import {
  groupLooksByCollection,
  rankLabels,
  type FashionCollection,
  type FashionLabel,
  type FashionStyle,
  type RankedLabel,
} from "../../lib/labels/model.ts";
import {
  type FashionLabelPage,
  type FashionCollectionPage,
  type LabelRow,
  type CollectionRow,
  type LookRow,
  collectionsForLabel,
  parseLabel,
  parseCollection,
  parseLook,
} from "../../lib/labels/labels-shared.ts";
import { listPublicStyles, listStylesForLabel } from "../../lib/labels/style-record.ts";
import { houseCounts } from "./follows.ts";

async function withHouseCounts<T extends FashionLabel>(sql: Sql, labels: T[]) {
  const counts = await houseCounts(sql, labels.map((label) => label.id));
  return labels.map((label) => ({
    ...label,
    ...(counts.get(label.id) ?? { lineCount: 0, followerCount: 0 }),
  }));
}

async function housesOpen(sql: Sql): Promise<boolean> {
  const settings = await readPublicSettings(sql);
  return settings.labelsEnabled;
}

export async function readHousesAvailability(sql: Sql) {
  return housesOpen(sql);
}

export async function readFashionLabels(sql: Sql) {
  return withSpan("looktag.houses.list", async (span) => {
    if (!(await housesOpen(sql))) {
      span.setAttribute("looktag.houses.enabled", false);
      return [] as FashionLabel[];
    }
    const rows = await sql<LabelRow>`
      select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src
      from fashion_labels
      where status = 'approved'
      order by scouted desc, name asc
    `;
    span.setAttribute("looktag.houses.enabled", true);
    span.setAttribute("looktag.houses.count", rows.length);
    return withHouseCounts(sql, rows.map(parseLabel));
  });
}

export async function readFashionCollections(sql: Sql) {
  return withSpan("looktag.collections.list", async (span) => {
    if (!(await housesOpen(sql))) {
      span.setAttribute("looktag.houses.enabled", false);
      return [] as FashionCollection[];
    }
    const rows = await sql<CollectionRow>`
      select c.id, c.label_id, c.name, c.slug, c.caption, c.season, c.moods_json, c.sort_order, c.created_at
      from fashion_collections c
      inner join fashion_labels l on l.id = c.label_id
      where l.status = 'approved'
      order by c.label_id asc, c.sort_order asc, c.name asc
    `;
    span.setAttribute("looktag.collections.count", rows.length);
    return rows.map(parseCollection);
  });
}

export async function readFashionLabel(sql: Sql, id: string) {
  return withSpan(
    "looktag.houses.get",
    async (span) => {
      span.setAttribute("looktag.house.id", id);
      if (!(await housesOpen(sql))) {
        span.setAttribute("looktag.houses.enabled", false);
        return null;
      }
      const labels = await sql<LabelRow>`
        select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src
        from fashion_labels
        where id = ${id}
        limit 1
      `;
      const label = labels[0] ? (await withHouseCounts(sql, [parseLabel(labels[0])]))[0] : null;
      span.setAttribute("looktag.house.found", Boolean(label));
      if (!label || label.status !== "approved") {
        span.setAttribute("looktag.house.found", Boolean(label && label.status === "approved"));
        return null;
      }
      const owner = label.ownerUserId ?? "";
      const looks = await withSpan("looktag.houses.looks", async (child) => {
        const lookRows = await sql<LookRow>`
          select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
                 created_at, updated_at, collection_id, gallery_json
          from looks
          where published = true
            and (user_id = ${id} or (${owner} <> '' and user_id = ${owner}))
          order by created_at desc
        `;
        child.setAttribute("looktag.house.looks", lookRows.length);
        const settings = await readPublicSettings(sql);
        return filterPublicLooks(lookRows.map(parseLook), settings.seedContentEnabled);
      });
      const collections = await withSpan("looktag.houses.collections", async (child) => {
        const next = await collectionsForLabel(sql, id);
        child.setAttribute("looktag.house.collections", next.length);
        return next;
      });
      const grouped = groupLooksByCollection(collections, looks);
      const styles = await listStylesForLabel(sql, id);
      const pins = looks.reduce((sum, look) => sum + look.tags.length, 0);
      const compared = looks.reduce((sum, look) => sum + lookStats(look).comparedCount, 0);
      const settings = await readPublicSettings(sql);
      const weights = rankWeights(settings);
      const ranked: RankedLabel = {
        label,
        looks: looks.length,
        pins,
        compared,
        collectionCount: grouped.length,
        score: rankScore(looks.length, pins, compared, weights),
      };
      span.setAttribute("looktag.house.looks", looks.length);
      span.setAttribute("looktag.house.collections", grouped.length);
      span.setAttribute("looktag.house.scouted", label.scouted);
      const page: FashionLabelPage = {
        ...ranked,
        collection: looks,
        collections: grouped,
        lines: collections,
        styles,
      };
      return page;
    },
    { attributes: { "rpc.method": "getFashionLabel" } },
  );
}

export async function readFashionCollection(sql: Sql, data: { labelId: string; collectionId: string }) {
  return withSpan(
    "looktag.collections.get",
    async (span) => {
      span.setAttribute("looktag.house.id", data.labelId);
      span.setAttribute("looktag.collection.id", data.collectionId);
      if (!(await housesOpen(sql))) {
        span.setAttribute("looktag.houses.enabled", false);
        return null;
      }
      const labels = await sql<LabelRow>`
        select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src
        from fashion_labels
        where id = ${data.labelId}
        limit 1
      `;
      const label = labels[0] ? (await withHouseCounts(sql, [parseLabel(labels[0])]))[0] : null;
      if (!label || label.status !== "approved") {
        span.setAttribute("looktag.collection.found", false);
        return null;
      }
      const rows = await sql<CollectionRow>`
        select id, label_id, name, slug, caption, season, moods_json, sort_order, created_at
        from fashion_collections
        where label_id = ${data.labelId}
          and (id = ${data.collectionId} or slug = ${data.collectionId})
        limit 1
      `;
      const collection = rows[0] ? parseCollection(rows[0]) : null;
      span.setAttribute("looktag.collection.found", Boolean(collection));
      if (!collection) return null;
      span.setAttribute("looktag.collection.slug", collection.slug);
      const lookRows = await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
               created_at, updated_at, collection_id, gallery_json
        from looks
        where published = true and collection_id = ${collection.id}
        order by created_at desc
      `;
      const settingsForLooks = await readPublicSettings(sql);
      const looks = filterPublicLooks(lookRows.map(parseLook), settingsForLooks.seedContentEnabled);
      const styles = (await listStylesForLabel(sql, data.labelId)).filter(
        (style) => style.collectionId === collection.id,
      );
      const pins = looks.reduce((sum, look) => sum + look.tags.length, 0);
      const compared = looks.reduce((sum, look) => sum + lookStats(look).comparedCount, 0);
      span.setAttribute("looktag.collection.looks", looks.length);
      const page: FashionCollectionPage = { label, collection, looks, styles, pins, compared };
      return page;
    },
    { attributes: { "rpc.method": "getFashionCollection" } },
  );
}

export async function readFashionStyles(sql: Sql) {
  return withSpan("looktag.styles.list", async (span) => {
    if (!(await housesOpen(sql))) {
      span.setAttribute("looktag.houses.enabled", false);
      return [] as FashionStyle[];
    }
    const styles = await listPublicStyles(sql);
    span.setAttribute("looktag.styles.count", styles.length);
    return styles;
  });
}

export async function readRankedLabels(sql: Sql) {
  return withSpan("looktag.houses.rank", async (span) => {
    if (!(await housesOpen(sql))) {
      span.setAttribute("looktag.houses.enabled", false);
      return [] as RankedLabel[];
    }
    const labels = await sql<LabelRow>`
      select id, name, handle, bio, city, moods_json, scouted, created_at, status, owner_user_id, website, cover_src
      from fashion_labels
    `;
    const lookRows = await sql<LookRow>`
      select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
             created_at, updated_at, collection_id, gallery_json
      from looks
      where published = true and user_id <> ${EDITORIAL_USER_ID} and user_id not like 'seed-%'
    `;
    const settings = await readPublicSettings(sql);
    const ranked = rankLabels(
      labels.map(parseLabel).filter((label) => label.status === "approved"),
      filterPublicLooks(lookRows.map(parseLook), settings.seedContentEnabled),
      rankWeights(settings),
    );
    const countedLabels = await withHouseCounts(sql, ranked.map((item) => item.label));
    const counted = new Map(countedLabels.map((label) => [label.id, label]));
    span.setAttribute("looktag.houses.rank.count", ranked.length);
    return ranked.map((item) => ({ ...item, label: counted.get(item.label.id)! }));
  });
}
