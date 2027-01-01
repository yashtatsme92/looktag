# Admin + House account — Phase 1 — Product acceptance (AMENDED)

> **Amendment 2026-12-23 (user): Echo page redesign.** The inline Home `#echo:` ghost lane, the `?echo=1` expanding Look-detail lane, the 4 refine chips (Darker / Lighter / More tailored / More relaxed), the Echo trail and the `feedEchoTrail` admin switch are **retired**. Echo now opens a dedicated editorial page `/echo/$lookId`: a compact anchor bar with a small 3:4 source thumbnail (48×64 phone, 56×75 tablet/desktop), square 44px r12 `< Back`, Playfair title, a plain "Why these" line and a `View look` ghost button; **zero filter/refine chips**, no sort, no `tone` param; an editorial grid of 2 cols (390) / 3 (834, 1194) / 4 (1440, 1280px max) with the **Save hangtag only** (no Follow, no prices, no Echo, no Style cards or modules); honest sparse ("Two echoes so far") and empty ("Few looks like this yet": primary `Explore [House]` + ghost `Back to Looks`) states. Results come from a deterministic server-side similarity score (same piece/Style, brand + category, same House, shared moods, creator tie-break only) with a **12-point floor**, max 3 per creator, and **no silent For you fallback**. Native browser Back/Forward/reload/deep link work on the page (#94). Legacy `#echo:` / `?echo=1` URLs redirect to `/echo/$lookId`. The Echo hangtag itself is unchanged (ET8: lead look only, same icon and label, not sticky). Where a line below mentions the Echo lane, chips or trail, read it per this amendment.

**Status:** USER LOCKED · 2026-09-26 · Admin + House account (You→Admin · Disable · House frames · queue chip+button grid)

**Creative lead:** **Ops quiet** (Admin) + **House studio quiet** (House account)  
**Phone-first** · Playfair Display + Figtree · Ink grey-only · no prices  
**Path:** after Houses Scouted-first **USER LOCKED** · last redesign board  
**Locked drafts:** Houses queue `3b81672b` **v4** · All-states `a6f97251` **v8**  
**Amended 2026-10-02: Lines & Styles:** House Collections → **Lines**; House designs = **Styles**; Houses standalone from Looks (**v2:** Looks may point to Styles through pins and feed cards; Houses never list or count looks). House manage Live `c9e106f8` + all-states `a6f97251` need Design rework + user re-lock.

**Draft IDs (USER LOCKED — eng reference):**
| Frame | draftId | Ver | preview |
|---|---|---|---|
| Admin hub | `d7a3d6bd-2e96-4e67-a1b2-b6c4225224c0` | — | https://p.superdesign.dev/draft/d7a3d6bd-2e96-4e67-a1b2-b6c4225224c0 |
| Houses queue | `3b81672b-6804-469f-89e6-7cef2a16b7aa` | **v4** | https://p.superdesign.dev/draft/3b81672b-6804-469f-89e6-7cef2a16b7aa |
| Admin gate | `6bc972a2-bb5d-45ae-94b5-b68d9bd2495f` | — | https://p.superdesign.dev/draft/6bc972a2-bb5d-45ae-94b5-b68d9bd2495f |
| House gate | `ad09a3f9-7bb8-402d-80f3-598eae85c009` | — | https://p.superdesign.dev/draft/ad09a3f9-7bb8-402d-80f3-598eae85c009 |
| House apply | `d75acb6c-5910-4369-9d63-55fd545b900e` | — | https://p.superdesign.dev/draft/d75acb6c-5910-4369-9d63-55fd545b900e |
| House manage Live | `c9e106f8-278c-46ee-9803-b11cccb18ee0` | — | https://p.superdesign.dev/draft/c9e106f8-278c-46ee-9803-b11cccb18ee0 |
| Scouted → For houses | `0d12dbb3-f3c1-4867-820a-a62ea770d116` | — | https://p.superdesign.dev/draft/0d12dbb3-f3c1-4867-820a-a62ea770d116 |
| You → Admin | `b3aa3fd9-4b88-40d0-8ec0-2ed10d0fd766` | — | https://p.superdesign.dev/draft/b3aa3fd9-4b88-40d0-8ec0-2ed10d0fd766 |
| You shopper-only | `69d1b528-a5d4-4b45-9955-5f87fcbe90f4` | — | https://p.superdesign.dev/draft/69d1b528-a5d4-4b45-9955-5f87fcbe90f4 |
| All-states | `a6f97251-ebb9-43e3-9fbe-55a807c44558` | **v8** | https://p.superdesign.dev/draft/a6f97251-ebb9-43e3-9fbe-55a807c44558 |

## Locked context
Home Echo · Look+Shop · Create · You · Houses Scouted-first USER LOCKED.  
Tabs: **Looks · Houses · Create · You** *(amended 2026-10-02; three when the global Houses switch is off)*. **No Admin or House-account tab.**  
Consumer Houses kill list still holds: **no Rank · no mood chips**. *(Amended 2026-10-02: Lines → Styles are now **on** the public House profile; Houses never reference Looks.)* *Amended 2027-01-01 (user), Search + Tags:* Mood chips stay banned; moods are removed.
Shopper You stays Saved / Drafts / Profile — **Profile “Your house” is KILLED**.  
Account sheet DNA locked (Continue with email · multi-entry · cancel returns · resume action) — **reuse chrome, new context lines per role**.

## Amendments (user)

### House account (prior)
**Houses must have their own login / account type.**  
Not shopper You → Profile → Your house.  
Houses **log in as Houses** to apply, add **Lines** and the **Styles** in them, and manage their house. *(Amended 2026-10-02: Houses never add or tag looks.)* Separate from shopper and from Looktag operator Admin.

### You → Admin branch (2026-09-26)
**Admin is a scarce branch out of You — not always present.**  
Operator opens Admin from You only when that account has the Admin role. Non-admin You has no Admin control. Not a permanent tab, not always-on chrome, not the only entry via bookmark `/admin`.

## Account model (Phase 1 Product locked)

| Type | Who | Session / landing | Not |
|---|---|---|---|
| **Shopper** | Consumers | Looks / Create / You | House manage; Admin row |
| **House** | Label / house | House home (apply or manage) | Shopper You chrome, Admin queue |
| **Admin** | Looktag operator (role on account) | **You → scarce Admin** → `/admin` hub → Houses queue | Always-on Admin chrome · an Admin tab · visible to non-admins |

**House:** hard session split by entry (`/house` / For houses). Signing in as House never dumps into shopper You.  
**Admin:** role on the consumer account. Same You session; scarce Admin control appears only for Admin role. Opening it branches into ops hub (can return to You). No role picker for non-admins; no Admin chrome for guests or shoppers.  
**Same email / multi-role data:** eng may map later; Phase 1 UX does not require a mixer UI beyond the scarce Admin row when the role exists.

## Creative
Two boards on one Phase 1 package (shared Ink/type; different jobs):
1. **Operator Admin** — branched from You · approve / decline / hold · Scouted · **Disable**. Dense ops.
2. **House account** — House signs in as a House · apply · Pending/Live/Declined/Disabled · **Lines & Styles**. Quiet studio.


## Houses model: Lines & Styles (amended 2026-10-02, user correction)

**Status:** Product amendment. It supersedes any House↔Look rule in this doc. Affected locked frames are listed in `/workspace/looktag-responsive-review/houses-lines-styles/CHANGE.md` and need Design rework, then a user re-lock.

**Terms (final):** a **House** is a design label. It is a **separate entity from Looks**. A House adds its own designs, called **Styles**. Styles are grouped into **Lines** (Line A holds Style 1, Style 2, …). "**Pieces**" is reserved for the shoppable items pinned in looks and is never used for House content. The old House "Collections" are now **Lines**.

- **Separation (v2, see H-SEP v2 below):** there is no House attribution at the look level. The kicker, caption, and look card are creator-only (**CREATOR**), with no House name. Looks may point to **Styles** only through Style-linked pins and feed Style cards. Houses never list, count, or link to looks, and House pages show only their own Lines and Styles (no "looks by this House").
- **House profile:** a House cover image (from House manage, never a look), "House" kicker, Playfair name, Scouted mark when true, one short line, primary **Follow**, then the House's **Lines** in manage order. Each Line shows as a cover card (Line name plus its first Style's image). Tapping a Line opens it.
- **Line view:** Line name (Playfair) with an optional short note, then its **Styles** as 3:4 tiles in manage order (Style name only). Tapping a Style opens Style detail. Back returns to the profile.
- **Style detail:** Style image(s) at 3:4 (swipe on phone, stacked or thumbnail strip on desktop), Style name, the Line name and House name as quiet text links back up the House, and an optional short description. **No prices**, pins, Shop, Echo, Save, or retailer list, and no list of looks using this Style. It is reached from the House's Lines, a Style-linked pin, or a feed Style card, and Back returns to wherever the shopper came from. One optional plain ghost button, **Visit [House name]**, opens the House's own website (a single House-level link, shown only when the House has set one). *(Open question)*
- **House manage (Live):** the House fields (House name · City · About · optional Website) sit on the left on desktop, and **Lines** sit on the right. Lines: **Add line**, and rows with name, optional tag (for example FW25), reorder handle, **Edit**, and **Remove**. Opening a Line shows the Line editor: name, tag, note, then its Styles with **Add style**, Style rows (thumb, name, reorder, **Edit**, **Remove**). Style editor: photo(s) (at least 1), name, optional description. No price field and no pins. Reorder works by drag and by visible **Move up / Move down** controls (keyboard-reachable). Each surface has one primary, **Save changes**.
- **Empty: House with no Lines:** shoppers see the profile hero plus Follow, and one calm line "No Lines yet." In manage, "No Lines yet. Add your first Line." with primary **Add line**. The index card uses the House cover. With no cover (and no Style image to fall back to), it shows a Playfair name-mark tile.
- **Empty: Line with no Styles:** it is hidden from shoppers. A House whose Lines are all empty shows the "No Lines yet." profile. In manage the Line editor shows "No Styles in this Line yet." with primary **Add style**.
- **Disabled (single House):** hides the House, all its Lines, and all its Styles from every consumer surface: index, profile, Line view, Style detail, and Follow. Deep links show a calm not-found. Data and followers are kept. **Enable** restores everything. While Disabled, pins linked to its Styles fall back to plain pins, and its Styles never appear as feed cards. The House-side copy is "Your Lines and Styles are safe."
- **Shopper actions (Phase 1):** **Follow a House** only (guest → "Sign in to follow"). Browsing Lines, Styles, and Style detail is guest-open. **No Save on Styles** in Phase 1 (deferred). *(Open question)*
- **Unchanged:** Scouted-first index · Admin Scout / Disable / Enable on Live houses · House apply → Pending / Declined / Disabled → manage · no prices. **Changed (see next section):** nav is **Looks · Houses · Create · You**, with Houses as a top-level item replacing the Looks header link, and Admin gets a global Houses switch.

