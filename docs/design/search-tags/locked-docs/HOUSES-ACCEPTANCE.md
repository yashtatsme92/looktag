# Houses — Scouted-first — Product acceptance (USER LOCKED)

**Status:** USER LOCKED · 2026-09-26 · after Product PASS re-clear · soft Scouted accent left as-is  
**Amended 2026-10-02:** Houses are standalone (Lines & Styles). See the model section below. Frames that touch House↔Look need Design rework, then a user re-lock.  
**Amended 2026-10-02 v2:** Looks may point to Styles through Style-linked pins and feed Style cards. There is still no look-level House attribution, and Houses never list or count looks. See "Looks → Styles links".  
**Creative lead:** **Scouted-first**  
**Phone-first** · Playfair Display + Figtree · Ink grey-only · no prices  
**Path:** after You USER LOCK · **Admin last / separate board**

## Locked context
Home Echo · Look+Shop · Create · You (Saved 2-col + hangtag size) USER LOCKED.  
Tabs: **Looks · Houses · Create · You** *(amended 2026-10-02: Houses is a top-level tab. Three tabs, Looks · Create · You, when Admin turns the global Houses switch off)*.  
Account sheet DNA locked (Continue with email · multi-entry · cancel returns · resume action).


## Houses model: Lines & Styles (amended 2026-10-02, user correction)

**Status:** Product amendment. It supersedes any House↔Look rule in this doc. Affected locked frames are listed in `/workspace/looktag-responsive-review/houses-lines-styles/CHANGE.md` and need Design rework, then a user re-lock.

**Terms (final):** a **House** is a design label. It is a **separate entity from Looks**. A House adds its own designs, called **Styles**. Styles are grouped into **Lines** (Line A holds Style 1, Style 2, …). "**Pieces**" is reserved for the shoppable items pinned in looks and is never used for House content. The old House "Collections" are now **Lines**.

- **Separation (v2, see H-SEP v2 below):** there is no House attribution at the look level. The kicker, caption, and look card are creator-only (**CREATOR**), with no House name. Looks may point to **Styles** only through Style-linked pins and feed Style cards. Houses never list, count, or link to looks, and House pages show only their own Lines and Styles (no "looks by this House"). *Amended 2027-01-02 (user), Look card D:* Look cards on House detail use look card D. Look cards in grids and rails use look card D: 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline; 2-digit catalogue index (position in the current grid, restarts per grid, tab or section) in Figtree 11pt #666666; full title in Playfair Display regular 16pt with balanced wrap, never truncated; @handle where creators mix; rows aligned at the top. Feature cadence: two full regular rows, then one feature block, only once a grid has one full cycle: phone (2 col) cycle 5, features at 05, 10, 15, full width; tablet (3 col) cycle 9, features at 07, 16, 25; desktop (4 col) cycle 13, features at 09, 22, 35. Shorter grids use plain D cards. No prices, no follower counts. Look cards stay creator-only, with no House name.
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
- **Control:** the Admin hub's **Houses** row carries a **Houses section** On/Off switch (44 × 26) with a status line ("On · visible to shoppers" / "Off · hidden from shoppers"). Every flip needs confirmation:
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
- **Frequency cap (default):** at most **1 Style card in every 8 cards**. Never the lead look, never two Style cards in the same grid row or back to back, and none in the Echo lane or a creator run (open Q11) *(Amended 2026-12-09 (user): the creator run is dropped; this exclusion is moot)*.
- **Eligibility:** Styles from **Scouted, Live** Houses only. A Disabled House, or one that is not Scouted, never appears. The same House does not repeat within 24 cards.
- **Global switch off:** no Style cards appear anywhere, and Style-linked pins fall back to plain pins.

**Open questions (defaults):**
8. Style-linked pin with retailer offers. **Default:** both. The Style name replaces the piece name, House small, ghost **View Style**, and retailer Shop offers stay as today (one primary rule unchanged).
9. Who may link a pin to a Style. **Default:** any creator, to any Live House's Style. Houses get no approval step in Phase 1.
10. Feed card label. **Default:** "House". It switches to "Sponsored" only if paid placement is introduced (not in Phase 1).
11. Frequency cap. **Default:** ≤ 1 in 8 cards, never the lead, never adjacent, and not in the Echo lane or creator run *(Amended 2026-12-09 (user): the creator run is dropped; this exclusion is moot)*.
12. Feed Style card eligibility. **Default:** Scouted Live Houses only, with no same-House repeat within 24 cards.

## Creative
Houses is **editorial discovery of labels**, led by **Scouted** (Looktag-picked) — clothes and covers first, not a directory, not Rank, not Admin.  
Scouted section sits above everything else. House cards are clothes-forward (House cover image, never a look, + scarce Playfair name + quiet Scouted mark).  
Follow is the only gated action on this board; browse is guest-open.

