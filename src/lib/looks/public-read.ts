import type { Sql } from "@/lib/db";
import { DEFAULT_SETTINGS, parseExtrasJson, parseSettings, SETTINGS_ID, type AppSettings } from "@/lib/settings/model";
import { parseLook, type LookRow } from "./looks-shared";

type SettingsRow = {
  signup_email: boolean;
  signup_google: boolean;
  signup_x: boolean;
  labels_enabled: boolean;
  extras_json: string | null;
};

/** Settings for a public read. A missing row uses defaults and does not insert. */
export async function readPublicSettings(sql: Sql): Promise<AppSettings> {
  const rows = await sql<SettingsRow>`
    select signup_email, signup_google, signup_x, labels_enabled, extras_json
    from looktag_settings
    where id = ${SETTINGS_ID}
    limit 1
  `;
  const row = rows[0];
  if (!row) return DEFAULT_SETTINGS;
  const extras = parseExtrasJson(row.extras_json);
  return parseSettings({
    signupEmail: Boolean(row.signup_email),
    signupGoogle: Boolean(row.signup_google),
    signupX: Boolean(row.signup_x),
    labelsEnabled: Boolean(row.labels_enabled),
    ...extras,
  });
}

/** Published looks only. This function never writes. */
export async function loadPublicLooks(sql: Sql, viewerUserId?: string | null) {
  const settings = await readPublicSettings(sql);
  const viewer = viewerUserId?.trim() || null;
  const rows = settings.labelsEnabled
    ? viewer
      ? await sql<LookRow>`
        select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
               l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.published = true
          and l.user_id not in (select blocked_user_id from user_blocks where blocker_user_id = ${viewer})
        order by l.created_at desc, l.id desc
      `
      : await sql<LookRow>`
        select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
               l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.published = true
        order by l.created_at desc, l.id desc
      `
    : viewer
      ? await sql<LookRow>`
        select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
               l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.published = true
          and l.user_id not in (select id from fashion_labels)
          and l.user_id not in (select blocked_user_id from user_blocks where blocker_user_id = ${viewer})
        order by l.created_at desc, l.id desc
      `
      : await sql<LookRow>`
        select l.id, l.user_id, l.title, l.caption, l.creator_name, p.handle as creator_handle, l.image_src, l.image_variants_json, l.moods_json, l.tags_json,
               l.created_at, l.updated_at, l.collection_id, l.crop_json, l.credit_text, l.gallery_json
        from looks l left join profiles p on p.user_id = l.user_id
        where l.published = true
          and l.user_id not in (select id from fashion_labels)
        order by l.created_at desc, l.id desc
      `;
  return rows.map(parseLook);
}