**Open questions (Product defaults until the user rules):**
1. Style outbound link. **Default:** one House-level **Visit [House name]** plain ghost button on Style detail, linking to the House's own site (optional Website field in House manage). No per-Style shop links and no prices.
2. Save a Style. **Default:** no. Follow a House only in Phase 1, with Style save deferred (it would reuse the hangtag and land in You later).
3. Look kicker after House removal. **Default:** creator name only (Figtree 11 uppercase), ~~still the creator-run link~~ → **Superseded — Amended 2026-12-09 (user):** the kicker creator name links to their `/@username` profile; there is no creator run. Nothing fills the old House slot.
4. Lines with no Styles. **Default:** hidden from shoppers and shown only in manage.

## Separation rule, navigation, and global Houses switch (amended 2026-10-02, user)

**Rule H-SEP (amended v2 2026-10-02; full text in the Looks → Styles section below):** Houses and Looks are separate entities. Looks may point to Styles (Style-linked pins, feed Style cards), but never with look-level House attribution. Houses never list, count, or link to looks, and House pages show only their own Lines and Styles.

**Navigation (replaces the right-aligned "Houses" header link and the three-destination rule):**
- Primary nav is **Looks · Houses · Create · You**, in that order. On phone **Houses** is the 2nd of four bottom tabs. On tablet and desktop it is the 2nd item in the slim top bar. Active state and `aria-current` follow the same rules as the other items.
- The right-aligned **Houses** text link in the Looks page header is **removed**. The Looks page header no longer carries a Houses control.
- **When the global switch is off,** the nav returns to **Looks · Create · You** (three items) on every size.
- The House session (`/house`) still shows the wordmark plus **Back to Looktag** only, with no shopper nav. There is still no Admin nav item.

