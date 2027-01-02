# Looktag Search + tagging, and removing moods (product spec)

Status: v3, updated with Yash's decisions of 2027-01-01 (see §5) and look card D (Yash, 2027-01-02, see §1.6). Previous versions kept as `search-and-tagging-spec.v1.md` and `search-and-tagging-spec.v2-pre-card-d.md`. Previous version kept as `search-and-tagging-spec.v1.md`. Product level only, no code, nothing filed, no locked doc edited.
Grounded in `origin/main` at `9c43aff` (PR #348 merge, 2026-12-31), read through `git archive` into `/workspace/issues-search/src-main` so the local checkout and its amended locked docs were not touched. Locked docs read from `/workspace/looktag-main/.superdesign/`.
Request (Yash, Jan 1 2027): Search must be super intuitive; remove "moods" altogether on native AND web; the tagging/algorithm behind search is important.

Hard rules kept throughout: zero prices anywhere (never rank, filter, display or suggest by price); one filled primary per view; 44px tap targets; reviews at 390, 834, 1194, 1440; no follower counts; Echo is "More like this"; guests can browse and search, gated actions need sign-in.

---

## 0. What exists today (code findings)

| Area | Finding |
|---|---|
| Shopper search | **None.** No `/search` route, no search API (`src/routes/api/v1/*` has looks, houses, saves, follows, echo, parse-link, reports, blocks, insights). Native tabs are Home, Houses, Create, You (`apps/native/app/(tabs)`), with no Search screen. The only "search" in code is the Create piece shop-link lookup (`searchPayload`, `suggestPieces`) and Admin browse (`src/lib/admin/browse.ts`). |
| Native Search mockup | `05-search.png`: field with `coat` + clear + `Cancel`; **Looks** 2-col grid, then **Houses** and **Creators** rows. Results only: no pre-search, typing, tabs, Pieces, photo search or empty state. The Creators row shows "6 looks" (a look count, not followers). |
| Mood list | `src/lib/looks/moods.ts`: `MOODS` = tailored, evening, knit, coastal. Seed data also uses **street**, which is not in `MOODS`. |
| Mood storage | `looks.moods_json` (0002), `fashion_labels.moods_json` (0004), `fashion_collections.moods_json` (0006, Lines). Copied by seed migrations 0012/0013. Exposed in `packages/shared/src/looks-api.ts` and `houses-api.ts`. |
| Piece data | `ProductTag` (pins, `tags_json`): name, brand, url, retailerId, offers, wornUrl, styleId, fitNote. No category, colour or material fields. `tag.offers` carry a `price` string internally, so search must never read offers. |
| House / Style | Houses = `fashion_labels` (status pending/approved/rejected/disabled/hold). Lines = `fashion_collections` (has `season`). Styles = `fashion_styles` (name, description). Pins can link a Style (`styleId`). |
| Vision | `src/lib/ai/suggest-vision.ts` `readLookPhoto`: returns up to 3 worn pieces with name, brand guess, x/y, and a 3 to 5 token query (brand, colour, garment noun), plus a local-language query for non-English countries. `suggestPieces` is **sign-in only** with a per-user AI quota. |
| parse-link | `POST /api/v1/looks/parse-link`: signed-in creators/admins; returns title, brand, canonicalUrl, retailerDomain; strips prices. No colour/material. |
| Echo score | `src/lib/echo/score.ts`: piece 40 each (max 80), brand+category 15 (max 30), brand only 5, House 20, **mood 20 × Jaccard**, creator 4, visual 25 (embeddings, no-op today). Floor 12, max 3 per creator in top 12. `CATEGORY_KEYWORDS` already maps piece names to 11 garment categories (knitwear, outerwear, tailoring, denim, trousers, dress, skirt, shirt, shoes, bag, accessory). "Same mood · evening" label and "mood" in the "Matched on…" line. |
| Home ranking | `src/lib/home/engagement.ts`: `savesTune` and `becauseYouSaved` match on **shared moods**; `forYouOrder` in `src/lib/home/echo.ts` = show less, saves tune, Fresh first. Admin "Mood runs" (`feedRuns`, `parseMoodRun`). |
| Houses/likings | `src/lib/labels/model.ts` `likingsFromLooks`, `moodOverlap`, `labelMatchScore`, `suggestLooks`, `looksForYou` rank by mood overlap. No non-test callers found on main, so likely legacy. |
| Create UI | Mood chips in `src/components/looks/look-editor.tsx` (~1126) sit in the desktop studio branch, which is unreachable because `const phone = true` (line 181, since 2026-09-26). Phone Create shows no moods. |
| Admin | `/admin/claims` has a Moods checkbox group; claims admin/batch/owner services store moods. `/admin/look` mood chips are a design-system demo only. Admin browse matches Houses on moods. `scripts/claim-create.mjs` accepts `--moods`. |
| SEO | `share-meta.ts`, `look-plate.tsx`, `wide-look.tsx`, `houses_.$labelId.tsx` put moods into JSON-LD `categories`. |
| Visibility filters | Public reads apply `seedContentSqlClauses` (seed-content flag, #275) and the `user_blocks` filter (#329). Houses are public only when `status = 'approved'`. |
| Signals for personalization | `look_saves`, `creator_follows`, `house_follows` (0018), `shop_clicks`, `look_views` (0031), `look_piece_daily_stats` (0025). |
| Analytics | `ANALYTICS_EVENTS` has no search events and no mood events. |

---

## 1. Search UX flows and states

### 1.1 Entry points

| Surface | Entry | Note |
|---|---|---|
| Native | Search icon, top right of the Home and Houses masthead (as in the redesign spec) | Opens Search as a pushed screen with the field focused. |
| Web phone (< 768) | Round search icon button in the phone header's right slot on Looks and Houses | Not a fifth tab; tab bar stays Looks · Houses · Create · You. |
| Web tablet/desktop (≥ 768) | A 44px round search **icon button** at the right end of the top bar, opening `/search` | **Decided (Yash, 2027-01-01):** header search icon. G7 amendment proposed accordingly: one search icon allowed, no always-visible search field (see §4.4). |
| Deep link | `/search?q=…&tab=…&f=…` on web; universal link on native | Shareable, Back-safe. |

### 1.2 States

| State | What the shopper sees | Behaviour |
|---|---|---|
| **Pre-search** (field empty) | 1) **Recent** searches (last 8, each removable, "Clear" at the row end). 2) **Trending in <country>**: a short horizontal strip of looks with the most saves + shop taps in the last 7 days from viewers in the shopper's country (country from request geo, falling back to locale region). Country name in English, e.g. "Trending in Germany", "Trending in United States". 3) **Trending worldwide**: the same strip across all countries. Looks in both Trending strips use the plain look card D (§1.6). 4) **Browse by style**: up to 8 shortcut tiles built from the new tags (e.g. Knitwear, Tailoring, Evening, Street, Linen, Denim), each a tag with enough public looks behind it. | Guests: Recent is stored on the device only. Signed-in: Recent syncs to the account. No mood words anywhere. **Country threshold:** the country strip shows only if that country has at least **12 distinct public looks** with at least **20 combined saves + shop taps** in the last 7 days, from at least **5 distinct viewers**; otherwise the country strip hides and only "Trending worldwide" shows. If the country can't be determined, or the country's trending set overlaps worldwide by 80% or more, the country strip also hides. Worldwide needs no threshold beyond having looks; if it is empty, the Trending strips hide and style shortcuts remain. Seed looks follow the seed-content flag. |
| **Typing** (1+ chars) | Instant suggestions after ~150 ms debounce, grouped: **Looks/Pieces tags** ("black coat", "linen"), **Creators** (@handle, name), **Houses**, **Styles**. Max 3 per group, 8 total. Matched text in medium weight. | Tapping a suggestion runs it (tag/text) or opens the entity (creator, House, Style). Keyboard "Search" runs the raw query. Typo-tolerant (see §3). |
| **Results** | Tabs: **All · Looks · Pieces · Houses · Creators**. All = top 4 Looks (2-col, plain look card D, no feature), then up to 3 Pieces rows, 2 Houses rows, 2 Creators rows, each with "See all". Looks tab = grid of look card D, with the feature cadence once the grid has one full cycle (§1.6). Pieces tab = rows: piece crop thumb, piece name, brand · retailer name, parent look title (no price). Houses/Creators = rows as in the mockup. | Tabs are text tabs with underline (selection controls), horizontally scrollable on 390. Counts may show per section as today; never follower counts. |
| **Refinement chips** | Under the tabs: up to 6 chips derived from tags present in the current results (e.g. Black, Wool, Long, Evening, Tailored). Pill chips (Jan 1 button system). Tap toggles; selected chip shows a check and an ink outline on #F4F4F4. | Chips are filters, never prices, never "moods". Max 3 active. Chips never become the filled primary. |
| **Search by photo** | A camera/photo icon inside the right end of the search field. Pick from library or take a photo, optionally tap a garment to focus it. Results = Pieces first (visually similar pinned pieces), then Looks (plain look card D). | Reuses `readLookPhoto` to name the garments, then matches against piece tags + look tags. Photo is processed and not stored. **Signed-in only (decided 2027-01-01):** the camera icon is visible to everyone; a guest tapping it opens the existing account sheet (same pattern as Save), and after sign-in photo search resumes. Per-account daily limit as for Create vision. |
| **No results** | One calm line: "No looks for 'xyz' yet." Then "Did you mean …?" if a close spelling exists, then the Browse by style shortcuts and Trending strip (plain look card D). | Never a dead end, never a mood wall. |
| **Typo** | Results for the corrected query (plain look card D) with a quiet line "Showing results for **coat**. Search instead for *cot*." | Correction only when the original has weak results. |
| **Loading / error** | Skeleton tiles in the grid shape; error: "Search isn't available right now." + ghost **Try again**. | Keeps the query. |