## IA — Scouted-first

### Entry (Phase 1 — Houses tab)
1. **Houses tab** *(amended 2026-10-02)*: the 2nd primary nav item (**Looks · Houses · Create · You**), as a bottom tab on phone and in the top bar on tablet and desktop. Opens the Scouted index. ~~Scarce Looks header control~~ is removed (replaced by the tab). It is hidden when the global Houses switch is off.

~~From a look (kicker)~~: **removed (2026-10-02).** Looks carry no look-level House name or link.
2. **Style-linked pin** *(v2)*: in Look + Shop, a pin linked to a Style opens **Style detail** (View Style).
3. **Feed Style card** *(v2)*: Style cards in the For you feed (Scouted Houses only, ≤ 1 in 8, never the lead) open **Style detail**.

All three entries are hidden when the global Houses switch is off.
No Houses entry on You · Create · Look detail · Looks page header.

### Scouted index (`/houses`)
- Default land: **Scouted houses** first (mark + short Figtree line: picked by Looktag).
- Below: **More houses** (non-scouted), same card DNA, quieter section title.
- Cards: large cover (House cover image from House manage; fallback = first Style image of the first Line; then a Playfair name-mark tile; **never a look**) · 2-col phone · generous gutter (~12px) · scarce name · Scouted mark when true · tap → House profile.
- **No mood chip filter** on Phase 1 Houses (Home already demoted moods). *Amended 2027-01-01 (user), Search + Tags:* Moods are removed; no mood chips.
- **No House rank** block on this board.

### House profile
- Hero: House cover image or House mark (never a look) · Playfair name · Scouted mark if true · short city / one-line bio optional scarce.
- Primary action: **Follow** (signed-in fills; guest → same account sheet, context “Sign in to follow”). Cancel → same profile. Success → resume Follow (filled).
- Body: the House's **Lines**, 2-col Line cover cards (Line name + first Style image, 3:4) in manage order. Tap → **Line view** (that Line's **Styles**, 2-col 3:4 tiles, Style name only). Tap Style → **Style detail** (see model). No House looks, ever.
- Empty: "No Lines yet." (one calm line under the hero; Follow still works).
- Back → prior (Scouted index; Line view → profile; Style detail → Line view).

### Guest vs signed-in
| | Guest | Signed-in |
|---|---|---|
| Scouted index | Full browse | Same |
| House profile · Line · Style detail | Full browse (Lines → Styles) | Same |
| Follow | → account sheet | Follow / Following toggle |
| Save a Style | Out (Phase 1, deferred) | Out |
| Apply to be a House | Out (Admin / later) | Out |

Looks carry no look-level House attribution. Style-linked pins and feed Style cards (v2) open Style detail. Shop / Save on looks follow Look+Shop rules (guest shop; Save gates).

## Auth (reuse — do not redesign)
Same bottom **Continue with email** sheet. Entry line for this board: **Sign in to follow**.  
Annotate on all-states that Follow joins Save / Publish / Save draft / You as multi-entry. Social later.

## Phase 1 must vs later

**Must:** Houses tab (Looks · Houses · Create · You) · global Houses switch off-state (nav back to three, calm unavailable page) · Scouted-first index · House profile + Follow gate · Lines on profile → Line view (Styles) → Style detail · empty states (no Lines / empty Line hidden) · guest browse · Ink / type / 44px / space scale  

**Later / separate:** Admin · Apply · House rank · mood filters on Houses · Following list on You · Save a Style · per-Style shop links · desktop essay · Creators-as-Houses merge · paid / "Sponsored" Style placement · Houses listing or counting looks (not planned) *Amended 2027-01-01 (user), Search + Tags:* Mood filters stay out; moods are removed.

## Frames (board 6 + all-states)
1. **Scouted index** — Scouted section + More houses (2-col covers)
2. **House profile** — Scouted house, Follow idle (signed-in or annotate)
3. **Follow gate** — guest Follow → account sheet (“Sign in to follow”)
4. ~~Entry from look~~ — **retired 2026-10-02** (no look-level House name; v2 Style-linked pins / feed Style cards are boarded on Look + Shop and Home)
5. **Houses tab active**: tab bar Looks · **Houses** · Create · You on the Scouted index *(rework of h5: the header link is gone, and look kickers show CREATOR only)*
6. **Post-auth resume** — House profile Following filled
7. **Line view** — one Line's Styles (2-col) *(new, 2026-10-02)*
8. **Style detail** — images, name, Line · House links, description, optional **Visit [House]** ghost *(new)*
9. **Empty states** — House with no Lines (profile) *(new)*
10. **Houses off** *(new)*: tab bar back to Looks · Create · You, plus the direct-URL page "Houses aren't available right now" · **Back to Looks**
11. **All-states** — phones on one board + eng notes (Houses tab entry, switch-off state, kill list, Admin out, Disabled hides House + Lines + Styles)

