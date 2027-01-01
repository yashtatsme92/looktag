# You + auth — Product acceptance (USER LOCKED)

**Status:** USER LOCKED · 2026-09-26 · after Product PASS WITH GAPS · **Saved layout: 2-col Phase 1 locked** · **Auth sheet USER LOCKED 2026-11-02** (Google on primary surface — Product CLEAR PASS; Yash lock via Grok Bot)  
**Creative lead:** **Saved wardrobe**  
**Phone-first** · Playfair Display + Figtree · Ink grey-only · no prices

## Locked context
Home Echo · Look+Shop · Create (Pin on the plate + Find pieces) USER LOCKED.  
Tabs: **Looks · Create · You** *(amended 2026-10-02: **Looks · Houses · Create · You**; three items when Admin switches Houses off)*. Houses / Rank / Scouted are not sections of You. Creators not a You section.

## Creative
You is look-forward **Saved** — **2-col Phase 1 locked** (equal columns · gutter 12/16px · large full-bleed tiles), not a settings dump or Instagram micro/stamp grid.  
Auth = **one shared bottom account sheet** (Create Publish / Save draft DNA). Never a full-page login as the You home.

## Guest vs signed-in

### Guest taps You
- Land **You · Saved (guest empty)**: Playfair title + Figtree body (“Save looks while you browse”) · primary **Sign in** → account sheet · no fake saved grid
- Drafts: hidden or locked row → same sheet (“Sign in to see drafts”)
- Profile: Sign in primary only
- Home / Look / Create craft still work; only gated actions request auth

### Signed-in You
- Default **Saved** — **2-col** large look tiles · scarce Playfair overlay optional · hangtag Save · tap → look detail
- **Drafts** — Create drafts → edit (Save changes)
- **Profile** — avatar/name scarce · **Sign out** ghost/danger-quiet

### Gated actions (shared)
Publish · Save draft · Save look · Follow → same account sheet. Cancel → prior state. Success → **resume** interrupted action.

## Icons / Saved chrome (post 2-col)
- **Saved 2-col tiles:** hangtag Save icon scaled down — **~14px** stroke in **~28px** soft chip (quiet corner; ≥44px hit via invisible padding). Do not let hangtag dominate the crop.
- Hangtag SVG language locked (Looktag Save). Drafts / Profile / account sheet / empties unchanged.
- Drafts: you1 `c368ffdc…` **v3** · all-states `648fb0d5…` **v4** (2026-09-26).