### 1.3 Guest behaviour, Back, viewports

- **Guests** can open Search, type, browse every tab, use refinement chips and open results. Saving, following, and photo search ask for sign-in through the existing account sheet and resume afterwards. Guests get full text search.
- **Back / scroll restore:** opening a result and pressing Back returns to the same query, tab, chips and scroll position (extends the #94 Back rule and `scroll-restore`). Web keeps state in the URL; native keeps it in the screen stack. `Cancel` returns to the screen Search was opened from.
- **Keyboard:** field focused on open; results reachable by Tab with a visible focus ring; Esc/`Cancel` closes.

| Viewport | Layout |
|---|---|
| 390 | Full-screen Search; Looks 2-col; tabs scroll horizontally; chips one scrollable row. |
| 834 | Looks 3-col; Pieces 2-col rows; suggestions in a panel under the field. |
| 1194 | Looks 3 or 4-col; Houses/Creators rows two-up. |
| 1440 | Looks 4-col (1280px max content); suggestions panel max 640px wide, centred under the field. |

### 1.4 Teammate suggestions: keep or cut

| Suggestion | Call | Why |
|---|---|---|
| Recent searches | **Keep** | Fastest repeat path; device-only for guests. |
| "Trending in Berlin" | **Keep both, by country and worldwide (decided 2027-01-01)** | "Trending in <viewer's country>" plus "Trending worldwide". Country, not city, because country comes reliably from request geo/locale; the country strip hides when data is thin. |
| Style shortcuts | **Keep**, built from new tags | Gives a browsable start without moods. |
| Search by photo reusing Create vision | **Keep**, phase 3 | Strong "intuitive" win; vision already names garments and colours. Needs cost/abuse limits. Signed-in only (decided 2027-01-01). |
| Tabs All / Looks / Houses / Creators / Pieces | **Keep all five** | Pieces matter because shoppers often look for one garment. |
| No-results state | **Keep** | Required for "super intuitive". |
| New pill/round system | **Keep (updated 2027-01-01)** | Yash locked a new button system on Jan 1 for app and web (`/workspace/native-app-redesign/buttons/BUTTONS.md`): full-pill 44pt text buttons (#111111 primary, #F4F4F4 secondary, text tertiary), round 44pt icon buttons, r12 containers. Search uses it: a pill search field, round icon buttons (search, camera, clear, back), and pill refinement chips. Result tiles and sheets stay r12 containers. |

### 1.5 Button system (Jan 1 2027, `/workspace/native-app-redesign/buttons/BUTTONS.md`)
- Text buttons: full pill, 44pt, radius 22. Primary #111111 with white label, secondary #F4F4F4 with #111111 label, tertiary text only.
- Icon buttons (search, camera, clear, back, close): 44×44 full circles.
- Search field: pill. Refinement chips, style shortcut chips and tag chips: pills.
- Containers (result tiles, rows, sheets, suggestion panels): r12.
- Results tabs All / Looks / Pieces / Houses / Creators: underline text tabs, like For you | Following.
- One filled primary per view: Search screens have none by default; the account sheet keeps its single filled **Sign in**.

### 1.6 Look card D (Yash, 2027-01-02: "D, numbers + serif titles", everywhere)
Source: LOOK-CARD-D.md and "Look card (D)" in buttons/BUTTONS.md under /workspace/native-app-redesign/.

- **Card:** 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline, no shadow. Below it a 2-digit catalogue index ("01") in Figtree 11pt medium, #666666; the full title in Playfair Display regular 16pt with balanced wrap, never truncated; the @handle where creators mix (Search does). Rows align at the top.
- **Numbering:** the look's position in the current grid, restarting at 01 for each grid, tab or section.
- **Where in Search:** the Looks tab grid; the All tab Looks section; photo-search "Looks with similar pieces"; typo-correction results; pre-search **Trending in <country>** and **Trending worldwide** strips; the no-results Trending strip.
- **Feature cadence (Looks tab grid only):** two full regular rows, then one feature block, only once the grid has one full cycle.

| Breakpoint | Columns | Cycle | Features at | Feature block |
|---|---|---|---|---|
| Phone | 2 | 5 | 05, 10, 15 | feature full width, 4:5 photo |
| Tablet | 3 | 9 | 07, 16, 25 | feature spans 2 columns × 2 rows, 2 cards stacked beside it |
| Desktop | 4 | 13 | 09, 22, 35 | feature spans 2 columns × 2 rows, 2×2 block of 4 cards beside it |

  A shorter grid uses plain D cards. Example: 6 Looks results show feature 05 on phone, and plain D cards on tablet and desktop.
- **Plain D, no feature:** All tab Looks section, photo results, typo results, Trending strips (short sections and strips).
- **Still holds:** zero prices, no follower counts, no "cheapest", no moods.

---

## 2. Tagging model replacing moods

### 2.1 Principles
- **Controlled vocabulary** per facet, with synonyms (incl. German and US/UK variants). Free text stays only in title, caption, piece name and brand, and is searched as text.
- **Tags are for matching, not decoration.** No tag chips on look tiles or look pages (locked "no mood pills" spirit stays).
- **Create stays light:** no new required fields. Creators may optionally review and edit AI tags (decided 2027-01-01, §2.7).
- **Never store or derive price bands.**

### 2.2 Facets

| Facet | Level | Source | Vocabulary (examples) |
|---|---|---|---|
| Garment type / category | Piece (rolled up to look) | AI from pin crop + piece name; existing `CATEGORY_KEYWORDS` as fallback | coat, trench, blazer, knit/sweater, cardigan, shirt, tee, trousers, jeans, skirt, dress, shoes, boots, bag, scarf, jewellery… mapped to the 11 Echo categories |
| Colour | Piece + look (dominant palette) | AI from photo/pin crop | black, white, ivory, cream, beige, camel, brown, grey, navy, blue, green, olive, red, burgundy, pink, yellow, orange, purple, metallic, multicolour |
| Material | Piece | AI (medium confidence), link title keywords | wool, cashmere, knit, linen, cotton, denim, leather, suede, silk, satin, velvet, tweed |
| Pattern | Piece | AI | solid, striped, checked, floral, animal, polka dot, colour-block |
| Fit / silhouette | Piece | AI (low-medium), creator fit note as hint | oversized, fitted, cropped, long, wide-leg, straight, A-line |
| Style / aesthetic | Look | AI from whole look + piece tags; admin can set | minimal, tailored, street, romantic, coastal/resort, vintage, sporty, boho, festive |
| Occasion | Look | AI + admin | everyday, work, evening, wedding guest, vacation, festive |
| Season | Look | AI + Line `season` | spring, summer, autumn/fall, winter |
| House | Look / piece | Existing data (linked Style → House, House looks) | House id/name |
| Style (House Style) | Piece | Existing `styleId` | Style id/name |
| Retailer | Piece | Existing `retailerId` / link domain | retailer name/domain |
| Brand | Piece | Creator-entered, vision guess, parse-link brand | free text, normalized |
| Creator | Look | Existing | handle/name |

### 2.3 Who tags what

| Source | Tags | Rule |
|---|---|---|
| AI auto-tag (on publish, and backfill) | garment type, colour, pattern, material, fit, style, occasion, season | Store confidence 0–1. **≥ 0.75** used for matching and chips; **0.5–0.75** used for matching at lower weight, queued for admin review; **< 0.5** stored but ignored. |
| Creator-entered | piece name, brand, shop link, optional Link a Style, fit note | Unchanged. Creator text is never overwritten (locked Create rule). |
| Creator-reviewed | style, occasion, season (look); garment type, colour, material, pattern (piece) | Optional. AI tags first; creator can remove or add from the vocabulary. A tag the creator keeps or adds counts as confirmed, confidence 1.0 (§2.7). |
| Link parsing | brand, retailer, garment words from product title | Only fills empty tag slots; never overwrites creator text. |
| Admin | any facet | Add, remove, lock a tag; locked tags survive re-tagging and creator edits (admin lock wins). |

### 2.4 Look-level vs piece-level
- Piece tags describe one pinned garment. Look tags = union of its piece tags + whole-photo AI tags (palette, style, occasion, season).
- A query naming a garment ("black coat") prefers looks where **one piece** carries both tags.

### 2.5 Admin review and correction
- New Admin section **Tags** (or a panel in the existing look admin): list looks filtered by "low confidence", "untagged", "recently published", "creator-edited"; show photo + pins with tags grouped by facet, source and confidence; admin adds/removes/locks tags. Admin lock wins over creator edits.
- Admin claims: replace the Moods checkbox group with nothing required; AI tags the claim look after creation, admin can correct in Tags.

### 2.6 Storage (product level)
- A vocabulary list (facet, tag id, label, synonyms incl. de/US/UK).
- A tag assignment record: target (look or piece), tag, source (ai / link / creator / admin / mood-migration), creator-confirmed flag, creator-removed flag, confidence, locked flag, timestamps.
- Search reads a per-look search document built from these records plus text fields; rebuilt on publish, edit (including creator tag edits), admin correction, House status change.
- `moods_json` columns stay untouched until the final drop phase.

### 2.7 Creator tag review and editing (decided 2027-01-01)

**Where: the Details step (step 5), not Ready.** Details already holds the look's optional text (title, caption) and the photo strip, so an optional **Tags** block fits there without adding a step. Ready stays a clean final preview with the 50/50 **Save draft** + **Publish** pair; adding editing there would crowd the last step and compete with those two CTAs. Piece-level tags are edited in the same Details block, grouped per piece, so the piece card (step 4) stays about name, link, brand and Link a Style. **Edit look** shows the same Tags block.

| Rule | Detail |
|---|---|
| Optional | Never required. Collapsed by default to a quiet row "Tags · 5 suggested" with a tertiary **Review**; expanding shows the chips. Skipping changes nothing. |
| Look-level facets creators can edit | Style, occasion, season. |
| Piece-level facets creators can edit | Garment type, colour, material, pattern (per pinned piece). |
| Not editable by creators | House, Style link, retailer, brand, creator (these come from data), and fit (AI only in v1). |
| Vocabulary only | No free text. **Add tag** opens a type-ahead that only offers vocabulary entries for the editable facets of that level. |
| AI tags | Shown as pill chips marked quietly "Suggested". Each chip has a remove × (44pt hit area). Keeping a suggested chip, or publishing without touching it, counts as accepted but not confirmed (still weighted by its AI confidence); removing it records a creator rejection so re-tagging won't bring it back. |
| Confirming | A creator-added tag, or a suggested tag the creator taps to confirm, is **confirmed**: confidence 1.0. |
| Limits | Look: max 3 style, 2 occasion, 1 season. Piece: 1 garment type, max 2 colours, 2 materials, 1 pattern. |
| Admin lock | A locked tag shows without a remove × and can't be changed by the creator. Admin corrections override creator edits. |
| Guests | Can review and edit tags locally in the draft. Saving the draft or publishing needs an account, exactly like **Save draft** today (C9 account sheet); edits are kept and resume after sign-in. |
| Display | Tags are visible only to the look's owner in Create/Edit and to admins. No tag chips on public look tiles or look pages. |
| Shape | Pill chips, pill type-ahead field, per the Jan 1 button system. No prices. |

---

## 3. Ranking and matching

### 3.1 Pipeline
1. **Normalize:** lowercase, trim, strip accents, collapse spaces, singularize simple plurals.
2. **Parse into facets:** match tokens and phrases against the vocabulary + synonyms ("schwarzer mantel" → colour black + garment coat; "trousers"/"pants"; "jumper"/"sweater"; "colour"/"color"). Leftover tokens are free text; tokens starting with @ are creator handles.
3. **Candidate retrieval:** looks/pieces matching any facet or text token; creators/Houses/Styles by name/handle prefix and fuzzy match.
4. **Score, filter, diversify, return** grouped by tab.

### 3.2 Weights (starting values, tunable in admin later)

| Signal | Weight |
|---|---|
| Exact piece garment type match | 40 |
| Colour on the same piece | 20 |
| Material / pattern / fit on the same piece | 12 each |
| Look-level style / occasion / season | 15 each |
| Brand exact | 25 |
| House or Style name | 25 |
| Retailer name | 10 |
| Title / caption / piece-name text match | 10 per token (max 30) |
| Creator name/handle | exact match pins creator row to top of Creators |
| Visual similarity (photo search) | up to 40 |
| Migrated mood tag (low trust) | half of its facet weight until AI re-tag confirms |
| Creator-confirmed tag | confidence 1.0: full facet weight |
| Creator-removed AI tag | excluded from matching |

- **All query facets matched** beats partial matches (coverage multiplier).
- **Confidence multiplier:** each tag match is multiplied by its confidence (creator-confirmed or admin = 1.0; AI uses its stored confidence; mood-migration 0.6). Admin-locked tags count as 1.0.
- **Typo tolerance:** edit distance 1 for tokens of 4–6 letters, 2 for 7+; prefix match while typing.
- **Synonyms:** English + German basics (Mantel, Jacke, Strick, Kleid, Hose, Rock, Schuhe, Tasche; Farben), US/UK (pants/trousers, sweater/jumper, fall/autumn, sneakers/trainers), Indian occasion words (saree/sari, lehenga, kurta) for festivewear.

### 3.3 Blending, freshness, quality
- Text/tag score is primary. Photo search: visual 60% + tag 40%.
- Freshness: small boost (max +5) for looks under 30 days, never above an exact match.
- Quality: looks with at least one shoppable pin rank above looks with none for Pieces queries.
- **Filters always applied:** seed-content flag (#275), viewer block filter (#329), removed/reported content, unpublished looks and drafts, Houses not `approved` (disabled/pending/hold/declined never appear, and their names never leak through Style links).

### 3.4 Personalization (tiebreak only)
- Signed-in only. Uses Home v2 signals: pins, shop taps, saves, follows (creators, Houses). Builds a tag profile.
- Applied only to reorder results whose base scores are within 5% of each other. Never pulls in a result that doesn't match the query. Guests get no personalization.
- "Show less" mutes push matching looks down, as on Home.

### 3.5 Diversity
- Looks: max 3 per creator and max 3 per House in any window of 12 results (mirrors Echo's 3-per-creator rule), unless the query is that creator or House.
- All tab: each section shows distinct entities.

### 3.6 No price ranking
Search never reads `price`, `offers`, or currency; no price sort, filter, range or "cheapest" wording. Piece rows show piece name, brand, retailer name only.

### 3.7 Worked examples
**"black wool coat"** → facets: colour black, material wool, garment coat. Look A has a pin "Wool coat" tagged coat + black + wool → 40 + 20 + 12 = 72, full coverage. Look B titled "Black Coat" with pin tagged coat + black → 40 + 20 + 10 = 70. Look C "Camel coat" → 40, partial. Order A, B, C. Two signed-in saves of wool looks can swap A/B only if within 5%.

**"Mantel"** (German) → synonym of coat → same as "coat". **"pants"** → trousers. **"cot"** → typo of coat → "Showing results for coat". **"@teaaslanishvili"** → creator storefront row first. **"Atelier Nord"** → House row first, then looks linked to its Styles.

---

## 4. Moods removal plan (phased, web + native)

### 4.1 Every mood use and its replacement

| Where | Today | Replacement |
|---|---|---|
| `src/lib/looks/moods.ts` (+ test) | MOODS list, filter, label | Delete after consumers move; vocabulary lives in the tag model. |
| `looks.moods_json`, `fashion_labels.moods_json`, `fashion_collections.moods_json` | Stored moods | Migrate (4.2), stop writing, drop in final phase. |
| `looks-shared.ts`, `public-read.ts`, `looks.ts`, `look-gallery.ts`, `claims*`, `houses.ts`, `labels-*` | Read/write moods_json | Read tags instead; keep reading moods only during transition. |
| `packages/shared` looks/houses API | `moods` fields | Keep field for old native builds but return `[]`; remove in a later API version. |
| Echo `moodScorer` (weight 20) | Shared moods Jaccard, "Same mood · evening" | **Tag similarity** scorer, same max weight 20: overlap of style + occasion + garment categories + dominant colours. Label "Similar style" (never "mood"). |
| Echo copy `echo-page.tsx` | "share pieces, a House, or a close mood"; "or a close mood meet the match bar" | "share pieces, a House, or a similar style". |
| `pageWhyThese` | can print "mood" | prints "style". |
| Home `savesTune`, `becauseYouSaved` | Shared moods with saves | Shared look tags (style, occasion, garment categories) with saves. |
| Home "Mood runs" (`feedRuns`, `parseMoodRun`, `moodRunState`, `RunPlate` in `echo-home.tsx` / `wide-home.tsx`, admin feed) | Curated runs of 5–6 looks in For you | **Removed entirely (decided 2027-01-01)**, from Home and from admin. The Home slot a run used goes back to the normal feed order (a normal look tile). Remove the `feedRuns` admin row, run settings, stored run data (after export/backup), and run code. |
| `labels/model.ts` likings/moodOverlap | Mood overlap ranking (legacy, unused) | Delete, or switch to tag overlap if revived. |
| Create `look-editor.tsx` mood chips | Dead desktop branch | Delete. |
| `/admin/claims` Moods checkboxes | Admin picks moods | Remove; AI tags after creation. |
| `/admin/look` demo chips | Demo only | Remove demo chips. |
| Admin browse `houseMatches` | Matches moods | Match House name/city/bio + House tags. |
| House application (`house.tsx`, labels-owner/application) | passes moods through; copy "No moods." | Stop sending; copy becomes "First-time house: name, city, about." |
| SEO JSON-LD `categories` | moods | Look/House style + garment tags. |
| Seed data `looks/seed.ts`, `labels/seed.ts` | mood arrays incl. "street" | Seed tags from mapping + AI backfill. |
| `scripts/claim-create.mjs` `--moods` | CLI option | Replace with `--tags` or drop. |
| Analytics | none | Add `search_opened`, `search_performed` (query length, tab, result count, had_results, source: typed/recent/shortcut/photo), `search_result_opened` (type, position), `search_photo_used`, `search_photo_guest_gate`, `search_no_results`, `creator_tags_reviewed`, `creator_tag_removed`, `creator_tag_added`. No raw query text unless consent allows. |

### 4.2 Data migration
1. Add tag storage and vocabulary (no behaviour change).
2. **Map old moods** where sensible: tailored → style: tailored (+ category tailoring as hint); evening → occasion: evening; knit → category: knitwear (+ material knit); coastal → style: coastal/resort; street → style: street. Mark source `mood-migration`, confidence 0.6.
3. **AI backfill** every published look and its pins from photos and pin crops; AI tags override migration tags when confident.
4. House/Line moods → aggregate of their looks' style tags (admin can edit).
5. Verify coverage (share of public looks with ≥ 1 confident tag).
6. Switch Echo/Home/search to tags behind a flag.
7. Stop writing moods; later drop `moods_json` columns and API fields.

### 4.3 Phases

| Phase | Scope | Acceptance criteria | Test plan |
|---|---|---|---|
| **0. Tag foundation** | Vocabulary, tag storage, AI tagger on publish, admin Tags review, backfill + mood mapping | Every new publish gets tags within minutes; admin can correct and lock; no shopper UI change; no prices in tag data | Unit tests for vocabulary/synonyms; backfill dry run report; admin review at 1440; check `tag.offers` never read |
| **1. Echo + Home off moods** | Tag similarity in Echo; saves tune / Because you saved on tags; **remove Mood runs** from Home and admin (their slots return to normal feed order); Echo copy | Echo results comparable or better on a fixed sample; no "mood" string visible anywhere; no runs in For you and no Mood runs row in `/admin/feed`; feed density rules still hold; seed/block/disabled-House filters unchanged | `echo` tests; compare Echo output before/after for 20 looks; Home For you checks; grep for "mood" in UI strings |
| **2. Search v1 (web + native)** | Header search icon entry points, pre-search (recent, Trending in country + worldwide, style shortcuts), typing, results tabs, pill chips, typo/no-results, Back restore, guest text search | Results for §3.7 examples as specified; guests can search; no prices, no follower counts; 44px targets; one filled primary | E2E at 390, 834, 1194, 1440 + native 390; keyboard pass; Back/scroll restore; seed flag off hides seed looks |
| **2b. Creator tag review** | Optional Tags block on Create Details and Edit look; creator edits weighted 1.0; admin lock wins | Tags never block publish; vocabulary-only; limits enforced; locked tags not removable; guest edits kept through the account sheet | Create/Edit E2E at 390, 834, 1194, 1440; guest save → sign-in → resume; admin lock vs creator edit |
| **3. Search by photo** | Camera icon in search field, Pieces-first results, signed-in only | Photo of a coat returns coat pieces first; photo not stored; limits enforced; guest camera tap opens the account sheet and resumes after sign-in | Photo fixtures; quota/limit tests; guest gate test |
| **4. Remove moods fully (web + native)** | Delete mood UI, admin checkboxes, Mood runs leftovers, code, API field, then drop columns | Zero "mood" in UI, admin, API responses; rollback possible until columns drop | Full test suite; grep; API contract tests; native old-build compatibility |

**Feature flag / rollback:** `tags_ranking` switches Echo/Home between moods and tags; `search_enabled` hides search entry points. `moods_json` is kept (still written in phases 0–3) so rollback is a flag flip. Columns drop only after a stable period and Yash's OK.

### 4.4 Locked-doc rules that would need amending (only with Yash's explicit OK)
- **HOME-ACCEPTANCE.md:** lead line "Guests don't pick moods"; "No mood pills…" bullet; "Echo pull" ranking line (older "shared moods first" text); "More like" mood strip bullet; "Cold start… not mood picker wall"; the 2026-12-23 amendment text "shared moods".
- **FEED-ENGAGEMENT-ACCEPTANCE.md (Mood runs removed entirely):**
  - §2 slot definition and tile/row modules: delete "a mood run" from the slot types and row modules.
  - FC2: delete "mood run tiles".
  - §5 Feature 4 "Mood runs": **delete MR1–MR9** and its Must-not-add list.
  - AF2: `/admin/feed` goes from seven rows to six; remove "Mood runs". AF5: remove the Mood runs confirm copy row. Delete §8.4 "Mood runs".
  - Interleave: DEFAULT_INTERLEAVE "24 Run", the §8.8 preview table row "24 **Mood run**", P4 precedence item 3 "Mood run" (renumber), the admin cadence table rows "Mood run frequency" and "Mood run size", and the line 270 summary.
  - Frame lists: "Feature 4: Mood runs (4)" and the desktop AF-D frames that show run settings.
  - Q13 (shopper-facing run label): delete. Q26 and Q27: restate precedence and defaults without Mood run.
  - R3 describes chips as radius-12 squares; align with the Jan 1 pill chips if Yash wants it recorded.
- **RESPONSIVE-ACCEPTANCE.md:**
  - G7: allow one round search icon at the right end of the top bar; still no always-visible search field, no Admin item.
  - §1.7 Global MUST NOT ADD: allow the header search icon and the `/search` page; remove "mood pills" wording only as a ban that stays (keep banning mood pills).
  - Home "Must not add": allow search entry; keep mood pills banned.
  - H16 (no mood-chip wall); Look + Shop "Must not add" (mood pills).
  - **C1, C10:** add the optional Tags block to step 5 Look details and to Edit look.
  - **C9:** guest tag edits are kept locally; saving or publishing opens the account sheet and resumes.
  - **C12** and Create "Must not add": keep "no mood pills", and state that owner-only tag chips in Details/Edit are allowed and are not mood pills.
  - G35a/G35b button and chip shape, if the Jan 1 button system is to be recorded in locked docs.
  - Houses HS3, HS9 and Houses "Must not add" (mood tags/pills, search); A16 ("No moods.").
- **CREATE-ACCEPTANCE.md:** Happy path step 5 "Look details — title (+ optional caption)" adds the optional Tags block; "Edit existing" adds the same block; Frames list adds Details with Tags and Edit look with Tags; Must-not-add "Mood pills…" stays, with a note that owner-only tag chips are allowed.
- **LOOK-SHOP-ACCEPTANCE.md:** Must-not-add "Mood pills / All styles on look detail".
- **YOU-ACCEPTANCE.md:** Must-not-add "Mood pills…" and "Still kill … mood pills".
- **HOUSES-ACCEPTANCE.md:** "No mood chip filter on Phase 1 Houses"; Later list "mood filters on Houses"; Must-not-add "mood pills on Houses".
- **ADMIN-ACCEPTANCE.md:** "no Rank · no mood chips"; Must-not-add "mood pills on apply"; decision "Moods out of House apply"; add the admin Tags review.
- **Look card D (Yash, 2027-01-02), added locally as *Amended 2027-01-02 (user), Look card D:*:** HOME-ACCEPTANCE (Default Home, after "No mood pills…"); HOUSES-ACCEPTANCE (Separation bullet, look card); RESPONSIVE-ACCEPTANCE G17 and H3; RESPONSIVE-PATTERN §3 grid table and Tiles bullet; design-system "Titles wrap" rule and §5 Radius. Search results Looks grids, Trending strips and no-results Trending use look card D.
- Also non-acceptance references: RESPONSIVE-PATTERN.md (no search in top bar; filters/sort/search) and design-system.md mood notes.

---

## 5. Decisions (Yash, 2027-01-01)

| # | Decision |
|---|---|
| 1 | Web search opens from a **header search icon**. G7 amendment proposed accordingly: icon allowed, no always-visible search field. |
| 2 | **Photo search is signed-in only.** Guests get text search; a guest tapping the camera opens the existing account sheet. |
| 3 | Pre-search shows **both** "Trending in <viewer's country>" (request geo/locale) and "Trending worldwide". The country strip hides when the country has too little data (threshold in §1.2). |
| 4 | **Mood runs are removed entirely**, from admin and from Home; their Home slot returns to the normal feed order. |
| 5 | **Creators can review and edit AI tags** on their own looks. AI tags first; admin correction stays and an admin lock wins. Optional, in Create Details and Edit look (§2.7). |
| — | Moods go from **web and native**. The **Jan 1 button system** applies: full-pill 44pt text buttons, round 44pt icon buttons, r12 containers, pill search field, pill chips. |

---

## 6. Design brief for Principal design

Design only. Nothing goes to engineering until Yash approves the frames. Spec reference: `/workspace/issues-search/search-and-tagging-spec.md` (v2, with Yash's decisions of 2027-01-01).

**Decisions to design to (Yash, 2027-01-01)**
- Web search opens from a **header search icon** (no always-visible search field in the header).
- **Photo search is signed-in only.** Guests get text search; a guest tapping the camera opens the existing account sheet.
- Pre-search shows **both** "Trending in <viewer's country>" and "Trending worldwide". The country strip hides when the country has too little data.
- **Mood runs are removed entirely** from Home and admin. Do not design any run module.
- **Creators can review and edit AI tags** on their own looks, optionally, in Create **Details** and in **Edit look**.
- Moods go from **web and native**.

**Visual system:** Jan 1 button system (`/workspace/native-app-redesign/buttons/BUTTONS.md`): full-pill 44pt text buttons (primary #111111 with white label, secondary #F4F4F4 with #111111 label, tertiary text only), 44×44 round icon buttons, r12 containers, **pill search field**, **pill chips**. Results tabs are underline text tabs.

**Hard rules for every frame:** zero prices anywhere; one filled primary per view (Search screens normally have none; the account sheet keeps its single filled Sign in); 44pt tap targets; no follower counts; no moods anywhere (no mood pills, no mood words, no runs); Echo stays "More like this".

**Deliverable:** PNG or JPEG frames at **390, 834, 1194 and 1440** for each web state below, plus native 390 frames for the native states. Include a contact sheet per viewport.

| # | Frame | States and content to show | Viewports |
|---|---|---|---|
| 1 | Search entry in header, native | Home and Houses masthead with the round search icon top right; wordmark centred | Native 390 |
| 2 | Search entry in header, web | Phone header with round search icon on Looks and Houses; tablet/desktop top bar with the round search icon at the right end, nav unchanged (Looks · Houses · Create · You) | 390, 834, 1194, 1440 |
| 3 | Pre-search | Pill search field (focused) with round camera icon inside its right end and Cancel/Back; **Recent** (removable rows, Clear); **Trending in <country>** strip (e.g. "Trending in Germany"); **Trending worldwide** strip; **Browse by style** shortcuts as pill chips from the new tags | 390, 834, 1194, 1440 + native 390 |
| 4 | Pre-search, country fallback | Country strip hidden, only "Trending worldwide" shown | 390, 1440 |
| 5 | Typing suggestions | Grouped suggestions: tags ("black coat", "linen"), Creators, Houses, Styles; matched text emphasised | 390, 834, 1194, 1440 + native 390 |
| 6 | Results, All tab (plain look card D) | Underline tabs **All · Looks · Pieces · Houses · Creators**; pill refinement chips under the tabs; Looks grid, then Pieces, Houses, Creators sections with "See all" | 390, 834, 1194, 1440 + native 390 |
| 7 | Results, each other tab | Looks grid (look card D, feature cadence once a full cycle fits); Pieces rows (round piece crop, piece name, brand · retailer, parent look; no price); Houses rows; Creators rows (no follower counts). One chip selected in at least one frame | 390, 834, 1194, 1440 |
| 8 | Photo search, signed-in | Photo picked, optional garment focus tap, loading, results with Pieces first then Looks | 390, 834, 1194, 1440 + native 390 |
| 9 | Guest camera tap | Guest taps camera in the search field, existing account sheet opens over Search (context line for photo search); Cancel returns to Search with the query kept | 390, 834, 1194, 1440 + native 390 |
| 10 | Typo correction | "Showing results for **coat**. Search instead for *cot*." above results | 390, 1440 |
| 11 | No results | "No looks for 'xyz' yet.", optional "Did you mean …?", style shortcuts and Trending strips | 390, 834, 1194, 1440 + native 390 |
| 12 | Loading and error | Skeleton tiles; "Search isn't available right now." with secondary pill **Try again** | 390, 1440 |
| 13 | Create Details, Tags collapsed | Step 5 Details with title, caption, photo strip, and a quiet optional row "Tags · 5 suggested" with tertiary **Review**; Continue unchanged | 390, 834, 1194, 1440 |
| 14 | Create Details, Tags expanded | Look-level pill chips for Style, Occasion, Season; per-piece groups with Garment type, Colour, Material, Pattern; AI chips marked "Suggested" with remove ×; **Add tag** pill | 390, 834, 1194, 1440 |
| 15 | Add tag type-ahead | Pill type-ahead showing vocabulary-only suggestions for that level; no free-text option; limit reached state | 390, 1440 |
| 16 | Admin-locked tag (creator view) | A locked chip shown without a remove × | 390 |
| 17 | Guest tag edit | Guest edits tags locally; Save draft / Publish opens the account sheet; edits kept | 390, 1440 |
| 18 | Edit look with Tags | Edit look showing the same Tags block; primary Save changes unchanged | 390, 834, 1194, 1440 |

Please flag any conflict with locked docs in the frames; the amendment list is in §4.4 and will only be applied with Yash's OK.