Optional soft: empty Scouted (no scouted yet).

## Kill list
A Houses link in the Looks page header (replaced by the tab) · Houses tab visible while the global switch is off · Rank / House rank on index · mood pills on Houses · Apply CTA in consumer chrome · Admin chrome · prices · dual primaries · settings dump · Echo peel chrome on Houses · Instagram stamp micro-grid · full-page login as Houses home · Scouted buried under Rank or filters · **look-level House attribution (kicker, caption, look card)** · a Style card as the lead, back to back, or labelled "Ad" / "Sponsored" (unless paid) · Style cards or Style-linked pins while the switch is off · **House looks grid / "looks by this House"** · a look used as a House cover · "Pieces" or "Collections" wording for House content · prices, Shop, or pins on Styles *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; the header search icon is allowed.

## Open defaults (Product locked for boarding — challenge only if broken)
1. **Cover-led 2-col** House cards on index (not list-of-names, not 3+ stamp cols on phone).
2. ~~House name on look~~ → **superseded 2026-10-02:** no House name at the look level. Look kicker = CREATOR only. *(v2: a Style-linked pin may show the House name small next to its Style name.)*
3. ~~Looks → Houses header control~~ → **superseded 2026-10-02:** Houses is the 2nd nav item (Looks · Houses · Create · You).
4. **Follow** copy = Follow / Following (not Subscribe / Scout).
5. **Scouted mark** = existing Scouted language (flag/mark), quiet beside name — not a hero banner takeover.
6. Apply, Rank, Admin = **out** of consumer chrome; annotate on all-states only. **Lines** (ex-Collections) and **Styles** are **in** Phase 1 on the public profile.

## Success (clear)
Guest opens Houses from the Houses tab · Scouted leads · House profile shows Lines → Styles, no looks · no look-level House attribution (Style-linked pins / feed Style cards → Style detail) · Follow uses shared sheet · kill list absent · tabs Looks · Houses · Create · You (three when the switch is off) · eng-readable · ready for user lock then eng brief

## Out of scope this board
Admin (last, own board) · Rank · You/Home/Create/Look re-litigation · desktop Houses · eng handoff until user locks Houses

## Product clear

**PASS WITH GAPS** (Principal product · 2026-09-26) → **gaps fixed** → **PASS re-clear** (Principal product · 2026-09-26) → **USER LOCKED**.

| Gap | Fix |
|---|---|
| Hard 1 — Scouted index `Draft not found` (`86d51001-…`) | NEW draft **`573f6208-22d2-4a9d-bbcd-e33fffe4495f`** titled `Houses / 1 Scouted index` · preview HTTP 200 · old id superseded |
| Soft 2 — Eng/Annotate in phone chrome | Scrubbed `Eng:…` / `Annotate:…` / via-chip rows from Follow gate · Entry from look · Looks→Houses · all-states **phone crops** · board Eng notes legend kept · scarce Houses + quiet House name kept |

**Credits:** 0 (`import-design-draft` / `--into` only · no iterate).

**Drafts after fix:** houses1 `573f6208…` v1 · houses3/4/5/all-states v2 · houses2/6 unchanged v1. All-states embeds Scouted inline (no draft-id link sync needed).

## User lock

**USER LOCKED** (Oh! SomeGuy · 2026-09-26) after Product PASS re-clear.

Locked frames:
- Scouted index: `573f6208-22d2-4a9d-bbcd-e33fffe4495f` — **rework** (Houses tab active in tab bar; cover source)
- House profile: `63e9cc29-dd85-4f8c-ad0a-7424fd5a5216` — **rework 2026-10-02** (House looks → Lines)
- Follow gate: `210e347a-5375-49e0-b676-79357d45c352` — **rework** (tab bar; profile behind shows Lines)
- Entry from look: `c8dadc2d-23e5-4c94-9387-bb1ce3959bb6` — **retired 2026-10-02** (the kicker House link is gone; v2 entry from a look is a Style-linked pin, boarded on Look + Shop)
- Looks→Houses: `a18f9b8f-f3b1-47a1-b6e4-7bb559f53ce9` — **rework → "Houses tab active"** (header link replaced by tab; look kicker drops House name)
  *(Note 2026-10-11: retired drafts `c8dadc2d` and `a18f9b8f` are still served by the preview host and are retired. Do not use them.)*
- Following: `95f7f743-9215-415c-9437-8e0db14ff964` — **rework** (profile body → Lines)
- All-states: `a10f052c-199d-4811-975b-559695ff063d` — **rework** (entry paths, new Line / Style / empty frames)

Soft Scouted title accent (slightly blue vs Ink grey) left as-is — non-blocking.

**Next:** Admin last (separate board) · Product IA brief in flight.

