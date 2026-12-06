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
export async function loadPublicLooks(sql: Sql) {
  const settings = await readPublicSettings(sql);
  const rows = settings.labelsEnabled
    ? await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
               created_at, updated_at, collection_id, crop_json
        from looks
        where published = true
        order by created_at desc, id desc
      `
    : await sql<LookRow>`
        select id, user_id, title, caption, creator_name, image_src, image_variants_json, moods_json, tags_json,
               created_at, updated_at, collection_id, crop_json
        from looks
        where published = true
          and user_id not in (select id from fashion_labels)
        order by created_at desc, id desc
      `;
  return rows.map(parseLook);
}