## Auth sheet
| | |
|---|---|
| Form | Bottom sheet (not full-screen takeover). Tablet = sheet; desktop = 480px centred modal. |
| Hierarchy | **Configured social first** → hairline **or** → email + Continue with email on the **same** surface. Never a second step. |
| Social | Show one solid full-width **Continue with {Provider}** per **configured** provider (Google live via PR #189). Stack later providers the same way when configured. Do **not** show unconfigured providers. Keep Google visible even if OAuth consent is Testing / allowlisted. |
| Email | Scarce email field (≥16px) + **Continue with email** — secondary path on the same sheet/modal. |
| Entry line | Context differs: “Sign in to publish” / “Sign in to save” / “Sign in to sync You” / “Sign in to follow” (fallback “Sign in to continue” only when no context). |
| After auth | Dismiss · resume action · from You empty → Signed-in Saved |
| Controls | 44px height · radius 12 · Playfair + Figtree · primary vs ghost by color only · Cancel/dismiss unchanged |
*Amended 2027-01-01 (user), Search + Tags:* **Launch sign-in is email only** (Admin Google/Apple toggles off): Email field + filled **Continue with email** as the one filled primary, no social buttons, no "or". When the Admin Google toggle is on, Google first then email (#191). Apple follows its own toggle; guideline 4.8 applies once Google is on. Buttons follow the Jan 1 pill system; the email field is a 48pt pill (r24).

No separate create-account wizard — email Continue covers sign-in/up.

### Amendment 2026-11-02 (Product clear · Principal product)
**Kill:** two-step flow where step 1 is email-only and Google appears only after Continue with email.
**In Phase 1 when configured:** Google on the primary sign-in surface (You sync, Save, Echo, Publish, Follow, Admin — same hierarchy everywhere).
**Still later:** Apple and other socials until configured the same way; avatar upload (initials OK).

## Phase 1 must vs later

**Must:** Saved (default) · Drafts · Profile (scarce + Sign out) · empty Saved signed-in · account sheet multi-entry annotate  

**Later / kill:** Scouted · Houses *(not sections of You; the **Houses** nav item is app navigation, and **Link a Style** is a Create-only field, so neither conflicts; amended 2026-10-11, housekeeping)* · Following list · Rank · Creators hub · settings junk · ~~“Your published looks” segment~~ *(Amended 2026-12-18 (user): a separate "Your published looks" segment or tab stays Later / kill; the segment control stays Saved · Drafts · Profile. Allowed instead: You → Drafts may show a "Published" section listing the user's published looks with **Edit** and **Unpublish** actions, and "Not published" rows for unpublished looks, as shipped in PR #287.)* · unconfigured social providers (do not tease) · avatar upload (initials OK)

**Profile external Link** *(Amended 2026-12-23 (user), Link-in-Bio Storefront): the Profile may carry one optional external website **Link** field (`profiles.link_url`, `http`/`https` only), editable in Edit profile and rendered on `/<handle>` as a clean 1-line sanitized domain (`target="_blank" rel="noopener noreferrer"`). One link only, no link lists. Monogram / rounded-square avatar tile stays (avatar upload still Later), zero prices, zero follower counts.)*

**Profile Instagram handle** *(Amended 2026-12-25 (user), Link-in-Bio Storefront #319): the Profile may carry one optional **Instagram** handle field in Edit profile, below the external website **Link**. On `/<handle>` it renders as a single quiet text link (`Instagram ↗` or `@handle ↗`), never a social icon row. A quiet **"Connect Instagram"** nudge may appear inside You when a creator has fewer than 3 looks, and is hidden once a handle is set. The field upgrades to **"Connect Instagram"** once Phase 2 Instagram OAuth ships. Zero prices and zero follower counts stay.)*

## Frames (board 7)
1. You · Saved signed-in (rail)
2. You · Saved guest empty + Sign in
3. You · Drafts (≥1)
4. You · Profile signed-in + Sign out
5. Account sheet (Google first + email on same surface) — annotate Save / Publish / Save draft / Follow / You
6. Post-auth resume on look (Save filled / hangtag)
7. You · Saved signed-in empty

## Kill list
Mood pills · creator circles · peek · Rank · Houses · Scouted *(not sections of You; the **Houses** nav item is app navigation, and **Link a Style** is a Create-only field, so neither conflicts; amended 2026-10-11, housekeeping)* · prices · full-page auth as You home · dual primaries · settings junk · Echo chrome on You *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed.

## Success (clear)
Guest You empty clear · one sheet multi-entry · Saved **2-col Phase 1** large tiles · Drafts→edit (list/rail) · kill list absent · eng-readable · matches Create gate language

## Out of scope this board
Houses · Rank · desktop You · Create/Home re-litigation · eng handoff until user locks You


## Layout lock (Product 2026-09-26)

**Open Q #1 → 2-col locked** (Product 2026-09-26 user ask).  
You layout iterate post-lock (credit-safe `get-design` → edit HTML → `import-design-draft --into`):

| | |
|---|---|
| Saved signed-in | 2 equal columns · gutter token **12 or 16px** · **large** tiles (NOT stamp wall / Instagram micro-grid) |
| Tile | Full-bleed look crop · scarce Playfair title overlay optional · hangtag Save state OK |
| Empty guest / signed-in empty | Unchanged — no fake grid |
| Drafts | Stay list/rail — do **not** make 2-col |
| Still kill | Rank · mood pills · prices · dense micro-grid | *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed.

## Product clear

**Product PASS WITH GAPS 2026-09-26 → USER LOCKED 2026-09-26** — soft gaps: guest draft republish in flight; entry pills=annotation (ship one context line).

## User lock 2026-11-02 — Google-first auth sheet
**Product CLEAR — PASS** then **USER LOCKED** (Yash via Grok Bot).
Frames: phone You/5 `dfc9fe32` v6 · phone Sign in to save `703178dc` v1 · tablet `9b68303d` v1 · desktop `9d87a02f` v1 · all-states `648fb0d5` v8.
Implementation: GitHub Copilot issue via Product (not Engineer). Design brief + preview links go in the issue body.
