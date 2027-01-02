# Looktag Phase 1: Responsive pattern (tablet + desktop)

**Status:** USER LOCKED per Principal product's record: responsive boards 1 to 6 locked 2026-09-29 (#57 to #62); Houses Lines/Styles locked 2026-10-02; feed engagement pack (57 frames plus AF-D11b) locked 2026-10-02 22:44 (#63). *(recorded 2026-10-11, #95)* · originally a design proposal 2026-09-26 (Europe/Berlin), set on boards 1 (Home + Echo) and 2 (Look + Shop).
**Source of truth:** `RESPONSIVE-ACCEPTANCE.md` (Product). If this doc and the AC disagree, the AC wins. If the AC and a locked phone AC disagree, the phone AC wins.
**Drafts:** see `resume.json → responsive`. Review boards: Home `27178cd2…`, Look + Shop `191574be…`.

---

## 1. Breakpoints

| Name | Range | Boarded at | Layout |
|---|---|---|---|
| Phone | < 768 | 390 × 844 | The locked phone boards, unchanged. |
| Tablet | 768–1023 | 834 × 1194 portrait | Phone model, widened: top bar, 2-col grids, bottom sheets. |
| Desktop | ≥ 1024 | 1440 × 900 | Top bar, 12-col grid, content max 1280 centred, min side margin 32. |
| Tablet landscape | 1194 × 834 | Proof frame on Look + Shop only (Home also has H-L1 for 3-col) | Uses the **desktop** layout, including on touch. |

There are only three layouts, with no "large tablet" or "wide" variant. Each frame fills its own viewport width, and there are no fake bezels or letterboxing.

## 2. Navigation

- **Phone:** bottom tab bar, **Looks · Houses · Create · You** *(amended 2026-10-02; Looks · Create · You when the global Houses switch is off)*.
  - *Amended 2027-01-01 (user), Search + Tags:* Native header keeps the approved italic wordmark on the left (Home right cluster: Saved then Search). Web search opens from a round header search icon.
- **≥ 768:** a slim top bar, **60px** (a 44px target plus 8/8), sticky, with a hairline bottom border and no shrink on scroll. It never grows.
  - Left to right: **Looktag** wordmark (Playfair Display italic, **24px**, links to `/`), then **Looks · Houses · Create · You** as text tabs (Figtree 14/600, 44px targets). With the global Houses switch off: **Looks · Create · You**.
  - Nothing else goes in it: no search, no Admin, no separate Sign in, no "Get the app", no 5th item. *Amended 2027-01-01 (user), Search + Tags:* One round 44pt search icon button at the right end of the top bar is allowed (RESPONSIVE G7); no always-visible search field.
  - **Active tab:** ink colour **plus** a 2px ink underline, with `aria-current="page"`. It is never marked by colour alone. A weight change (inactive 500 / active 600) is optional; the underline + colour is the required pair (Product ruling 2026-09-26).
  - **Signed in:** You shows the 24px initials avatar next to the "You" label (the accessible name stays "You"). Avatar-only is allowed at 768–1023.
  - **Guest You:** routes to **You · Saved (guest empty)**. Its primary **Sign in** opens the account sheet (tablet) or modal (desktop). Tapping You never opens the sheet directly and never opens a full-page login.
- **Houses entry** *(amended 2026-10-02)*: the **Houses** nav item (2nd tab on phone, 2nd top-bar item at ≥ 768). The right-aligned Looks page header link is **removed**. Looks carry no look-level House name (kicker CREATOR only). The v2 exceptions are Style-linked pins and feed Style cards, both of which open Style detail. When the global Houses switch is off, the item disappears and Houses URLs show "Houses aren't available right now" · **Back to Looks**.
- **Exceptions (for later boards):** `/house` shows the wordmark plus an optional "Back to Looktag" only. `/admin` uses the normal bar with You active.

## 3. Grid and columns

