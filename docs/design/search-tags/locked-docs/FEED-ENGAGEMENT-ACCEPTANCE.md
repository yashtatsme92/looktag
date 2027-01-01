# Looktag: Feed engagement (six features + Admin "Feed & discovery") — product acceptance

> **Amendment 2026-12-23 (user): Echo page redesign.** The inline Home `#echo:` ghost lane, the `?echo=1` expanding Look-detail lane, the 4 refine chips (Darker / Lighter / More tailored / More relaxed), the Echo trail and the `feedEchoTrail` admin switch are **retired**. Echo now opens a dedicated editorial page `/echo/$lookId`: a compact anchor bar with a small 3:4 source thumbnail (48×64 phone, 56×75 tablet/desktop), square 44px r12 `< Back`, Playfair title, a plain "Why these" line and a `View look` ghost button; **zero filter/refine chips**, no sort, no `tone` param; an editorial grid of 2 cols (390) / 3 (834, 1194) / 4 (1440, 1280px max) with the **Save hangtag only** (no Follow, no prices, no Echo, no Style cards or modules); honest sparse ("Two echoes so far") and empty ("Few looks like this yet": primary `Explore [House]` + ghost `Back to Looks`) states. Results come from a deterministic server-side similarity score (same piece/Style, brand + category, same House, shared moods, creator tie-break only) with a **12-point floor**, max 3 per creator, and **no silent For you fallback**. Native browser Back/Forward/reload/deep link work on the page (#94). Legacy `#echo:` / `?echo=1` URLs redirect to `/echo/$lookId`. The Echo hangtag itself is unchanged (ET8: lead look only, same icon and label, not sticky). Where a line below mentions the Echo lane, chips or trail, read it per this amendment.

**Status:** USER LOCKED per Principal product's record: responsive boards 1 to 6 locked 2026-09-29 (#57 to #62); Houses Lines/Styles locked 2026-10-02; feed engagement pack (57 frames plus AF-D11b) locked 2026-10-02 22:44 (#63). *(recorded 2026-10-11, #95)* · Product draft of 2026-10-02 (Europe/Berlin) · **v2 density rules 21:17** (P2 ≥ 2 looks, P3 ≤ 6 per 24, new P6 House items) · **Q26 precedence 21:20** (Because above beats) · **Q27 defaults 21:20** (runs 1 per 24, Style cards 1 in 12) · for Design boarding · features **user approved** · **not** an eng handoff
**Scope:** six approved features that make the feed more engaging without cheap tricks, plus Admin control for every one of them. Phone (390), tablet (834) and desktop (1440). A 1194 viewport uses the desktop layout. Admin is desktop-first, and tablet uses the phone card layout.
**Mirrors:** `looktag-main/.superdesign/FEED-ENGAGEMENT-ACCEPTANCE.md` ↔ `looktag-redesign/FEED-ENGAGEMENT-ACCEPTANCE.md` (byte-identical). Summary: `looktag-responsive-review/feed-engagement/SUMMARY.md`.
**Sources read:** `RESPONSIVE-ACCEPTANCE.md` (G1–G38, H1–H21, L1–L19, Y1–Y10, HS1–HS15, A1–A19a, §6.0–6.0c), `HOME-ACCEPTANCE.md`, `LOOK-SHOP-ACCEPTANCE.md`, `HOUSES-ACCEPTANCE.md`, `ADMIN-ACCEPTANCE.md`, `houses-lines-styles/CHANGE.md`.
**Docs only:** no GitHub, no messages, no frame edits. Locked docs are **not** edited by this pass. Where a feature bends a locked rule, it is listed in §11 for amendment after the user locks this doc.

---

## 0. Locked rules this doc respects (unchanged)

| # | Rule | How these features comply |
|---|---|---|
| R1 | **No prices** anywhere | No feature card, row, chip, or Admin field shows or stores a price. |
| R2 | Nav **Looks · Houses · Create · You** (three items when Houses is off) | No new nav item. The creator page, Following tab, runs, and drop live inside Looks (and Houses for the drop). "Feed & discovery" lives inside Admin, reached from You → Admin. |
| R3 | Square buttons, 44px, radius 12. **One primary per view** | Every new button follows G34–G35a. Refine chips are selected states drawn as 44 px radius-12 rounded squares (not pills, *amended 2026-10-11, chips redesign*; ET2). Follow is ghost everywhere except the creator page, where it is the one primary. | *Amended 2026-12-23 (user), Echo page redesign: refine chips retired; no chips on Echo.* *Amended 2027-01-01 (user), Search + Tags:* Button and chip shape follows the Jan 1 button system: full-pill 44pt text buttons, round 44pt icon buttons, pill chips (refinement, style shortcut and tag chips), r12 containers.
| R4 | Hangtags **Save / Echo / Share**. Echo on the **lead look only**, **not sticky**. Nothing hover-only | Echo trail lives inside the Echo lane. Echo stays on the lead look and never becomes sticky (this doc retires the H8 sticky allowance; see §11). Every new control is visible at rest. | *Amended 2026-12-23 (user), Echo page redesign: Echo trail retired; the Echo hangtag (lead look only, not sticky) opens /echo/$lookId.*
| R5 | Look kickers show the **creator name only** | The kicker text is unchanged. Follow is a separate ghost button beside the kicker, never part of the kicker text. No House name on looks. |
| R6 | Houses publish **Lines** and **Styles**. Feed Style cards ≤ 1 in every 8, never before slot 4, Scouted Houses only | The locked 1 in 8 and slot 4 stay as hard limits. Product defaults are rarer (Style cards 1 in 12, Q27), and Admin can only make them rarer or later. The Weekly House drop is the one exception (slots 2–4) and is a Line, not a Style card. It still counts as a House item: at most 1 House item in any 8 consecutive slots (P6), so with a drop live the first Style card lands at slot 9 or later. |
| R7 | Global Houses switch (with confirm) on the "Houses for shoppers" hub row. House **Follow** already exists | Untouched. When Houses is off, every House-sourced module in this doc disappears (drop, Style cards, House items in Following). The House Follow button is reused, not redrawn. |
| R8 | Ink grey palette, Playfair Display + Figtree | No new colours. The "new" dot is ink. Titles in Playfair, labels/kickers in Figtree 11 uppercase. |
| R9 | Phone, tablet 834, desktop 1440; 1194 = desktop. Admin desktop-first, tablet = phone cards | Frames in §10 follow exactly this. No fourth layout. |

---

## 1. Shared definitions

- **For you:** the personalised Looks feed (today's Home feed). Phone = one item per vertical snap. Tablet = 2-col grid. Desktop = 4-col grid (3-col at 1024–1279, including 1194). Lead look first. **In 3-col layouts** (1024–1279, including 1194) module rows hold **3 tiles**, and the lead look spans **2 of 3** columns *(Product, 2026-10-02 FIX1 clear)*.
- **Slot:** one position in the For you sequence. Slot 1 is always the lead look. A slot holds one of: a look, a House Style card, an editorial beat (existing, H10), a mood run, a "Because you saved" row, or the Weekly House drop. The Fresh-first divider is **not** a slot. *Amended 2027-01-01 (user), Search + Tags:* "a mood run" is removed from the slot types; mood runs are removed entirely from Home and admin, and a slot a run used returns to the normal feed order (a normal look).
- **Tile modules vs row modules:** a look and a Style card take one tile. A beat, mood run, "Because you saved" row, and the Weekly drop are **row modules**: their own snap on phone, a full-width row on tablet and desktop. On tablet and desktop a row module renders at the **next row boundary** at or after its slot (P5); later tiles complete the current row first *(Product, 2026-10-02 B37 clear)*. *Amended 2027-01-01 (user), Search + Tags:* "mood run" is removed from the row modules.
- **Module:** anything in a slot that is not a look.
- **Guest / signed-in:** as today. Guests can browse everything. Follow and Save gate with the G21 sheet (tablet/phone) or modal (desktop).
- **Admin setting:** every feature has an On/Off switch plus its own settings (§8). "Off" means the feature **disappears cleanly**: no gap, no placeholder, no "turned off" message to shoppers. Neighbouring content closes up.
- **Takes effect:** Admin changes apply to the **next feed load** for each shopper. Nothing is pulled out from under a shopper's finger mid-scroll.

---

## 2. Feature 1: Follow creators + Following view

### Business use
A shopper who likes a creator's eye wants their new looks without hunting for them. Following the Houses they already follow should feed the same place.

### Acceptance criteria
FC1. **Follow on creator names.** A ghost **Follow** button (44, radius 12, 14px) sits beside the creator kicker on: the Home **lead look** caption (phone A′ caption, tablet/desktop lead caption), the **Look detail** caption/panel header, and the new **creator page** (where it is the primary). The kicker text itself stays the creator name only (R5). *(Amended 2026-12-09 (user), #248 spec as shipped: on the **creator page** (`/@username`) Follow is **filled #111, 44px, radius 12** and is the only filled primary; once Following it becomes a same-size ghost. This matches F1 (sitewide Follow rule) and FC5. The ghost Follow beside the kicker on the Home lead and Look detail is unchanged.)*
FC2. Follow is **not** shown on grid tiles, Echo lane tiles, mood run tiles, Saved tiles, or creator page tiles (keeps tiles scarce). *Amended 2026-12-23 (user), Echo page redesign: read 'Echo page tiles'.* *Amended 2027-01-01 (user), Search + Tags:* "mood run tiles" is removed; mood runs no longer exist.
FC3. **Following state:** label **Following**, ghost outline + check glyph, never a solid fill (matches House Follow, G35). Tapping Following unfollows immediately with no confirm. Accessible name: "Follow [creator]" / "Following [creator], tap to unfollow".
FC4. **Guest Follow** opens the account sheet (phone/tablet) or modal (desktop) titled **"Sign in to follow"** (G21). Cancel returns to the same place and scroll position. Success resumes as Following (G23).
FC5. **Creator page** (`/@username`, canonical `thelooktag.com/@username`, lowercase; ~~`/creators/$creatorId`~~ redirects there): ~~kicker **CREATOR**~~ no CREATOR kicker; ~~initials avatar (photo avatars are Later, per You)~~ avatar is the photo when one exists, otherwise ~~initials~~ a letter fallback (the first letter of the display name, uppercased) *(Amended 2026-12-09 (user))*; Playfair display name with `@username` under it; an optional short bio if set (the line is hidden when empty); **Follow**, filled #111 44px radius-12 and the only filled primary, a same-size ghost once Following (F1 sitewide Follow rule), with a ghost **Share** beside it; then the creator's published looks grid, newest first, 3:4 crop, ~~on the Home scale (phone 2-col, tablet 2-col, desktop 4-col, 3-col at 1024–1279)~~ 2 columns at 390, 3 at 834, 3 at 1440. ~~Tiles carry the Save hangtag only.~~ Tiles show the look image and title, with no Save hangtag. No prices. No follower counts, look counts or stats (see note). Back returns to the origin at the same position (the Back button uses in-app history when present, else `/`). *(Amended 2026-12-09 (user): "Open the profile and drop the creator run; update the locked docs to the #248 spec." Aligned with the #248 product spec as shipped in v2.5.80, main 817e81d. The #248 spec text lists avatar, display name, @username, short bio, Follow, Share and a published-looks grid (newest first, 3:4); it does not state the kicker, photo-vs-initials avatar, tile hangtag, column counts or Share styling, so those come from what shipped. #248 also says "Follower/look counts optional"; shipped shows none.)*
FC6. **Own creator page:** ~~no Follow and no primary action.~~ *(Amended 2026-12-09 (user), #248 spec as shipped)* It shows a ghost **Edit profile** in place of Follow, and no filled primary. **No looks:** one calm line "No looks yet."
FC7. **Entry points:** on **Look detail**, tapping the creator kicker opens the creator page (`/@username`). ~~On the Home **lead look**, tapping the kicker still starts the locked creator run (H11); the run header "from [creator]" becomes a link to the creator page.~~ → **Superseded — Amended 2026-12-09 (user):** tapping the creator anywhere, including the Home/For You **lead look** kicker, opens their `/@username` profile. There is no creator run and no run header (H11). The creator page is not a directory or a "Creators hub" (still killed).
FC8. **For you / Following tabs.** The Looks page header carries two **underline tabs** (G10), **For you · Following**, at every size: active = underline + `aria-current`, never colour alone. Default tab is For you on each new session. Within a session, the last chosen tab is kept when returning to Looks.
FC9. **Following feed:** reverse-chronological by publish time, **no ranking and no modules** (no beats, runs, drop, Style cards, Because rows, or divider). It contains:
   - new **looks** from followed creators (normal look snaps/tiles, Save hangtag; Echo only on the lead look per R4);
   - new **Lines** from followed Houses, as a Line card (kicker **HOUSE · NEW LINE**, Line name in Playfair, House name in Figtree, Line cover) → Line view;
   - new **Styles** from followed Houses, as a Style card (kicker **HOUSE · NEW STYLE**, same card DNA as feed Style cards) → Style detail. Styles added to the **same Line within 24h** collapse into one card: "N new Styles in [Line]".
FC10. House items in Following respect House rules: only Live Houses; a Disabled House drops out; nothing House-sourced appears when the global Houses switch is off (Following then shows creator looks only). Scouted is **not** required for Following (the shopper chose to follow).
FC11. **End of Following:** after the last item, one calm line "That's everything from who you follow." plus a ghost **Back to For you**. No infinite padding with unrelated looks.
FC12. **"New" dot:** a small ink dot on the **Following** tab label when there are items newer than the shopper's last visit to Following. It shows **no number** visually; the count is in the accessible name ("Following, 3 new"). It clears when Following is opened. It never appears on the nav, the app icon, or any other surface. **No push or email notifications in Phase 1** (Open Q1).
FC13. **Empty states:**
   - Signed-in, following no one: Playfair line "Follow creators and Houses to see their new looks here." plus ghost **Back to For you**.
   - Signed-in, following someone but nothing published yet: "Nothing new from who you follow yet." plus ghost **Back to For you**.
   - Guest: "Follow creators and Houses to see their new looks here." plus primary **Sign in**, which opens "Sign in to follow". Cancel returns to Following (guest state).
FC14. **Admin off** (§8.1): every creator Follow button, the Following tab, **and the For you tab label** are hidden. The Looks header row collapses (no empty row). Creator pages stay reachable without Follow (deep links never break, Open Q3). Follow relationships are kept and return when switched back on. **House Follow** on the House profile is governed only by the Houses switch and is unaffected.
FC15. Loading: skeleton at the final layout (phone snap, 2/3/4-col), grey only, no shimmer under reduced motion. Error: one calm line plus **Try again**.

### Layout
- **Phone:** tabs sit at the top of the Looks feed over the plate with photo-safe contrast (no white/10 wash, G35a). Following uses the same one-item-per-snap feed.
- **Tablet 834:** tabs in the Looks page header row; Following is a 2-col grid.
- **Desktop 1440 / 1194:** tabs in the page header row; Following is a 4-col (3-col) grid with the first item as the lead look composition (H2).

### Must not add
Follower or following counts · "Suggested creators" rails or avatar rails · a Following list in You (still killed) · a Creators hub · push / email / nag notifications · a numeric red badge · Follow on grid tiles · Follow as a filled primary outside the creator page.

---

## 3. Feature 2: Echo trail *Amended 2026-12-23 (user), Echo page redesign: **whole feature retired** (ET1–ET7, ET9–ET10 void; ET7 surfaces become 'Echo page reached from Home and Look detail'; ET8 kept under R4).*

### Business use
After an Echo, a shopper wants to steer ("darker", "more relaxed") without opening filters, and to step back if a refinement misses.

### Acceptance criteria
ET1. **Refine chips** exist only inside the Echo lane, and the lane exists only after Echo is tapped. *(Amended 2026-10-11, chips redesign: user decision approved by Principal product.)* **At rest** look detail (phone, tablet, desktop) shows no chips and no strip: only the hangtag row (Save · Echo · Share, Echo as the outlined icon) and Shop, over a full-bleed, clean photo. **Tapping Echo expands the Echo lane in place BELOW the photo.** The chips sit at the top of the lane, above the "More like this" results. There is no bottom sheet, nothing above the tab bar, and nothing over the hero photo (no chips, no translucent strip, no peel). The chips scroll away with the lane. The chips are optional: the lane works without touching them. Browser or hardware Back leaves the lane and returns to the same look and position. Lane header (one pattern on every surface): a small, left-aligned kicker **MORE LIKE THIS**, then a Playfair Display title ("From [look title]"), plain: no border box, no translucent pill, no icon.
ET2. At most **4 chips**, in the order Admin set (§8.2). Default: **Darker · Lighter · More tailored · More relaxed**. Chips are **selected states, not buttons** *(amended 2026-10-11)*: 44 px high rounded squares, radius 12, Figtree 14/600, ink 1 px outline when unselected and ink-filled (white text) when selected; primary vs ghost differ by colour only, same size. Exposed as toggles (`aria-pressed`). Not pills, no icons-only chips, no counts.
ET3. Tapping a chip **reweights** the lane from the current look plus that refinement and adds a step to the **trail** (the lane re-ranks; the chip shows its selected state). It is not a filter: no result counts, no "0 results", no sort.
ET4. **Trail and Back:** *(Amended 2026-10-11, chips redesign; supersedes the crumb-only #93 wording.)* Once at least one chip is selected, the trail sits **below the chips** and shows the chosen steps as plain text, e.g. `Linen overcoat › Darker › More relaxed` (the first item is the look Echo started from; the items are not links). Beside it is one square ghost **Back one step** control (44 px, radius 12, accessible name "Back one step") that removes only the last refinement. It is the **only Back in the lane**: no lane Back header, no tappable crumbs, no second Back. Page navigation (the Back on look detail, "For you" on Home) is not a lane control and is unchanged. With no steps there is no trail and no Back one step, and browser or hardware Back behaves as today (H7). Reduced motion: with `prefers-reduced-motion: reduce` there is no slide-in; the lane and re-ranked run appear instantly (the normal motion is a 250 ms ease-out slide-up and fade). Every lane frame caption carries this note.
ET5. **Trail depth:** at most **4 refinement steps**. At the cap, a chip tap replaces the last step (Open Q10). Opposite chips are allowed in sequence (Darker then Lighter): each is a step.
ET6. **Reset on leaving:** the trail clears when the shopper leaves the Echo lane: Back past the root to For you, another nav item, switching to Following, or a new session. Opening a look from the lane and coming **Back** keeps the trail and position (stay-on-look, #94). Back returns to the same look and scroll position; a reload or deep link into a look makes Back go to Home For you at the top with no error or empty state; the trail survives opening a look and Back and clears when leaving the lane *(amended 2026-10-11, #94)*.
ET7. **Surfaces:** the Home Echo lane (all sizes) and the Look detail Echo lane (it expands in place below the photo on phone and tablet and below the split on desktop; there is no peel from the edge and no rail). Never on For you, Following, creator page, runs, or grid tiles.
ET8. Echo itself is unchanged: lead look only, same icon and label, **not sticky** (R4). No new labels ("Refine", "Shuffle") on the Echo control. *Amended 2026-12-23 (user), Echo page redesign: ET8 kept.*
ET9. Keyboard: chips are tab stops in order, Enter/Space applies; the square Back one step is its own tab stop (no crumb links). Screen reader announces "Showing looks like [look title]" plus the refinements, e.g. "Showing looks like [look title], darker, more relaxed" (one string pattern for every surface) *(amended 2026-10-11, #93)*.
ET10. **Admin off** (§8.2): Echo works exactly as the locked H6/L10 (kicker only, no chips, no trail; the lane still expands below the photo).

### Layout
*(Amended 2026-10-11, chips redesign; supersedes the 2026-10-02 B37 layout.)* Order inside the lane, top to bottom: kicker → title → chips → trail (only with a step) → results.
- **Phone (390):** a **2 × 2 grid of equal-width 44 px chips**, radius 12, full width of the lane, no horizontal scroll, nothing clipped. Row 1: Darker | Lighter. Row 2: More tailored | More relaxed. Chips sit under the photo, never over it; the lane (and the chips) scroll with the page, above the tab bar, with nothing between the lane and the tab bar.
- **Tablet (834) and desktop (1440, also checked at 1194):** **one row of four** 44 px chips (radius 12, 154 px each, 8 px gap), left-aligned under the title, directly under the lead photo (tablet, Home lane desktop) or under the split (look detail desktop). Wider screens get more columns, not bigger chips (G36).
- **Look detail desktop at rest:** panel hangtag row (Save · Echo · Share) and Shop, no lane yet; pressing Echo draws the Echo outlined/pressed and expands the lane below the split.
*(Layout restored 2026-10-12: the chips redesign layout had been written into §2 Following by mistake; §2 Following layout restored from the 2026-10-11 text.)*

### Must not add
Filter panels, counts, sort, sliders, colour swatch pickers, more than 4 chips, chips on For you, sticky Echo, autoplay of the lane.

### Session memory *(amended 2026-10-11, #91)*
A session is one tab or app session and resets after 30 minutes idle (Q12). After 2 or more Echo activations the session bias is a silent tiebreak applied last, after Fresh first (FF1) and House-item limits (P6) and Show less (ST4). It never adds a slot or reorders what is already on screen or behind Back (Q22). There is no visible strip or chip (the "More like" mood strip was dropped by the user). Echo ranking itself is shared moods first, then same creator, then the shopper's existing For you order, and the engine is the same for Home Echo and look-detail Echo.

---

## 4. Feature 3: Fresh first

### Business use
Returning shoppers want to see what is new without wading through looks they saw last time.

### Acceptance criteria
FF1. In **For you**, looks published within the **new window** (Admin: 24h / 3 days / 7 days, default **3 days**) get a ranking boost. For you stays personalised; this is a boost, not a strict date sort.
FF2. **Divider:** a quiet hairline with the Figtree 11 label **"New since your last visit"** and an up-arrow glyph (accessible text "Looks above are new since your last visit"). It sits **after the last new look**, marking where older looks begin.
FF3. The divider shows only when **all** are true: signed-in **returning** user (a previous session ended ≥ 30 min of inactivity ago); at least one look new since that last visit sits above it; at least one older look follows; Fresh first is on; Admin's divider setting is on. Guests never see it (Open Q11). At most once per session.
FF4. The divider is **not a slot** and never displaces a module. If the boundary falls on a module, the divider goes before the next look.
FF5. **Phone:** a slim label overlaid at the top edge of the first older snap (not its own snap). **Tablet/desktop:** a full-width hairline row at a row boundary: it sits after the last **complete** row of new looks; any leftover new looks begin the next row (so "above is new" stays true).
FF6. No "NEW" badges on tiles, no timestamps added to captions, no countdown or "posted 2h ago" urgency.
FF7. Not shown in Following, Echo lane, creator page, or Houses.
FF8. **Admin off:** no boost and no divider. **Divider off (feature on):** boost only.

---

## 5. Feature 4: Mood runs
*Amended 2027-01-01 (user), Search + Tags:* **Deleted.** Mood runs (MR1–MR9 and the Must-not-add list below) are removed entirely from Home and admin. The Home slot a run used returns to the normal feed order. The text below is kept for history only.

### Business use
Curators string 5–6 looks into a short editorial run ("Friday night linen") that a shopper can flick through in one place.

### Acceptance criteria
MR1. A **run** is an Admin-curated set of **5–6 published looks** with a **title card** first. The title card shows kicker **RUN** (Figtree 11 uppercase; the word "mood" is never shown to shoppers, so runs are never read as mood pills), a Playfair title (≤ 40 characters), and a quiet line "6 looks".
MR2. **Counter:** a Figtree 11 count **"3 of 6"** for the look in view (phone) or the right-most fully visible look (tablet/desktop). The title card is not counted.
MR3. **Phone:** a run is **one vertical-feed card** (one snap) containing a **horizontal swipe**: title card, then the looks. Vertical scroll leaves the run at any point. Swipe never auto-advances.
MR4. **Tablet / desktop:** a full-width **row**: title card tile, then look tiles at the grid's tile size, scrolling horizontally. Visible square ghost **Previous / Next** buttons (44, radius 12) sit at the row header right, always visible (never hover-only). Swipe/trackpad scroll also works. Keyboard: the row is one tab stop group; tiles focusable in order.
MR5. Run look tiles carry the Save hangtag, no Echo, no Follow. Tap opens Look detail. Back returns to the feed with the run at the same position.
MR6. **Placement:** **never the lead** (never slot 1), **never adjacent to a Style card** (in the sequence, and on grids never in the tile row directly above or below a run row), and always at least **2 looks** from any other module (P2). At most **1 per N slots** (Admin, default **N = 24**, range 24–48, Q27). For you only: not in Following, Echo, creator page, or Houses.
MR7. **Eligibility:** a run shows only between its start and end (Looktag time, Europe/Berlin) and only if it still has ≥ 5 published looks. A look that is unpublished or removed drops out of the run. Below 5, the run hides and Admin sees "Needs attention" (§8.4).
MR8. Several live runs rotate in Admin list order, one per frequency window. The same run does not repeat within a session.
MR9. **Admin off:** no runs anywhere. Runs and schedules are kept.

### Must not add
Autoplay or auto-advance · progress bars that fill on their own · "Up next" timers · mood pills or a chip row · a run as the lead · Style cards inside or next to a run.

---

## 6. Feature 5: Saves tune the feed

### Business use
A Save is the strongest signal a shopper gives. It should quietly improve For you, and the shopper should be able to say "less of this" and start over.

### Acceptance criteria
ST1. Each **Save** reweights **upcoming, unseen** For you items toward that look's signals (palette, silhouette, creator, vibe). Nothing already on screen or above reorders.
ST2. **"Because you saved" row:** kicker **BECAUSE YOU SAVED**, the saved look's title in Playfair, then looks like it. **Phone:** one snap with a horizontal swipe (same mechanics as a run, no counter). **Tablet/desktop:** a full-width row with as many tiles as the grid has columns (2 / 3 / 4), no scrolling. Tiles carry the Save hangtag.
ST3. **Frequency:** at most **1 per N slots** (Admin, default **N = 20**), first no earlier than slot N. Signed-in only, and only when the shopper has ≥ 1 Save. Never the lead, always at least 2 looks from any other module (P2). It ranks above editorial beats (Q26, resolved) but below the drop, runs, and Style cards, so it appears only where P2 and P3 leave room. At default settings it first lands at slot 20 (§9.1).
ST4. **"Show less like this":** a quiet ghost text button on the Because row header, and on Look detail (signed-in, under the caption, only when the look was opened from For you) (Open Q15). Tapping it:
   - downweights that look's signals (and removes that Because row);
   - shows an inline calm line "Got it. You'll see less like this." with **Undo**. Undo stays until the shopper scrolls on or leaves (no timer, no countdown).
ST5. **Reset (You → Profile):** a row **Reset feed tuning** (signed-in only) → confirm sheet (phone/tablet) or modal (desktop): title "Reset your feed?", body "Your saves stay. For you stops using them and your 'Show less' choices are cleared.", primary **Reset**, ghost **Cancel**. Success: inline line "Feed reset." Cancel leaves everything unchanged.
ST6. Reset **always shows**, even when Admin turns this feature off (it clears stored tuning so nothing returns if Admin turns it back on).
ST7. **Admin off:** saves no longer change For you, Because rows and Show less are hidden, stored tuning is not applied. Saves themselves are unaffected (You Saved unchanged). Reset still shows (ST6).
ST8. Guests: Save gates as today ("Sign in to save"); no tuning, no Because row, no Show less.

### Must not add
"We noticed you like…" toasts · taste quizzes · confetti or reward moments on Save · "N people saved this" · Show less as a hidden swipe gesture only.

---

## 7. Feature 6: Weekly House drop

### Business use
Give one Scouted House a calm weekly spotlight for a Line, so Houses get a reason to publish and shoppers a reason to look.

### Acceptance criteria
WD1. **One featured Line** from a **Scouted, Live** House with ≥ 1 Style; *if no House is Scouted, from any approved, Live House with ≥ 1 Style (amended 2026-10-13, user decision, PR #101, #96)*, labelled **"This week's drop"** (kicker, Figtree 11 uppercase).
WD2. **Card content:** kicker, Line name (Playfair), House name (Figtree), the Line cover plus up to 3 Style thumbnails (tablet/desktop; phone shows the cover only), and a ghost **View Line** → Line view. The whole card is also tappable. No prices, Save, Echo, Shop, dates, or "ends in".
WD3. **Feed module:** a row module in **For you** at the Admin slot **2–4** (default **3**). This is the **only** exception to the Style card "not before slot 4" rule, and it is a Line, not a Style card. It **counts as a House item** (P6): no Style card within 8 slots of it, so the first Style card moves to slot 9 or later (in practice drop slot + 8). Never the lead. Not in Following, Echo, creator page, or runs.
WD4. **Houses tab:** the same card as a single full-width row **directly below the first Scouted row** of the Houses index. Scouted stays first, so HS2 "Scouted always leads" stands unchanged *(amended 2026-10-11, #96; was "above the Scouted section")*. Phone/tablet/desktop all show it.
WD5. **Week:** Monday 00:00 to Sunday 23:59, Looktag time (Europe/Berlin) (Open Q17). No countdown, no "last chance", no "new this week" banner. If no Line is scheduled for the current week, no drop appears anywhere (no placeholder).
WD6. **Eligibility at runtime:** if the House becomes Disabled, the Line loses all Styles, or the global Houses switch is off, the drop hides everywhere at once and the Admin row shows "Needs attention". If the House is un-Scouted, the drop moves to another Scouted House, or, when none is Scouted, to an approved Live House (WD1 fallback). It hides only when no House is eligible *(amended 2026-10-13, user decision; supersedes "No auto-replacement", Open Q19)*.
WD7. **Same-House spacing:** Style cards from the drop's House do not appear in the first 24 slots.
WD8. Back from Line view returns to the feed (or Houses index) at the same position.
WD9. **Admin off:** no drop in For you or on Houses. The schedule is kept.

---

## 8. Admin: "Feed & discovery"

### 8.0 Placement and shared row pattern
AF1. The Admin hub gains one row, **Feed & discovery** (summary line e.g. "7 modules · 6 on"), below **Houses** and **Houses for shoppers**. It opens `/admin/feed` (Open Q21). Admin role only, same gating as the hub (A1–A4). The top bar stays the consumer bar with You active (A2). Back returns to the hub.
AF2. `/admin/feed` lists **seven rows** in this order: Follow creators / Following tab · Echo trail · Fresh first · Mood runs · Saves tune the feed · Weekly House drop · House Style cards in feed. Then the **Interleave preview** (§8.8). *Amended 2027-01-01 (user), Search + Tags:* `/admin/feed` lists **six rows**: Follow creators / Following tab · Echo trail · Fresh first · Saves tune the feed · Weekly House drop · House Style cards in feed. "Mood runs" is removed.
AF3. **Each row matches the "Houses for shoppers" pattern:** title (Figtree 600), one-line description, status line, **On/Off switch 44 × 26**, a ghost `btn-sm` **Settings** (omitted for Follow, which has none), and **"Last changed by [Admin name] · [date, time] (Berlin)"** (or "Not changed yet · default"). The switch toggles with Space; the accessible name includes the feature name.
AF4. **Status lines:** "On · visible to shoppers" · "Off · hidden from shoppers" · "On · paused while Houses are off" (drop, Style cards; also noted on Follow for House items) · "On · nothing scheduled" (runs, drop) · "On · needs attention" (a run under 5 looks, an ineligible drop Line). State is never shown by colour alone.
AF5. **Every switch flip needs a confirm** (modal on desktop, sheet on tablet). Cancel leaves the switch unchanged. Confirm updates "Last changed". Copy:

| Feature | Off confirm (title · body · primary) | On confirm (title · primary) |
|---|---|---|
| Follow creators | "Turn off Follow creators?" · "Shoppers won't see Follow on creators, the Following tab or the For you label. Follows are kept. Nothing is deleted." · **Turn off Follow** | "Turn Follow creators back on?" · **Turn on Follow** |
| Echo trail | "Turn off Echo trail?" · "Echo still works. Refine chips and the trail are hidden." · **Turn off Echo trail** | "Turn Echo trail back on?" · **Turn on Echo trail** |
| Fresh first | "Turn off Fresh first?" · "For you stops boosting recent looks and the divider is hidden." · **Turn off Fresh first** | "Turn Fresh first back on?" · **Turn on Fresh first** |
| Mood runs | "Turn off Mood runs?" · "No runs appear in For you. Your runs and schedules are kept." · **Turn off Mood runs** | "Turn Mood runs back on?" · **Turn on Mood runs** |
*Amended 2027-01-01 (user), Search + Tags:* This Mood runs confirm-copy row is removed with Mood runs.
| Saves tune the feed | "Turn off Saves tune the feed?" · "For you stops using saves. 'Because you saved' and 'Show less like this' are hidden. Shoppers keep their saves and can still reset." · **Turn off tuning** | "Turn Saves tune the feed back on?" · **Turn on tuning** |
| Weekly House drop | "Turn off Weekly House drop?" · "The drop is hidden in For you and on Houses. The schedule is kept." · **Turn off drop** | "Turn Weekly House drop back on?" · **Turn on drop** |
| House Style cards | "Turn off House Style cards?" · "No Style cards appear in For you. Houses are otherwise unaffected." · **Turn off Style cards** | "Turn House Style cards back on?" · **Turn on Style cards** |

AF6. **Settings surfaces:** each has one primary **Save changes**, ghost **Cancel**, and a quiet **Restore defaults** (fills the form; still needs Save). **Save changes** opens a confirm "Apply feed changes?" listing the changed values (old → new), primary **Apply**, ghost **Cancel** (Open Q20). Leaving with unsaved edits asks "Discard changes?". Settings stay editable while a feature is Off (they apply when it is turned on).
AF7. **Docked preview:** every settings surface shows the Interleave preview for its **unsaved** values, labelled "Preview · unsaved changes" (desktop: right column; tablet: below the form). The `/admin/feed` page shows "Preview · live".
AF8. Errors are inline on the field plus a summary at the top of the form; Save changes stays enabled and re-validates on press. Nothing is drag-only: every reorder also has visible **Move up / Move down** (A17c pattern).

### 8.1 Follow creators / Following tab
- On/Off only. Off = FC14. No settings, no Settings button.

### 8.2 Echo trail
- On/Off. **Refine chips:** a fixed vocabulary (engine-defined, not free text): Darker · Lighter · More tailored · More relaxed · Same colour · More minimal · Bolder · Warmer tones · Cooler tones · More layered. Admin ticks **up to 4** (a 5th tick is blocked with the inline note "Up to 4 chips"), then orders the picked chips (drag + Move up / Move down).
- Validation: with the feature On, at least 1 chip ("Pick at least 1 chip, or turn Echo trail off.").
- Default: Darker · Lighter · More tailored · More relaxed.

### 8.3 Fresh first
- On/Off. **New window:** segmented choice 24h / 3 days / 7 days (default 3 days). **Divider:** switch (default On).

### 8.4 Mood runs
*Amended 2027-01-01 (user), Search + Tags:* **Deleted.** Mood runs settings, list and editor are removed from admin.
- On/Off. **Frequency:** "At most 1 run per [N] cards", N = **24–48**, default **24** (Q27; rarer only).
- **Runs list:** rows with title, "N looks", start → end (Berlin), status badge (Draft · Scheduled · Live · Ended · Needs attention), reorder (drag + Move up/down), **Edit**, **Remove** (confirm "Remove this run?" · **Remove run** · Cancel). **Save changes** is the one primary on this page (frequency and run order); **Add run** is a ghost button *(Product, 2026-10-02 B12 clear)*. Empty: "No runs yet. Add your first run."
- **Run editor:** Title (required, ≤ 40), Looks picker (type-ahead over **published** looks by title or creator; thumb · title · creator), picked looks list with reorder and Remove, **5–6 looks** required, Start date/time and End date/time (required, start < end). Primary **Save changes**.
- Validation: "Add at least 5 looks" / "A run holds up to 6 looks" / "End must be after start" / "Title is required". Overlapping runs are allowed; list order decides rotation.

### 8.5 Saves tune the feed
- On/Off. **"Because you saved" frequency:** "At most 1 per [N] cards", N = 20–60, default **20**. Off = ST7 (Reset still shows to shoppers).

### 8.6 Weekly House drop
- On/Off. **Slot:** 2 / 3 / 4 (default 3).
- **Schedule:** a list of weeks (Mon–Sun, Berlin), current week first, up to 8 weeks ahead. Each week: **Pick a Line** (type-ahead over Lines from **Scouted, Live** Houses with ≥ 1 Style; rows: Line cover · Line name · House name), or empty. One Line per week. **Clear** removes a week's pick.
- Validation: a non-Scouted, non-Live, or empty Line cannot be picked (it does not appear). A scheduled Line that becomes ineligible shows "Needs attention" on its week and on the row.

### 8.7 House Style cards in feed
- On/Off (works under the global Houses switch: both must be on). **Frequency:** "At most 1 in every [N] cards", N = **12–24**, default **12** (Q27; rarer only, and never more frequent than the locked 1 in 8). **Earliest slot (no drop live):** 4–16, default **4** (cannot be earlier than the locked slot 4).
- **With a drop live:** the earliest slot is computed, not typed: **max(earliest slot, 9, drop slot + 8)**, shown read-only under the field, e.g. "With this week's drop at slot 3: first Style card at slot 11 or later." Drop slot 2 / 3 / 4 gives 10 / 11 / 12. Admin can push it later with the field, never earlier.
- Eligibility stays locked: Scouted Live Houses only, no same-House repeat within 24 slots. The House-item rule (P6) applies to Style cards and the drop together.

### 8.8 Interleave preview + validation
- A simple numbered list of **slots 1–24** for For you, one line per slot: slot number · type · short name (e.g. "3 · This week's drop · Atelier Noir — FW25", "8 · Editorial beat (locked)", "11 · House Style card", "20 · Because you saved", "24 · Run · Friday night linen"). Looks show as "Look". A note line marks where the Fresh-first divider would fall for an example returning shopper.
- **Persona toggle:** "Signed-in, returning, has saves" (default) · "Guest, first visit" (no Because row, no divider).
- Modules Admin moved or skipped show a quiet note on the line: "Style card moved 13 → 14 (needs 2 looks from the beat)", "Because skipped (within 2 looks of the Style card)", or "skipped (6-module cap)". A header line shows the count, e.g. "6 modules in slots 1–24 (max 6)".
- **Fixed rules, not settings:** P1 (lead), P2 (≥ 2 looks between modules), P3 (≤ 6 modules in any 24 slots), and P6 (≤ 1 House item in any 8 slots, drop included) have **no Admin control** and no Admin value can loosen them. Admin settings can only make modules **rarer or later**.
- **Validation (blocks Save changes):**
  - Every frequency field has a floor at the default: runs N ≥ 24, Because N ≥ 20, Style cards N ≥ 12. Lower values are blocked on the field ("Runs can't be more frequent than 1 per 24").
  - Style card earliest slot ≥ 4. With a drop live, the effective earliest slot is computed as max(earliest, 9, drop slot + 8) and cannot be typed lower, so the drop and a Style card can never collide or sit within 8 slots of each other.
  - Two modules can never be saved onto the **same fixed slot**. The only fixed slot is the drop (2–4), and nothing else may target 2–4 (runs start at ≥ 24, Because at ≥ 20, Style cards at ≥ 4 and ≥ 10 with a drop), so a collision is blocked by the field floors. If a future setting could collide, the error reads "Slot N is taken by [module]. Pick another slot."
  - Out-of-range values are blocked on the field.
- **Not an error:** settings that would ask for more modules than the rules allow simply produce "moved" or "skipped" notes in the preview. The shopper feed always passes P1–P6.
- **Runtime (never two modules in one slot):** the engine resolves by precedence (§9.2) and shifts the lower module forward or skips it. The preview shows the result. Reference engine + validator: `looktag-responsive-review/feed-engagement/interleave.py` (passes P1–P3 and P6 for the defaults and a sweep of 2,592 Admin setting combinations at 24 and 36 slots).
- Editorial beats are shown read-only ("locked") so Admin sees the real sequence (Open Q23).

### Admin layout
- **Desktop 1440:** `/admin/feed` in a centered column (max 720) of rows, then the preview list. Settings pages use the 1280 container: form left (7/12), docked preview right (5/12). Confirms are centered modals (480).
- **Tablet 834:** phone card anatomy in a single column (A13 pattern): each row is a card (title + status | switch, then description, Last changed, Settings). Preview is a vertical list below. Confirms are bottom sheets (max 600, G25a).
- **Phone:** same cards as tablet (supported, not separately boarded).

### Must not add (Admin)
Per-shopper targeting or A/B controls · free-text chip vocabulary · notification or email tools · any engagement booster (see §9.4) · a side nav · search/filter/sort on lists beyond the type-ahead pickers · prices.

---

## 9. Interleave, precedence, and banned patterns

### 9.1 Default interleave (For you, signed-in returning shopper with saves, all features on)

Resolved from the default settings with the v2 density rules (P2 ≥ 2 looks between modules · P3 ≤ 6 modules per 24 · P6 ≤ 1 House item per 8), the Q26 precedence (Lead > Drop > Mood run > Style card > Because you saved > Beat), and the Q27 defaults: drop slot 3 · Style cards earliest 4 (→ 11 with the drop), **1 in 12** · runs **1 per 24** · Because 1 per 20 · beats after every 6 looks (locked 5–7 band). *Amended 2027-01-01 (user), Search + Tags:* Precedence without Mood run: Lead > Drop > Style card > Because you saved > Beat; the runs default is removed.

| Slot | Content | | Slot | Content |
|---|---|---|---|---|
| 1 | **Lead look** (always) | | 13 | Look |
| 2 | Look | | 14 | Look |
| 3 | **This week's drop** (row) | | 15 | Look |
| 4 | Look | | 16 | **Editorial beat** (row; 6 looks after slot 8) |
| 5 | Look | | 17 | Look |
| 6 | Look | | 18 | Look |
| 7 | Look | | 19 | Look |
| 8 | **Editorial beat** (row; after 6 looks) | | 20 | **Because you saved** (row) |
| 9 | Look | | 21 | Look |
| 10 | Look | | 22 | Look |
| 11 | **House Style card** (drop slot + 8) | | 23 | Look |
| 12 | Look | | 24 | **Mood run** (row; 1 per 24) |
*Amended 2027-01-01 (user), Search + Tags:* Slot 24 is a normal look in the feed order; the Mood run row module is removed.

- **18 looks + 6 modules** in the first 24 (P3 at its maximum). Gaps between modules: 4, 2, 4, 3, 3 looks (P2 ≥ 2 ✓). House items at 3 and 11, 8 apart (P6 ✓). Validated by `interleave.py`.
- **Signed-in first appearances (Q27 check):** first **beat at slot 8**, first **Because you saved at slot 20**. Both are inside 24, so the 24–36 requirement is met. Slots 25–36: 27 Beat · 35 Style card (36 is a look). Later rhythm (checked to slot 96): Because at 20, 40, 62, 80; beats at 8, 16, 27, 43, 51, 65, 75, 86, 93. The longest gap between beats is 16 slots (27 → 43).
- **Order of the two Q27 steps:** runs 1 per 24 on its own was **not enough**. Because first appeared at slot 40, because the Style card at 19 blocked slots 20–24 under P2. So the Style card default also moved to 1 in 12, as instructed.
- The drop and the Style card come from **two different Houses** (same-House repeat within 24 is still banned). With no eligible Scouted House, Style slots become looks.
- Fresh-first divider: not a slot; for an example shopper it falls after the last new look (e.g. between slots 6 and 7).
- **Guest, first visit:** slot 20 is a look (no Because row) and there is no divider. Everything else is the same (5 modules). Guest beats fall at 8, 16, 27.
- **No drop this week:** 1 Lead · 4 Style · 8 Beat · 16 Style · 20 Because · 24 Run (5 modules, Style earliest falls back to 4). Guests: 1 Lead · 4 Style · 8 Beat · 16 Style · 19 Beat · 24 Run.
- **Feature off:** its slots become looks. Other modules keep their own target slots (they do not slide up); a lower module may take room that is freed.
- **Following, Echo lane, ~~creator run~~, creator page:** no modules at all. *(Amended 2026-12-09 (user): the creator run is dropped; this item is moot for it.)*

### 9.2 Placement rules and precedence
P1. Slot 1 is always the lead look.
P2. **At least 2 looks between any two modules** in the sequence (module slots differ by ≥ 3). This covers "a run is never next to a Style card". The lead look counts as a look.
P3. **Module cap:** at most **6 modules in any 24 consecutive slots**. Modules are placed in precedence order, so the cap is filled from the top and the lowest-precedence modules are the ones skipped.
P4. **Precedence** (highest first). Each module takes its target slot if it is valid; otherwise it moves forward to the next valid slot within its tolerance, else it is skipped for that cycle:
   1. **Lead look**: slot 1, immovable.
   2. **Weekly House drop**: Admin slot 2–4. Placed first, never moved (the narrowest window). Counts as a House item (P6).
   3. **Mood run**: target every N (default 24). Tolerance +3.
*Amended 2027-01-01 (user), Search + Tags:* Item 3 is removed; items 4–6 move up (House Style card, Because you saved, Beat).
   4. **House Style card**: target the earliest slot (with a drop live: max(earliest, 9, drop slot + 8)), then every N after the last placed or skipped target (default 4, or 11 with the default drop, then +12). Tolerance +3. The "1 in every N" window and P6 always hold.
   5. **Because you saved**: target every N (default 20). Tolerance +4. *(Moved above beats, Q26 resolved.)*
   6. **Editorial beat** (locked cadence target): after 6 looks since the previous beat (5–7 band). Placed last. If P2 or P3 blocks that slot, the beat waits for the next valid slot (the gap can stretch well past 7 looks; never fewer than 5 looks).
   7. **Fresh-first divider**: not a slot; never blocks or moves anything.
P6. **House items:** at most **1 House item (the Weekly drop or a Style card) in any 8 consecutive slots** (House item slots differ by ≥ 8). The drop counts. With a drop live, the first Style card's earliest slot is 9 or later (effectively drop slot + 8 = 10–12).
P5. **Grids (tablet/desktop):** tiles fill in sequence order. A row module renders at the next row boundary at or after its slot; later tiles complete the current row first. Two row modules always have at least one tile row between them (the lower-precedence one waits). A Style card never sits in the tile row directly above or below a mood run row (it swaps with the next look tile), and never two Style cards in one row (H20). Admin's preview is the sequence; Design proves the 4-col rendering in X-D2.

### 9.3 Admin ranges (quick reference)
| Setting | Range | Default |
|---|---|---|
| Fresh first window | 24h / 3 days / 7 days | 3 days |
| Fresh first divider | On / Off | On |
| Echo refine chips | 1–4 from the fixed list, ordered | Darker · Lighter · More tailored · More relaxed |
| Mood run frequency | 1 per 24–48 (floor = default) | 24 |
| Mood run size | 5–6 looks | — |
*Amended 2027-01-01 (user), Search + Tags:* The "Mood run frequency" and "Mood run size" rows are removed.
| Because you saved frequency | 1 per 20–60 (floor = default) | 20 |
| Weekly drop slot | 2–4 | 3 |
| Style card frequency | 1 in 12–24 (floor = default; locked limit 1 in 8) | 12 |
| Style card earliest slot | 4–16 (with a drop live: max(value, 9, drop slot + 8), read-only) | 4 (11 with the default drop) |

### 9.4 Banned anti-patterns (do not exist; no Admin setting, flag, or code path)
- **Autoplay:** no auto-advancing runs, rows, carousels, or video; nothing moves unless the shopper moves it.
- **Streaks:** no visit streaks, "days in a row", or progress meters.
- **Fake scarcity:** no "only N left", "selling fast", "N people viewing", or invented demand.
- **Countdowns:** no timers, "ends in", "last chance", or expiring Undo (the drop and Show less carry no time pressure).
- **Nag notifications:** no push, email nudges, "come back" prompts, re-engagement banners, app-icon badges, or numeric red badges. The only signal is the Following dot (FC12).
- Also out: follower / like / save counts, confetti or reward animations, confirmshaming copy ("No thanks, I hate style"), infinite padding of Following with unrelated content.

Admin cannot turn these on because they are never built. Any future request for them is a new product decision, not a setting.

---

## 10. Frame list for Design

IDs are new. Phone 390 × 844, tablet 834, desktop 1440. 1194 inherits desktop (no frames). Account gates reuse the existing G21 sheet/modal (Y-D5) and are annotated, not reboarded, unless listed.

### Feature 1: Follow creators + Following (12)
| Breakpoint | Frames |
|---|---|
| Phone | FC-P1 For you with For you · Following tabs + Follow on lead caption · FC-P2 Following feed (look + "N new Styles in [Line]" card) · FC-P3 Following empty (signed-in) · FC-P4 Guest Following + "Sign in to follow" sheet · FC-P5 Creator page |
| Tablet | FC-T1 Following 2-col with tabs + new dot · FC-T2 Creator page |
| Desktop | FC-D1 For you with tabs, new dot, Follow on lead · FC-D2 Following 4-col (looks, New Line, New Styles cards, end line) · FC-D3 Following empty + guest variant (pair) · FC-D4 Creator page (annotate Following state + own page) · FC-D5 Look detail with kicker Follow (based on L-D1) |

### Feature 2: Echo trail (6)
| Breakpoint | Frames |
|---|---|
| Phone | ET-P1 Echo lane open with 2×2 refine chips · ET-P2 Darker + More relaxed selected, trail with one Back one step *(also MLT-P1 look detail at rest and MLT-P2 lane open on the More like this board)* |
| Tablet | ET-T1 Echo lane, chips selected + trail with Back one step |
| Desktop | ET-D1 Echo lane open with chips · ET-D2 chips selected + trail with Back one step · ET-D3 Look detail, Echo pressed, lane expanded below the split with chips on top *(at rest: MLT-D1, no chips, no lane)* |

### Feature 3: Fresh first (3)
| Breakpoint | Frames |
|---|---|
| Phone | FF-P1 Divider at the top edge of the first older snap |
| Tablet | FF-T1 Divider row in the 2-col grid |
| Desktop | FF-D1 Divider row in the 4-col grid |

### Feature 4: Mood runs (4)
*Amended 2027-01-01 (user), Search + Tags:* These run frames are retired with Mood runs.
| Breakpoint | Frames |
|---|---|
| Phone | MR-P1 Run card on its title card · MR-P2 Run mid-swipe "3 of 6" |
| Tablet | MR-T1 Run row |
| Desktop | MR-D1 Run row with Previous / Next + counter |

### Feature 5: Saves tune the feed (7)
| Breakpoint | Frames |
|---|---|
| Phone | ST-P1 "Because you saved" snap · ST-P2 Show less + Undo line · ST-P3 You → Profile Reset row + confirm sheet |
| Tablet | ST-T1 "Because you saved" row |
| Desktop | ST-D1 "Because you saved" row · ST-D2 Look detail Show less + Undo · ST-D3 You → Profile Reset row + confirm modal |

### Feature 6: Weekly House drop (6)
| Breakpoint | Frames |
|---|---|
| Phone | WD-P1 Drop in feed (slot 3) · WD-P2 Houses tab with the drop directly below the first Scouted row *(amended 2026-10-11, #96; frame to be reworked)* |
| Tablet | WD-T1 Drop row in feed · WD-T2 Houses index with drop |
| Desktop | WD-D1 Drop row in feed · WD-D2 Houses index with drop |

### Cross-feature (3)
| Breakpoint | Frames |
|---|---|
| Phone | X-P1 For you with all six features off (no tab row, looks + beats only) |
| Desktop | X-D1 For you with all features off (the "For you" heading stays; only the For you · Following tabs go — Product, 2026-10-02 B37 clear) · X-D2 Default interleave proof: first 24 slots rendered in 4-col, annotated with slot numbers |

### Admin: Feed & discovery (16)
| Breakpoint | Frames |
|---|---|
| Desktop | AF-D1 Admin hub with Feed & discovery row · AF-D2 `/admin/feed`: 7 rows (mixed On/Off/paused/needs attention, Last changed) + live preview · AF-D3 Switch confirm modal (annotate all 7 copies) · AF-D4 Echo trail settings (chip picker + order) · AF-D5 Fresh first settings · AF-D6 Mood runs list · AF-D7 Run editor (look picker + dates) · AF-D8 Saves tune settings · AF-D9 Weekly drop settings (week schedule + Line picker + slot) · AF-D10 Style card settings · AF-D11 Preview with a blocked slot collision + "moved" notes · AF-D12 "Apply feed changes?" confirm with change summary | *Amended 2027-01-01 (user), Search + Tags:* `/admin/feed` shows 6 rows; AF-D6 Mood runs list and AF-D7 Run editor are retired.
| Tablet | AF-T1 `/admin/feed` cards + preview list · AF-T2 Switch confirm sheet · AF-T3 Run editor (single column) · AF-T4 Weekly drop settings (single column) |

**Total: 57 frames** (shopper 41: phone 16 · tablet 8 · desktop 17; Admin 16: desktop 12 · tablet 4).

---

## 11. Locked-doc touchpoints (to amend only after this doc is user locked)

| Locked rule | Change needed |
|---|---|
| H6 / Home "soft kicker, not filter chips" | Optional refine chips (≤ 4) at the top of the Echo lane, below the photo, only after Echo is tapped, plus trail (§3). They reweight, not filter. |
| H8 + Home Open 4 (sticky Echo allowed) | Retire the sticky allowance: Echo is never sticky. *(Applied 2026-10-11, #92.)* |
| H10 beats | Cadence target unchanged (after 6 looks), but beats are now the lowest-precedence module and obey P2 (≥ 2 looks from any module) and P3 (6 per 24), so a gap can stretch past 7 looks. With the Q27 defaults, the longest signed-in gap in the first 96 slots is 16 slots. |
| H11 creator run | ~~Kept on the Home lead; the run header links to the creator page. Look detail kicker → creator page.~~ **Superseded — Amended 2026-12-09 (user):** no creator run; tapping the creator anywhere, including the Home lead kicker and Look detail kicker, opens their `/@username` profile. |
| H20 Style cards | Adds "never before slot 4", the House-item rule (≤ 1 drop or Style card per 8 slots; first Style card ≥ 9 with a drop), and Admin control (rarer/later only). |
| G10 / G35b | For you · Following are underline tabs at **every** size, including phone (Open Q24). |
| HS2 (Scouted always leads) | HS2 stands unchanged: Scouted leads, and the Weekly drop row sits directly below the first Scouted row *(amended 2026-10-11, #96; was "above Scouted")*. |
| A5 / A5a hub | Hub gains the **Feed & discovery** row (§8). |
| Y7 (no settings) / You kill "settings junk" | One exception: **Reset feed tuning** row. Plus optional one-line Bio (Open Q6). The You kill of a "Following list" and "Creators hub" stays. |
| 1.7 "creator circle rail", "peek strip" | Not added: the creator page is a page, not a rail; run and Because rows are feed modules with a header, not a persistent strip. |

---

## 12. Open questions (Product defaults until the user rules)

| # | Question | Default |
|---|---|---|
| Q1 | Notifications for Following | **None in Phase 1.** In-app dot on the Following tab only. No push, no email. |
| Q2 | Dot shows a number? | No. Plain dot; count only in the accessible name. |
| Q3 | Creator page when Follow creators is off | Page stays reachable without Follow (no broken links). Alternative: hide pages too. |
| Q4 | Kicker tap target | ~~Home lead: creator run (locked H11), run header links to the creator page. Look detail: creator page.~~ **Superseded — Amended 2026-12-09 (user):** Home lead and Look detail: the creator's `/@username` profile. No creator run. |
| Q5 | Follow on grid tiles | No. Lead caption, Look detail, creator page only. |
| Q6 | Creator bio source | Optional one line (≤ 120 chars) via a single Bio field in You → Profile; hidden when empty. ~~Initials avatar (upload stays Later).~~ *(Amended 2026-12-09 (user), #248 spec as shipped: the creator page avatar shows the photo when one exists; otherwise a letter fallback, the first letter of the display name, uppercased.)* |
| Q7 | Guest sees the Following tab? | Yes, with the guest state and **Sign in** → "Sign in to follow". |
| Q8 | Following batching for Styles | Styles added to the same Line within 24h collapse into one card. |
| Q9 | Echo chips on Look detail Echo too? | Yes, same chips and trail. |
| Q10 | Trail depth | 4 steps; at the cap a chip replaces the last step. |
| Q11 | Fresh-first divider for guests | No. Returning signed-in shoppers only. The boost applies to everyone. |
| Q12 | What counts as "last visit" | Start of the previous session (a session ends after 30 min idle). |
| Q13 | Shopper-facing run label | Kicker **RUN** + title; never the word "mood". | *Amended 2027-01-01 (user), Search + Tags:* Deleted: runs are removed.
| Q14 | Run counter on grids | Position of the right-most fully visible look ("4 of 6"). |
| Q15 | Where "Show less like this" lives | Because row header + Look detail (signed-in, opened from For you). Not on every tile. |
| Q16 | Reset scope | Clears save-based tuning and Show-less choices. Keeps saves and follows. |
| Q17 | Drop week boundary | Monday 00:00 – Sunday 23:59 Europe/Berlin. |
| Q18 | Drop on Houses tab | One row directly below the first Scouted row *(amended 2026-10-11, #96; was "above the Scouted section")*. |
| Q19 | Drop Line becomes ineligible mid-week | Hide immediately, flag Admin, no auto-replacement. |
| Q20 | Confirm on settings saves (not just switches) | Yes: "Apply feed changes?" with old → new values. |
| Q21 | Feed & discovery on the hub itself or a sub-page | One hub row → `/admin/feed` sub-page (keeps the hub short). |
| Q22 | When changes reach shoppers | Next feed load. Nothing removed mid-scroll. |
| Q23 | Should editorial beats join Feed & discovery? | Not in this pass: beats stay locked (5–7), shown read-only in the preview. |
| Q24 | Phone tab style for For you · Following | Underline tabs (G10) at every size, not phone pills. |
| Q25 | Following includes non-Scouted Houses? | Yes, any Live House the shopper follows. Scouted is required only for the drop and Style cards. |
| Q26 | "Because you saved" was crowded out at default settings | **RESOLVED 2026-10-02 (Product):** precedence is now Lead > Drop > Mood run > Style card > **Because you saved > Beat**. Superseded in part by Q27 (run default now 1 per 24). | *Amended 2027-01-01 (user), Search + Tags:* Precedence without Mood run: Lead > Drop > Style card > Because you saved > Beat.
| Q27 | Beats starved for signed-in shoppers deep in the feed, and Because appeared late | **RESOLVED 2026-10-02 (Product):** Mood run default is **1 per 24** (range 24–48, rarer only). Runs alone weren't enough (Because still first at 40), so the Style card default is also **1 in 12** (range 12–24). Precedence unchanged. Signed-in defaults: first beat at 8, first Because at 20, beats keep coming every 8–16 slots. | *Amended 2027-01-01 (user), Search + Tags:* The Mood run default and range are removed; Style card and Because defaults are unchanged.

---

## 13. Success signals (non-addictive)
Follow rate on creator pages · share of sessions that open Following · Save rate per 100 looks · Shop taps per session · weekly returning shoppers · Show-less and Reset rates (watched as health checks, not minimised). **Not** a target: time in app or scroll depth.