**Global Houses switch (Admin):**
- **Control:** the Admin hub's **Houses for shoppers** row (separate from the **Houses** queue row; RESPONSIVE A5a) *(amended 2026-10-11, housekeeping)* carries a **Houses section** On/Off switch (44 × 26) with a status line ("On · visible to shoppers" / "Off · hidden from shoppers"). Every flip needs confirmation:
  - Off → modal "Turn off Houses?" / "Shoppers won't see Houses, Lines, Styles or Follow. House accounts are paused. Nothing is deleted." · primary **Turn off Houses** · ghost **Cancel**.
  - On → "Turn Houses back on?" · primary **Turn on Houses** · **Cancel**.
- **Off, for shoppers (guest and signed-in):** the following are hidden: the Houses nav item, the index, every House profile, Lines, Styles, Style detail, Follow, and the **For houses** / apply entry. Direct URLs (`/houses`, `/houses/…`, the apply entry) show a calm page, "Houses aren't available right now", with one action, **Back to Looks**. Follow relationships are kept but not shown. No feed Style cards appear, Style-linked pins fall back to plain pins, and Create hides **Link a Style**. Looks are otherwise unaffected.
- **Off, for House accounts:** **Default:** House manage is **read-only / paused**. A calm notice reads "Houses are paused on Looktag right now. Your Lines and Styles are safe." Fields, Lines, and Styles stay visible but cannot be edited, and **Save changes** is hidden. New applications are closed. *(Open question.)*
- **Off, for Admin:** full access stays. The hub, queue, Approve / Decline / Hold, Scouted, and Disable / Enable all keep working. Changes take effect for shoppers when Houses is turned back on.
- **Separate from Disable:** the global switch never changes any House's status. Turning it back on restores each House exactly as it was (Live, Scouted, or Disabled). Disabling a single House hides only that House, its Lines, and its Styles.