| | Tablet 768–1023 | Desktop 1024–1279 (incl. 1194) | Desktop ≥ 1280 (1440) |
|---|---|---|---|
| Side margin | 24 | 32 min | centred 1280 |
| Gutter | 16 | 24 | 24 |
| Look tile grids (Home, Echo, Houses) | **2** | **3** | **4** |
*Amended 2027-01-02 (user), Look card D:* Look cards in grids and rails use look card D: 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline; 2-digit catalogue index (position in the current grid, restarts per grid, tab or section) in Figtree 11pt #666666; full title in Playfair Display regular 16pt with balanced wrap, never truncated; @handle where creators mix; rows aligned at the top. Feature cadence: two full regular rows, then one feature block, only once a grid has one full cycle: phone (2 col) cycle 5, features at 05, 10, 15, full width; tablet (3 col) cycle 9, features at 07, 16, 25; desktop (4 col) cycle 13, features at 09, 22, 35. Shorter grids use plain D cards. No prices, no follower counts.
| You · Saved | 3 | 4 | 4 |
| You · Drafts | list / rail at every size | ← | ← |

- Tiles keep the phone **3:4** portrait ratio. Wider screens add columns. They never stretch tiles or grow chrome.
- Plates never run edge to edge on desktop. They sit in the container, height-capped to the viewport minus the top bar.
- Spacing uses 4 / 8 / 12 / 16 / 24 / 32 / 48 only. Radius: controls 12, cards/plates/sheets 24, nested panels 16. The 16 is the existing `radius-lg` token in `design-system.md` §5 ("Nested panels", outer = inner + padding), not a new token.
- Type sizes don't change. Playfair screen titles cap at 36, and titles wrap to about 2 lines without an ellipsis.

### Home + Echo (board 1)
- **Tablet:** page header (For you), then the lead look at full width, capped at about 60% of the viewport (716px at 834×1194), with the A′ caption on the plate, **Echo** plus **Save**, and the phone edge-peel. The swipe also opens Echo. Then a **2-col** grid.
- **Feed Style cards (v2):** same 3:4 footprint as a look tile, but an inset image on a hairline-framed ground card, a small HOUSE label, the Style name in Playfair, and the House name in Figtree. No Save or Echo. ≤ 1 in 8 cards, never the lead, never in the same row as another, none in the Echo lane. Scouted Houses only, and none when Houses is switched off.
- **Desktop:** a portrait lead plate spans **2 columns**. The A′ caption (kicker CREATOR, Playfair title, hairline, "N pieces"), **Echo** (ghost hangtag) and **Save** sit off-plate in the adjacent columns, bottom-aligned. Then a **4-col** grid (3-col at 1024–1279, where the lead spans 2 and the caption takes the third).
- **Lead crop at 1024–1279:** the viewport height cap makes the 2-of-3-col lead about **1.1:1**, so the image anchors to its top focal band: `object-position: center 20%` (never center/center). Heads and faces are never cut. At ≥ 1280 the lead stays portrait and uses the look's own focal point. See H-L1 `b16418e0` v2.
- **Echo:** a visible ghost hangtag control on the **lead look only**, never on tiles, and **never sticky** *(amended 2026-10-11, #92)*. Echo opens the lane: the soft kicker "More like this", the source look stays as the lead, and the grid is reweighted. **Back (For you)** returns to the same lead and scroll position *(stay-on-look, #94; a reload or deep link into a look makes Back go to Home For you at the top with no error or empty state; amended 2026-10-11, #94)*.
- **Tiles:** quiet A′ caption on a soft vignette, with the **Save** hangtag (ghost) at rest. No Echo or Share on tiles. *Amended 2027-01-02 (user), Look card D:* Look tiles use look card D: index, full Playfair 16pt title and @handle below the photo instead of the vignette caption; Save hangtag rules unchanged.
- **Beat:** one full-width row every 5–7 looks, with the kicker "From the edit" and a Playfair italic one-liner. Never a chip row.
- **States:** a loading skeleton at the final column count (3:4, grey, no shimmer under reduced motion). Empty is one calm line plus ghost **Browse all styles**. Error is one calm line plus **Try again**.

### Look + Shop (board 2)
- **Desktop ≥ 1024 (incl. 1194):** **Back** row, then a split. The plate with pins takes **7/12** on the left, sticky and capped to the viewport. A **persistent shop panel** takes **5/12** on the right. **Echo** ("More like this") runs full width below the split in the Home tile DNA (4-col at 1440, 3-col at 1194) and keeps loading on scroll. *(Amended 2026-12-10 (user): one kicker on every surface, "More like this", including look detail.)*
- **Tablet portrait 834:** the phone model. Back plus a Save · Echo · Share ghost hangtag row, a full-width plate with pins and an on-plate caption, and a bottom bar with **Shop only** (no Echo) *(amended 2026-10-11, #92)*.

## 4. Shop dock → sheet → panel rule

| | Phone | Tablet 768–1023 | Desktop ≥ 1024 |
|---|---|---|---|
| Shop dock | bottom dock / sheet | **bottom sheet capped at 600, centred**, rounded top corners, content fills the sheet's own 24 padding, about 420 high in spotlight; photo and pins visible above and beside it | **persistent right panel** (5/12). Not an overlay and not dismissible |
| Pin piece card | over the look | **compact floating card, max 360**, anchored beside the selected pin (right if there's room, else left), vertically centred on it, never covering the pin, kept above the sheet top | leads the right panel |

**Tablet portrait is a bottom sheet, not a narrow panel (decided).** At 834, a side panel would squeeze the plate to about 480px, making the pins too small to tap and breaking look-is-hero. The half-height sheet keeps the plate full width with the pins visible above it, and keeps phone muscle memory (handle, drag to dismiss). At ≥ 1024 there is room for both, so the dock becomes a permanent column.

Panel and sheet content is identical at every size:
1. Top of panel: kicker **CREATOR** (no House name or link; amended 2026-10-02), look title, and the hangtag row **Save · Echo · Share**, all visible at rest.
2. **No pin selected:** the **Shop this look** header (the same copy everywhere), "N pieces", then rows of pin number · crop thumb · name + retailer · **Shop**. The first row, the look's closest match, uses the one primary Shop. The other rows use ghost Shop at the same size. A piece with no match reads "No close match yet" and has no button. The footer holds ghost **Shop whole look**, which opens one destination. It is never an empty prompt.
3. **Pin selected:** the plate gets a soft vignette, and the selected pin turns ink with a halo while the others go quiet. The panel leads with the piece: the closest visual match (image, name, retailer · stock) and a primary **Shop**. **Compare N shops** expands the other offers, closest first, each with ghost Shop. ‹ › step through pins, and **All pieces** returns to (2).
4. **No close match:** "No close match yet" on the piece block, with no Shop and nothing disabled. The rest of the look stays shoppable, and Shop whole look stays if any piece matches.
5. Ranking is silent. CTA copy is exactly **Shop**. No prices, no "closest"/"cheapest" copy, no sort.
6. **Style-linked pin (v2):** the row, the card, and the panel lead show the Style name with the House name small beneath it, plus a ghost **View Style** → Style detail. Retailer offers keep the hierarchy above. With none, it shows View Style only. Fallback is a plain pin (House Disabled, Style gone, or Houses switched off).

**Pins:** tap or click selects and spotlights. Hover (pointer only) and keyboard focus show **pin emphasis plus the name label** (the pin fills ink and the label appears), without changing selection. *(Pin visuals amended 2026-10-12, user lock.)* **Pin spec v1 (USER LOCKED 2026-10-12, PIN-CROP-ACCEPTANCE P1–P16):** one pin everywhere. A **28px white dot** (#FFFFFF) inside a **44px hit area**, with the number in **#111 Figtree 700 12px** (always numbered, matching the Shop row). Shadow `0 0 0 1px rgba(17,17,17,.12), 0 2px 6px rgba(0,0,0,.30), 0 0 12px rgba(0,0,0,.18)`. **Selected:** same 28px, **#111 fill with a white number**, a **2px white ring and a 6px white halo** (40%) (`0 0 0 2px #FFF, 0 0 0 6px rgba(255,255,255,.40), 0 4px 12px rgba(0,0,0,.36)`). **Focus-visible:** a 3px white gap plus a 2px #111 ring (38px total). **No pulse** and no size change between states. Never partly clipped: near an edge the hit area and dot nudge inside, and a hidden pin shows a "+N pieces" chip (P13–P14). Pins are tab stops in phone numbering order. Enter or Space selects, and arrow keys move between pins. **Esc** clears the selection, and focus stays on the pin. The focus ring is the v1 ring above (3px white gap plus 2px #111), not colour alone.

## 5. Modal / sheet / popover rule

| Surface | Phone | Tablet | Desktop ≥ 1024 |
|---|---|---|---|
| Account (Save, Follow, Publish, Save draft, You → Sign in, Sign in for admin, Continue as a House) | bottom sheet | bottom sheet, **max 600 centred** | **centred modal, 480px** |
| Share (Look) | sheet | sheet, **max 600 centred** | **popover** anchored to Share |
| Shop dock | dock / sheet | bottom sheet | persistent panel |

- Account content is the same everywhere: "Sign in to continue", one context line ("Sign in to save / follow / publish / sync You / …"), an Email field (16px text), primary **Continue with email**, ghost **Cancel**. Entry chips are annotation only.
- Modal: dim `rgba(17,17,17,.32)`, focus trapped, initial focus on Email, Esc or backdrop = Cancel, focus returns to the trigger.
- Share popover: **Copy link** (primary) plus **More…** only where system share exists. Esc or an outside click closes it.
- Esc closes one layer per press: modal → popover → sheet → pin selection. Cancel always restores the prior state (same look, pin, scroll, step).

## 6. Uniform-control rule (hard user rule)
*Amended 2027-01-01 (user), Search + Tags:* **Jan 1 button + Inputs system** (`buttons/BUTTONS.md`): text buttons full pill 44pt r22 (#111 primary, #F4F4F4 secondary, text tertiary); 44×44 icon buttons full circles; r12 containers; pill chips. **Inputs:** every single-line text input is a full pill (search 44/r22, form fields 48/r24), text and leading icon start 20pt from the edge, labels indented 20pt to align with the text, × and camera 44×44 inside the pill. Create Details Title = Title B: 48pt pill r24 that grows into a rounded box keeping r24 when the title wraps. Multi-line boxes (Caption) keep r12. Both keep 20pt padding and label indent.

- **One control family at every size:** `ctl` = **44px high · radius 12 · 1px border · Figtree 14/600 · 20px icon**. The same recipe covers text buttons, icon-only buttons (44×44 square, not circles), and info chips.
- **Primary = filled, ghost = outlined. Never colour alone, never size:** primary is a solid **ink** fill (`#111`, text `#F4F4F4`). Ghost is **transparent with a 1px outline** (ink/16–24%). On images, primary is a solid white fill and ghost is transparent with a white/60% outline (backdrop blur only, no tinted fill). Height 44, radius 12, weight 600, 14px and padding are identical for both.
- **States never fill a ghost:** a saved Save keeps the outline and swaps to the filled hangtag glyph. An open/expanded control (Share with its popover open, Compare N shops) keeps the outline at full ink. So a filled shape always means *the* primary action.
- **USER LOCK (2026-09-29): icon buttons are 44px rounded squares, radius 12, on every layout and breakpoint (phone, tablet, desktop). No circle buttons anywhere. Circles are reserved for photo pins** (and the pin-number marker that mirrors a pin in list rows, plus the initials avatar, which are not buttons). On-image icon chrome (Back, Share, Save over a photo) is a 44 r12 square with the frosted fill. Small in-tile indicators (the Saved tile hangtag chip, 28 visual in a 44 hit) are rounded squares r8.
- **user 2026-10-13: look detail Back is labelled on tablet and desktop.** Chevron plus the "Back" label (Figtree), 44px high, radius 12, ghost. On the photo (tablet 834) it uses bg-black/45 with backdrop blur and white text. Accessible name "Back". Phone stays icon-only.
- **Bare icon chrome** (Back chevron, Close ×) has no fill and no border. It is navigation chrome, not a ghost button, and still has a 44×44 hit area.
- *Note:* G35 now reads fill vs outline. A9 (Admin queue) still says "(color only)"; follow G35.
- **Queue exception (Admin, locked):** `btn-sm` is 36 visual / 44 hit, 13/600, and one badge recipe is 22. The Scouted switch is 44×26. These stay the same size at every breakpoint.
- Wider screens get more columns, not bigger controls. No control, chip, hangtag, or bar grows between 768 and 1440.
- One primary per state or pane. Everything is visible at rest, and hover only adds feedback (accent wash `#E8E8E8` or a lift).
- Icons: the custom **hangtag** (Save), **constellation** (Share), and **ripple** (Echo), 20px inside 44px targets. Accessible names match the phone labels.

## 7. Global must-not-add
Prices of any kind · hover-only actions or info · new destinations in the top bar, rails, or drawers · filters, sort, search, pagination, or bulk actions beyond phone · mood pills, creator circle rail, peek strip, Rank, How-to banners · bigger chrome (no 72px masthead wordmark) · fake device bezels · dual primaries, full-page login, Echo chrome on Create or You. *Amended 2027-01-01 (user), Search + Tags:* The `/search` page is allowed; mood pills stay banned.

---

## 8. Early direction for the next four boards (doc only, not boarded)

- **Create / edit:** desktop is a **two-pane** layout. The plate with pins goes left, and the piece card or step pane goes right (the piece card moves from over the plate into the right pane). The step order is the same as phone, with no merged, skipped, or reordered steps. Tablet keeps the phone model with the piece card over the plate. The account gate uses the sheet or modal rule.
- **You / auth:** **Saved** is 4-col on desktop and 3-col on tablet (3:4 tiles, hangtag at rest). **Drafts** stays a list or rail at every size. The account sheet becomes the 480px centred **modal** on desktop. Guest You = Saved (guest empty) plus Sign in.
- **Houses (Scouted-first):** scales like Home. The index uses the 2 / 3 / 4-col cover grid with Scouted first. The House profile uses a House cover hero (never a look), then its **Lines** grid, then Line view (**Styles** grid), all on the **Home scale 2 / 3 / 4** (Home tile DNA; not the Saved 3 / 4 scale, per AC §6 Open #1). Style detail is single column on tablet, and a 7 / 5 split on desktop with no Shop panel or prices. Follow gate → sheet or modal. Entry is the **Houses** top-bar / tab item, active across Houses pages (amended 2026-10-02: no Looks header link and no look-level House name. v2: Style-linked pins and feed Style cards also open Style detail). Global switch off → no item, calm unavailable page.
- **Admin + House:** **desktop-first**. The queue becomes a **table-like list** from **1024** up, and tablet uses the phone cards. It uses the same chip and button family: `btn-sm` 36 visual / 44 hit, badge 22. Row actions are locked: **Waiting** = Approve · Decline · Hold, **Hold** and **Declined** = Approve · Decline, **Live** = Scouted switch (44×26) next to Disable (AC A7), **Disabled** = Enable. Decline never appears on Live or Disabled. **House manage** puts the House fields on the **left** and **Lines** on the **right** (ex-Collections; a Line opens the Line editor with its **Styles**), with one Save changes (AC A17–A17d). The `/house` top bar shows the wordmark plus "Back to Looktag" only.

## 9. Phone Home parity (2026-09-26)

The locked phone Home drafts were brought up to the current system with **no layout change**: echo1 `7540dfc1` v3, echo2 `7f9c5952` v3, echo3 `08cc3e81` v3, echo4 `f19b97ee` v4.
- Playfair Display titles (500, wordmark italic 600), replacing Cormorant Garamond. Figtree UI.
- Save = the custom hangtag SVG (the same path as Look + Shop) in a 44px radius-12 outlined ghost, replacing the Lucide bookmark in a 44–48px circle.
- The echo2 back chevron has a 44px hit (it was 32), with the wordmark position unchanged.
- Broken images (HTTP 404) replaced with similar-mood photos: echo2 "Tailored Wool", echo3 "The Evening Architect", echo4 "Linen Drape".
- Same look = same photo on every board: "Numbered Cut" (echo2 peel, echo4) now uses the locked Look + Shop photo instead of a shoe close-up, and "Sunday Coat in Charcoal" (echo1) uses the charcoal-check coat of the responsive lead instead of a yellow tracksuit.
- The review boards embed the live phone drafts byte for byte (iframe srcdoc of the get-design HTML), so the phone column can't drift from what's locked.

## 10. Clear follow-ups folded in (2026-09-26, Product clear of boards 1–2)

- **Shop list rows:** the whole row (number, thumb, name) is **one spotlight button** (56px tall, ≥ 44), with a visible focus outline. The row's Shop stays a separate control. The number is a label inside the button, not its own 28px button.
- **Saved state:** a saved Save keeps the ghost outline and fills only the hangtag glyph, at every size and on images. It never becomes a filled button next to a primary.
- **Inline text links** (creator in the lead and look kickers, "Piece N · …" in the piece card) keep their look and get a 44px hit area from vertical padding with an equal negative margin (`.hl`).
- ~~**Creator run entry on tablet:** the lead kicker's creator name is a link, as on desktop.~~ → **Superseded — Amended 2026-12-09 (user):** on tablet, as on phone and desktop, the lead kicker's creator name is a link to their `/@username` profile. There is no creator run.
- **Pin card naming:** the piece name is the same on the pin label, the list row and the card title ("Numbered Blazer"). The card carries a "PIECE 1 · CHECK WOOL" line (piece number + a detail), same as the desktop spotlight.
- **Open states:** Share shows its open (ink-outline) state while its popover or sheet is open, on desktop and tablet.
- **Frames taller than the viewport:** H-T1/H-T2 (834, 1440 tall) and L-L1 (1194, 1480 tall) keep their draft viewport (834×1194 / 1194×834) and scroll to show the first grid row / the 3-col Echo row.
- **Spacing:** frame CSS snapped to 4 / 8 / 12 / 16 / 24 / 32 / 48 (control padding 16, top-bar gap 32, caption gaps 8/12, row padding 12, field padding 16, popover padding 24, section header 24, plate caption top 128, micro gaps 4).

## 11. Tablet width caps (2026-09-26, user feedback on L-T2: "The modal looks too wide")

- **Every tablet sheet** (Shop dock, Share, account, and any sheet on boards 3–6) is **max about 600px wide, centred**, with rounded top corners (24). It is no longer full-bleed with inset content: the content fills the sheet's own padding (16 on phone, 24 on tablet), so the content edges line up with the sheet edges.
- While a tablet sheet is open, it replaces the bottom bar (Shop only; amended 2026-10-11, #92), so the bar never peeks out beside the 600 sheet. The plate caption also hides while a sheet is open.
- **The floating pin card** (tablet spotlight) is **max about 360px**. It's anchored beside the selected pin (right side if there's room, otherwise left) with a small tail pointing at the pin, vertically centred on it, and never covers the pin. It stays above the sheet top. Content is unchanged: thumb, "PIECE 1 · detail" link, piece name, retailer · stock, primary Shop, close.
- Phone sheets stay full-bleed (390 < 600). Desktop is unchanged (panel, popover, 480 modal).
- Implementation: `lib.TW_CSS` (`.sheet.tcap`, `.pieceChip.near`, `.tail`) is emitted inline only where it's used, so untouched boards 1–2 drafts stay byte-identical.

## 12. Boards 3–6 (2026-09-29)

- **Create:** desktop two-pane (plate 7/12, right pane 5/12 shows only the current step, phone order, no stepper). Tablet is single column (the phone flow under the top bar). Add pin is primary, Done is ghost, and Find pieces in photo is a quiet text link (lower weight than both). 3b flips to Done primary. The piece card is the right pane on desktop; on tablet it's a 360 card beside the pin. Visible Delete pin (outlined, danger-quiet). Camera is hidden on desktop. The top bar stays visible while pinning.
- **You:** the segment control (underline + aria-current) is at the top at every size. Saved is 3-col on tablet and 4-col on desktop (4 at 1024–1279 too). Drafts and Profile are max 720. Drafts rows are whole-row buttons. The Saved tile chip is 28 r8 in a 44 hit. Account is a 600 sheet on tablet and a 480 modal on desktop.
- **Houses:** Scouted first, then More houses, on the Home 2/3/4 scale. The profile has a portrait House cover spanning one column with info beside it, then Lines on 2/3/4. Line view has Styles on 2/3/4, and Style detail has no prices or Shop. Following = outlined + check glyph (never filled). The top bar shows **Houses** active.
- **Admin + House:** the queue is a table-like list from 1024 up, with columns House · Status · Scouted · Actions (328 fixed, btn-sm 104 equal width, slot 1 = state-change action). Tablet uses phone cards in a 600 column. Manage has fields on the left and Lines on the right (Line editor → Styles), with one Save changes at the foot of the left pane. /house top bar = wordmark + Back to Looktag.
- Code: `tmp/responsive/b36.py`, `build2.py` (→ `out2/`), `imp2.py` (→ `p2/idmap2.json`).


## Phone look-detail band v2 *(user 2026-10-15: "more classy, still minimal")*
Applies below the full-width 390×520 3:4 photo on every phone look detail (Look/1 `ee52c629` v13, Look/2 `aa229abf` v15, 2b `4bebfce5` v7, 2c `9940c626` v8, MLT-P1 `755a9526` v6, R04 `2baa75e2` v2). CSS block `#band-v2-2026-10-15`.
- **Surface:** deep warm grey `#1C1B1A` (no pure black). The page behind the band uses the same color. Transition: a 24px fade from transparent to `#1C1B1A` on the photo's bottom edge only. No heavy gradient, nothing laid over the photo.
- **Spacing:** padding 28px 24px 24px. Kicker → title 12px, title → rule 24px, rule → action row 20px.
- **Kicker (creator):** Figtree 600, 11px, tracking .18em, uppercase, `#A3A3A3`. An optional Follow text link (44px tap target, `#D4D4D4`) sits inline; it is not a button.
- **Title:** Playfair Display 500, 28px (existing size), line-height 1.18, tracking −0.005em, `#F2F2F2`. Wraps to 2 lines max, no ellipsis (G20).
- **Divider:** one hairline, 1px rgba(255,255,255,.08).
- **One action row:** **Shop** is the primary (flex-1, 44px, radius 12, fill `#F2F2F2`, ink `#1C1B1A`, Figtree 600 14px). Then **Echo · Save · Share** as 44×44 ghost squares (radius 12, transparent, 1px rgba(255,255,255,.18), icon `#E5E5E5`). Primary and ghost differ only in color. They are the same height and radius.
- **Removed:** the "N pieces" line, the "Shop whole look" ghost button, the external-link icon, and the duplicate Save/Echo/Share on the photo header (only Back stays on the photo). R04's "+1 piece" chip stays on the photo (PIN-CROP P13).
- **Unchanged:** pins (v1 white 28px dot) stay on the photo above the band (z 20). The Look/2 piece card is unchanged. There are no prices.
- PNGs: `/workspace/regress/frames/band-v2/`.
- **2026-10-16:** band v2 never carries "Shop whole look". On phone it lives only in the Shop sheet footer, behind the Admin setting (default Off). See LOOK-SHOP-ACCEPTANCE amendment 2026-10-16.

## Feature flag row *(user 2026-10-16)*
- **Where:** Admin hub › **Feature flags** section: a Playfair 20px header, then the line "Turn experimental or optional features on or off. Changes apply to all shoppers.", then **one grouped list** (white, radius 16, shadow-border) with 1px #ECECEC hairlines between rows.
- **Row (uniform):** name (Figtree 600 15px), helper (13px #6B6B6B, one line where possible), then a meta line with a **scope pill** (`.badge`: Phone / Tablet / Desktop / All) and the status ("Off · default" / "On"). The same 44×26 `.sw` switch sits on the right. Minimum row height 64px.
- **To add a flag:** append one row to the group with (1) a name phrased as an action ("Show …"), (2) a one-line helper saying what the shopper sees, (3) a scope pill, and (4) **default Off**. No other layout changes. Do not show placeholder or demo flags in frames.
- Current flags: **Show Shop whole look on phone** (scope Phone, default Off). Frames: 390 `40be3a7d`, 834 `c920a783`, 1280 `2e6b32b2` (v2).