**Open questions (defaults):**
5. House accounts while Houses is off. **Default:** read-only with a paused notice, apply closed. Alternatives: fully paused (paused page only), or editable but hidden.
6. Guest `/house` while off. **Default:** the same calm "Houses aren't available right now" page. Existing House accounts can still sign in through the House gate and land on read-only manage.

## Looks → Styles links: Style-linked pins and feed Style cards (amended 2026-10-02 v2, user)

**Rule H-SEP v2 (replaces the earlier "fully separate" wording):** Looks may **point to Styles**, but only through **Style-linked pins** and **feed Style cards**. There is still **no House attribution at the look level**: the kicker, caption, and look card stay creator-only, with no House name. Houses **never list, count, or link to looks**. House pages (profile, Line view, Style detail) show **only their own Lines and Styles**, with no "looks featuring this Style". No prices anywhere.

**Style-linked pin (Look + Shop):**
- A pin may carry an optional link to one Style. In the pin card (phone/tablet spotlight), the shop dock / panel row, and the desktop panel lead, a Style-linked pin shows the **Style name** (in place of the piece name) with the **House name** small beneath it, plus a ghost **View Style** that opens **Style detail**. Back returns to the same look with the same pin selected.
- Retailer offers for that piece, if any, keep today's Shop hierarchy (open Q8). With no offers, the row shows **View Style** only (no "No close match yet").
- A pin with no Style link behaves exactly as today. **Shop whole look** ignores Style links.
- **Fallback:** if the Style or its House is Disabled or removed, or the global Houses switch is off, the pin falls back to a plain pin (piece name + retailer, today's behavior) with no House name.

**Create: Link a Style (Phase 1):**
- The piece card gets an optional **Link a Style** field: a type-ahead search over Styles from **Live** Houses (results show Style name · House name, small thumb). Pick one, and it shows as a removable chip (Style · House) with **Remove link**.
- One Style per pin. The piece name and retailer link stay as they are (the piece name is the fallback). It is never required for Publish and adds no step. The field is hidden when the global Houses switch is off.
- This is Phase 1 because it is one optional field plus a picker on an existing card, with no new step or flow (open Q9 covers who may link).

**Feed Style cards (Home / Looks feed):**
- The For you feed may mix in **Style cards** that promote Houses. They are visually distinct from look cards: the Style image sits inset on a hairline-framed ground card (not full-bleed), with a small **HOUSE** label (Figtree 11 uppercase), the Style name in Playfair, and the House name in Figtree. There is no Save hangtag, no Echo, no "N pieces", and no price. On phone (one look per snap) a Style card is its own snap, an inset framed card rather than full-bleed. On tablet and desktop it takes one grid tile.
- Tap → **Style detail**. Back returns to the feed at the same position.
- **Label:** "House", never "Ad" or "Sponsored" unless the placement is paid (open Q10).
- **Frequency cap (default):** at most **1 Style card in every 8 cards**. Never the lead look, never two Style cards in the same grid row or back to back, and none in the Echo lane or a creator run (open Q11) *(Amended 2026-12-09 (user): the creator run is dropped; this exclusion is moot)*. *Amended 2026-12-23 (user), Echo page redesign: read 'Echo page'; Style cards still excluded.*
- **Eligibility:** Styles from **Scouted, Live** Houses only. A Disabled House, or one that is not Scouted, never appears. The same House does not repeat within 24 cards.
- **Global switch off:** no Style cards appear anywhere, and Style-linked pins fall back to plain pins.

**Open questions (defaults):**
8. Style-linked pin with retailer offers. **Default:** both. The Style name replaces the piece name, House small, ghost **View Style**, and retailer Shop offers stay as today (one primary rule unchanged).
9. Who may link a pin to a Style. **Default:** any creator, to any Live House's Style. Houses get no approval step in Phase 1.
10. Feed card label. **Default:** "House". It switches to "Sponsored" only if paid placement is introduced (not in Phase 1).
11. Frequency cap. **Default:** ≤ 1 in 8 cards, never the lead, never adjacent, and not in the Echo lane or creator run *(Amended 2026-12-09 (user): the creator run is dropped; this exclusion is moot)*. *Amended 2026-12-23 (user), Echo page redesign: read 'Echo page'.*
12. Feed Style card eligibility. **Default:** Scouted Live Houses only, with no same-House repeat within 24 cards.

## IA

### Entry (Phase 1)
| Who | Path | Not |
|---|---|---|
| **Admin (operator)** | **(A) Primary:** signed-in You with Admin role → scarce **Admin** (or **Looktag admin**) control → hub. **(B) Secondary:** deep link `/admin` · AdminGate if needed. | An Admin tab · always-visible Admin · Houses index CTA · Look detail · non-admin You |
| **House** | (A) Deep link **`/house`**. (B) Scarce **For houses** on Scouted → House gate / home. | Profile “Your house” · a House-account tab · Look detail · consumer You · Apply on public House profile |
| **Shopper** | Unchanged consumer auth | House studio · Admin row |

Guest / non-admin on `/admin` → sheet **Sign in for admin** or calm deny (non-admin signed-in).  
Guest on `/house` or **For houses** → sheet **Continue as a House**. Cancel returns.  
Shopper session opening `/house` → calm redirect to House gate.  
**You without Admin role:** no Admin control (board this contrast).

### Operator hub + queue (`/admin`)
- Hub: **Houses** row (Approve · Scouted · Disable), **plus a separate Houses for shoppers row carrying the global Houses section On/Off switch with a confirm step** (amended 2026-10-02), and the **Feed & discovery** row (opens `/admin/feed`; FEED-ENGAGEMENT AF1) *(amended 2026-10-11, housekeeping)*. Later sections board-annotate outside phone only.
- **Global switch ≠ Disable:** the switch hides the whole Houses section from shoppers without touching any House's status. Disable hides one House.
- Queue: Waiting first · All houses · no Rank · no prices. Uniform chip+button grid (`3b81672b` **v4**).
- **Waiting:** **Approve** · **Decline** · **Hold**.
- **Live:** Scouted toggle · **Disable** → consumer hide (House + its Lines + its Styles); Scouted forced off; badge **Disabled**.
- **Disabled:** **Enable** restores **Live**.
- Decline ≠ Disable.

### House home (`/house`)
Signed-in **House** session only. States unchanged: apply · Pending · Live + **Lines** (→ Styles) · Declined · Disabled.  
No shopper tab bar on House home (optional scarce “Back to Looktag” only).

### Kill (amended)
- **Profile → Your house** on shopper You
- House session mixing into shopper You
- Apply CTA on public House profile or Look detail
- **Admin as a tab · Admin always present on You / chrome**
- Admin visible on guest or non-admin You
- Rank · mood pills on apply · prices · dual primaries · full-page login · in-phone Later stubs on Admin hub *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned.
- "Collections" / "Pieces" wording for House content · price fields on Styles · House adding / tagging / listing looks (creator pin → Style links are allowed, v2)

## Auth sheet DNA
| Entry | Context line | Primary |
|---|---|---|
| Shopper gates | Sign in to save / follow / publish / You (locked) | Continue with email |
| Admin (`/admin` guest) | **Sign in for admin** | Continue with email |
| House | **Continue as a House** | Continue with email |

You→Admin for an already signed-in Admin: **no second sign-in** — branch straight to hub. Sheet only when guest hits `/admin` or role missing.

## Phase 1 must vs later

**Must**
- House account hard split (`/house` + For houses); kill Profile Your house  
- **Admin scarce branch from You** (role-gated) + secondary `/admin`  
- Operator hub (Houses queue row, Houses for shoppers row, Feed & discovery row; *amended 2026-10-11, housekeeping*) + queue (Approve/Decline/Hold · Scouted · Disable) + **global Houses switch with confirm**  
- Ink / type / 44px / space · kill list  
- House manage: Lines (add / edit / reorder / remove) → Styles in a Line (add / edit / reorder / remove)  

**Later**
- Shops / Studio / Look / Signals Admin · Rank · Save a Style · per-Style shop links  
- Same-email multi-role linking UI beyond scarce Admin row · desktop essays  

## Frames (locked package)
1. Admin hub — `d7a3d6bd…` · **rework 2026-10-02** (global Houses switch + confirm modal)
2. Houses queue — `3b81672b…` **v4**
3. Admin gate — `6bc972a2…` (for `/admin` guest)
4. House gate / apply / For houses — as boarded · **manage → rework 2026-10-02** (Lines list + Line editor with Styles + Style editor + empty states)
5. **You → Admin** — `b3aa3fd9…` signed-in Admin role: scarce Admin control on You → hub
6. **You shopper-only** — `69d1b528…` same You chrome **without** Admin control
7. **All-states** — `a6f97251…` **v8** (You→Admin · Admin absent on shopper You · Disable / House notes)

## Open defaults
1. House = hard session split; Admin = role-gated You branch (not a separate always-isolated shell).
2. Primary Admin entry = You scarce control; `/admin` secondary.
3. Profile Your house = dead. Disable / Decline / Enable as prior.
4. Moods out of House apply. *Amended 2027-01-01 (user), Search + Tags:* Moods are removed entirely. Admin gains a **Tags** review (correct and lock tags; admin lock wins over creator edits). Mood runs are removed from `/admin/feed`.

## Success (clear)
Admin only appears on You when role exists · branches to hub · not always-on · House path unchanged · queue/Disable still PASS · eng-readable

## Out of scope
Consumer Look/Create/You/Home re-litigation · full Admin suite

## Disable amendment (2026-09-26)
Live → **Disable** → Disabled · Scouted off · **Enable** → Live. Waiting unchanged. Spot re-clear **PASS**.

## You→Admin amendment (2026-09-26)
User: Admin is a branch out from You rather than always being present. Product locked; Design reboarded You frames + all-states.
- You → Admin: `b3aa3fd9-4b88-40d0-8ec0-2ed10d0fd766`
- You shopper-only: `69d1b528-a5d4-4b45-9955-5f87fcbe90f4`
- All-states: `a6f97251-ebb9-43e3-9fbe-55a807c44558` **v8**
- Kept unchanged: hub · Admin gate · House gate/apply/manage · Scouted For houses
- Queue polish: `3b81672b` **v4**

## Visual polish — queue uniform controls (2026-09-26)
Not an AC change. Houses queue `3b81672b` **v4** + all-states `a6f97251` **v8**: equal-width row actions (btn-sm 36), one badge recipe (22, no Disabled border), Scouted switch 44×26. Behavior unchanged (Approve/Decline/Hold · Disable ≠ Decline). Detail: `/workspace/looktag-admin-review/v5/UNIFORM-QUEUE.md`.

## User lock
**USER LOCKED** 2026-09-26 by user. Full Admin + House Phase 1 board locked for eng (incl. You→Admin scarce branch, Disable, House account, queue chip+button pattern). Eng brief: `04-ADMIN-HOUSE-BRIEF.md`.

## Amendment 2026-10-16 · Shop setting (user)
> **Superseded — Amended 2026-10-19 (user):** the switch lives only in the **Feature flags** section below (one grouped list, radius 16, hairlines). There is no separate **Shop** hub section. The text in this section is kept for history only. Phone for this flag means **<768**.

- New Admin hub section **Shop** with the row **Show Shop whole look on phone**: `.hub-row` + `.sw` switch (44×26), status line "Off · default" / "On", and the helper line "Adds a quiet Shop whole look action to the phone Shop sheet." **Default Off.** Frames: Phone 390 `40be3a7d`, Tablet 834 `c920a783`, Desktop 1280 `2e6b32b2` (all v1).

## Feature flag row *(user 2026-10-16)*
- **Where:** Admin hub › **Feature flags** section: a Playfair 20px header, then the line "Turn experimental or optional features on or off. Changes apply to all shoppers.", then **one grouped list** (white, radius 16, shadow-border) with 1px #ECECEC hairlines between rows.
- **Row (uniform):** name (Figtree 600 15px), helper (13px #6B6B6B, one line where possible), then a meta line with a **scope pill** (`.badge`: Phone / Tablet / Desktop / All) and the status ("Off · default" / "On"). The same 44×26 `.sw` switch sits on the right. Minimum row height 64px.
- **To add a flag:** append one row to the group with (1) a name phrased as an action ("Show …"), (2) a one-line helper saying what the shopper sees, (3) a scope pill, and (4) **default Off**. No other layout changes. Do not show placeholder or demo flags in frames.
- Current flags: **Show Shop whole look on phone** (scope Phone = **<768**, default Off; *Amended 2026-10-19 (user)*; this is the single home of the switch). Frames: 390 `40be3a7d`, 834 `c920a783`, 1280 `2e6b32b2` (v2).
