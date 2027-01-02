# Looktag Phase 1 — Responsive (tablet + desktop) acceptance

> **Amendment 2026-12-23 (user): Echo page redesign.** The inline Home `#echo:` ghost lane, the `?echo=1` expanding Look-detail lane, the 4 refine chips (Darker / Lighter / More tailored / More relaxed), the Echo trail and the `feedEchoTrail` admin switch are **retired**. Echo now opens a dedicated editorial page `/echo/$lookId`: a compact anchor bar with a small 3:4 source thumbnail (48×64 phone, 56×75 tablet/desktop), square 44px r12 `< Back`, Playfair title, a plain "Why these" line and a `View look` ghost button; **zero filter/refine chips**, no sort, no `tone` param; an editorial grid of 2 cols (390) / 3 (834, 1194) / 4 (1440, 1280px max) with the **Save hangtag only** (no Follow, no prices, no Echo, no Style cards or modules); honest sparse ("Two echoes so far") and empty ("Few looks like this yet": primary `Explore [House]` + ghost `Back to Looks`) states. Results come from a deterministic server-side similarity score (same piece/Style, brand + category, same House, shared moods, creator tie-break only) with a **12-point floor**, max 3 per creator, and **no silent For you fallback**. Native browser Back/Forward/reload/deep link work on the page (#94). Legacy `#echo:` / `?echo=1` URLs redirect to `/echo/$lookId`. The Echo hangtag itself is unchanged (ET8: lead look only, same icon and label, not sticky). Where a line below mentions the Echo lane, chips or trail, read it per this amendment.

**Status:** USER LOCKED per Principal product's record: responsive boards 1 to 6 locked 2026-09-29 (#57 to #62); Houses Lines/Styles locked 2026-10-02; feed engagement pack (57 frames plus AF-D11b) locked 2026-10-02 22:44 (#63). *(recorded 2026-10-11, #95)* · originally Product draft 2026-09-26 (Europe/Berlin), for Design boarding · **not** an eng handoff
**Scope:** Tablet and desktop skins of the six USER LOCKED Phase 1 phone boards: 1 Home + Echo · 2 Look + Shop · 3 Create / edit · 4 You / auth · 5 Houses Scouted-first · 6 Admin + House account.
**Repo:** `yashtatsme92/looktag` · Parent issue #50 (phone subs #51–#56)  
**Amended 2026-10-02 (Houses: Lines & Styles):** Houses are standalone from Looks. House Collections are now **Lines**, and House designs are **Styles**. This touches H2, L13, §6, and §7 (A10, A17, A19a, frames). **Also amended 2026-10-02 (nav + global switch):** primary nav is **Looks · Houses · Create · You** at every size (three items when Admin turns Houses off). This touches G4–G7, 1.7, 1.8 #3, H18, HS6, A2, A5, and A14. See §6.0b. **v2 (Looks → Styles):** Style-linked pins (L18–L19), the Create **Link a Style** picker (C13), and feed Style cards (H20–H21). See §6.0c. Design rework list: `looktag-responsive-review/houses-lines-styles/CHANGE.md`.

**Amended 2026-12-22 (user) (Multi-Photo Looks v1, gesture & keyboard priority):** on look detail, when a pin spotlight is open, piece-card swipe and Left/Right arrows step between pins; with no spotlight open, photo swipe and Left/Right arrows on a focused plate change gallery slides; `Esc` clears pin focus.

## How to read this doc

The locked phone boards and their acceptance files are the source of truth for behavior, copy, states, and kill lists. This doc only adds how those same screens lay out at 768px and wider. If anything here contradicts a phone AC file, the phone file wins and this doc must be corrected. Nothing in this doc adds a Phase 1 feature.

**Phone sources read for this doc**

| Board | Phone AC (locked copy) | Notes |
|---|---|---|
| 1 Home + Echo | `looktag-redesign/HOME-ACCEPTANCE.md`, `01-HOME-BRIEF.md` | `.superdesign` copy carries the USER LOCKED header |
| 2 Look + Shop | `looktag-redesign/LOOK-SHOP-ACCEPTANCE.md`, `02-LOOK-SHOP-BRIEF.md` | `.superdesign` copy carries the lock record |
| 3 Create / edit | `looktag-redesign/CREATE-ACCEPTANCE.md`, `03-CREATE-BRIEF.md` | `.superdesign` copy adds the locked motion table |
| 4 You / auth | `looktag-main/.superdesign/YOU-ACCEPTANCE.md` | Not present in `looktag-redesign/`. The copy in `looktag-look-shop-review/` is pre-lock (no 2-col Saved) and must not be used. |
| 5 Houses | `looktag-redesign/HOUSES-ACCEPTANCE.md` | Amended 2026-10-02: Lines & Styles model (same amendment in the `.superdesign` copy) |
| 6 Admin + House | `looktag-redesign/ADMIN-ACCEPTANCE.md`, `04-ADMIN-HOUSE-BRIEF.md`, `looktag-admin-review/v5/UNIFORM-QUEUE.md`, `LAYOUT-FIX.md` | Queue v4 · All-states v8 |
| Pack | `looktag-admin-review/v5/PHASE1-GITHUB-PACK.md` | #50 parent · #51–#56 subs |

---

# 1. Global

## 1.1 Breakpoints

| Name | Range | Boarded at | Layout |
|---|---|---|---|
| Phone | < 768 | 390 × 844 | Unchanged. The locked phone boards are the source of truth. |
| Tablet | 768–1023 | **834 portrait** | Tablet layouts in this doc. |
| Desktop | ≥ 1024 | **1440** | Desktop layouts in this doc. Content max width **1280**, centered. |
| Tablet landscape | 1194 (falls in desktop range) | Only Look + Shop gets a **1194 proof frame** | Uses the **desktop** layout on every board. |

G1. Every board uses exactly these three layouts. There is no fourth "large tablet" or "wide" variant.
G2. A 1194-wide viewport renders the desktop layout on all six boards, including on touch devices.
G3. Phone (< 768) renders exactly the locked phone frames. Nothing in this doc changes a phone layout.

## 1.2 Navigation

G4. *(Amended 2026-10-02.)* Phone bottom tab bar: **Looks · Houses · Create · You** (four tabs). When the global Houses switch is off it is **Looks · Create · You** (§6.0b).
G5. At ≥ 768 the tab bar is replaced by a slim top bar: the Looktag wordmark (Playfair Display), then **Looks · Houses · Create · You**. There are exactly four items, in that order *(amended 2026-10-02)*, or exactly three (**Looks · Create · You**) when the global Houses switch is off.
G6. The wordmark links to Looks (`/`). It is not an extra destination and has no label of its own.
G7. The top bar contains nothing else: no search bar, no Admin item, no separate Sign in button, no avatar button apart from the You item, and no "Get the app" (which the current `WebHeader` ships). *Amended 2027-01-01 (user), Search + Tags:* One round 44pt search icon button is allowed at the right end of the top bar (and in the phone header), opening `/search`. Still no always-visible search field, no Admin item.
G8. Signed-in: the You item shows the initials avatar, either with the "You" label or in its place. Its accessible name is always "You".
G9. Guest: the You item reads "You" and routes to **You · Saved (guest empty)** (phone parity), where the primary **Sign in** opens the account sheet (tablet) or modal (desktop) with the context line "Sign in to sync You". Tapping You never opens a full-page login. *(Reconciled with the phone You AC. See 1.8.)*
G10. The active item is marked by more than color: an underline or indicator bar (a weight change is optional), and `aria-current="page"`.
G11. The top bar height is built from a 44px target plus scale padding (8px top and bottom gives 60px). It never grows at wider widths.
G12. House session (`/house`) exception: the top bar shows the wordmark and the optional scarce **Back to Looktag** only. It never shows the shopper nav (Looks · Houses · Create · You) or any shopper You chrome (board 6).
G13. Admin exception: none. Admin is a branch of You, so on `/admin` the top bar is the normal consumer bar with **You** active.

## 1.3 Layout grid

G14. Tablet (834): side margins 24, gutter 16, card grids 2 columns unless a board says otherwise.
G15. Desktop: content container max 1280 centered, minimum side margin 32. 12-column layout grid, gutter 24.
G16. Card grids: 4 columns when the container is 1280, and 3 columns when the viewport is 1024–1279 (including 1194), except where a board states otherwise (You Saved stays 4 across desktop).
G17. Tiles keep their phone aspect ratio (portrait 3:4 look tiles). Wider screens add columns. They do not stretch tiles or plates. *Amended 2027-01-02 (user), Look card D:* Look tiles in Home, House detail, Search results Looks grids and You grids use look card D. Look cards in grids and rails use look card D: 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline; 2-digit catalogue index (position in the current grid, restarts per grid, tab or section) in Figtree 11pt #666666; full title in Playfair Display regular 16pt with balanced wrap, never truncated; @handle where creators mix; rows aligned at the top. Feature cadence: two full regular rows, then one feature block, only once a grid has one full cycle: phone (2 col) cycle 5, features at 05, 10, 15, full width; tablet (3 col) cycle 9, features at 07, 16, 25; desktop (4 col) cycle 13, features at 09, 22, 35. Shorter grids use plain D cards. No prices, no follower counts. Search short sections and strips (All tab Looks section, photo results, typo results, Trending strips) use the plain D card with no feature.
G18. Plates and hero images never run edge to edge on desktop. They sit inside the 1280 container and are height-capped to the viewport minus the top bar.
G19. All spacing uses 4 / 8 / 12 / 16 / 24 / 32 / 48 only. Radius rule unchanged: outer = inner + padding (controls md 12, cards/plates/sheets xl 24).
G20. Titles wrap to a maximum of about 2 lines and are never truncated with an ellipsis. Playfair clamps may reach their existing upper bound (screen 36), but no new type sizes are introduced.

## 1.3a Phone photo, pins and keyboard *(user 2026-10-15, from 4 iPhone bug screenshots; frames R01–R18)*
G20a. **Never stretch** *(user 2026-10-15)*. Images always keep their original ratio. Every surface renders the stored 3:4 crop (PIN-CROP P10) with `object-fit: cover` inside a **3:4 (or crop-defined) box**, so there is no grey strip or letterbox on phone and the photo fills the full width (390 → 390×520). A box whose ratio is not the crop's is not allowed on phone.
G20b. **Tall portraits** (9:16, 2:3) are handled by the crop (pan up/down in 1b Crop), **never by squashing** *(user 2026-10-15)*.
G20c. **On phone the pin and photo area ends above the tab bar and the dock** *(user 2026-10-15)*. No pin ever sits under the tab bar, a dock or a primary button. A pin that would be hidden gets the **"+N pieces"** chip (PIN-CROP P13), never a clamp.
G20d. **Exactly one Done per step** *(user 2026-10-15)*. No header Done next to a bottom Done (Create 3 / 3b / 4).
G20e. **Keyboard open on phone** *(user 2026-10-15)*: the tab bar hides, the focused field scrolls into view above the keyboard, and the step's one primary (**Continue** / **Publish** / **Save changes**) docks directly above the keyboard using `visualViewport` (height and offsetTop, not 100vh). Nothing overlaps the focused input. Frames: R01 (Title) `56894e72`, R01b (Caption) `558bba9b`.

## 1.4 Modal, sheet, and popover rules

| Surface | Phone < 768 | Tablet 768–1023 | Desktop ≥ 1024 (incl. 1194) |
|---|---|---|---|
| Account sheet (all entries: Save, Follow, Publish, Save draft, You, Sign in for admin, Continue as a House) | Bottom sheet | Bottom sheet | **Centered modal** |
| Share (Look) | Sheet | Sheet | **Popover** anchored to Share |
| Shop dock (Look) | Bottom dock / sheet | Bottom sheet (phone dock) | **Persistent right panel** (not an overlay) |
| Pin piece card (Look) | Over the look | Over the look (phone) | Lives in the right panel |
| Piece card (Create) | Over the plate | Over the plate (phone) | Right pane |

G21. Sheet and modal content is identical to phone. The title is the locked phone context title, not a generic one: "Sign in to save", "Sign in to follow", "Sign in to publish", "Sign in to sync You", "Sign in for admin", "Continue as a House" (decided 2026-09-29; "Sign in to continue" is only the fallback when there is no context). Then **configured social first** (e.g. **Continue with Google**), hairline **or**, Email field (≥ 16px text) + **Continue with email**, and **Cancel** — all on the same surface. Never gate social behind an email-only step. Show only configured providers. Entry chips are annotation only. *(Amended 2026-11-02.)*
G22. Modal: backdrop dim `rgba(17,17,17,0.32)`, focus trapped inside, initial focus on the Email field, Esc or backdrop click = Cancel, focus returns to the control that opened it.
G23. Cancel always returns to the prior state (same look, same pin selection, same scroll position, same Create step). Success dismisses and resumes the interrupted action.
G24. Popover: Esc or an outside click closes it, and focus returns to its trigger.
G25. Sheets on tablet keep phone behavior (handle, drag to dismiss, Cancel). They also close on Esc when a keyboard is attached.
G25a. Tablet sheet width (user feedback 2026-09-26): every tablet sheet (account, Share, Shop dock) is max about 600 wide, centered, with rounded top corners (xl 24) and content on the sheet's 24px padding. While a sheet is open, bar chrome behind it that would peek out at the sides (Shop-only bar, photo caption; amended 2026-10-11, #92) is hidden. The floating pin card is max about 360, anchored beside its pin with a pointer, and never covers the selected pin. Pins that sit under an open sheet are reached through their list rows (the spotlight buttons).
G26. Esc closes only the topmost layer (modal, then popover, then sheet, then pin selection), one layer per press.
G27. No full-page login anywhere, at any size.

## 1.5 Hover, focus, and keyboard

G28. Every action is visible at rest at every size. Hover only adds feedback: accent wash `#E8E8E8`, `shadow-border-hover` lift, or a pin name preview on Look + Shop. No control, label, hangtag, or piece info appears only on hover.
G29. Touch at ≥ 1024 (1194 landscape) never depends on hover. Tap does what click does.
G30. Every interactive element has a visible focus indicator that does not rely on color alone (for example a 2px ink outline with 2px offset).
G31. Tab order follows reading order: top bar, then page header, then primary content, then any side panel.
G32. Icon-only controls (Save, Echo, Share, Back hangtags) have accessible names that match their phone labels.
G33. Motion uses the existing tokens (150 / 250 / 400, ease-out). With `prefers-reduced-motion: reduce`, all transitions settle instantly, including sheets, modals, pin halos, Create hints, and skeleton loading.

## 1.6 Uniform controls

G34. The same button and chip family applies at every size: `btn-primary` / `btn-ghost` / `btn-ghost-danger` (44 high, radius 12, 14px), queue `btn-sm` (36 visual, 44 hit, 13/600), one badge recipe (22), Scouted switch 44 × 26, and hangtag icons 20/24 inside 44 hit targets.
G35. Primary is solid fill and ghost is outline, so they differ by fill/outline, not by color alone. Size, weight, and radius are the same. A toggled-on state (e.g. saved Save) must not look like a primary: keep the ghost outline and fill only the icon.
G35a. Button shape (USER LOCKED 2026-09-29): every icon and text button is a square-cornered rounded rectangle, 44px, radius 12, on phone, tablet, and desktop. There are no circular buttons anywhere (hangtags, Back, Save, Share, Echo, on-photo controls). Circles are reserved for photo pins only. On-photo buttons must pass contrast against the photo (no white/10 wash). This supersedes the circle icon buttons in the earlier locked phone frames. *Amended 2027-01-01 (user), Search + Tags:* Superseded by the Jan 1 button system: text buttons are full pills (44pt, radius 22), 44×44 icon buttons are full circles, containers stay r12. Garment pins stay smaller circles, distinct by size and content.
G35c. **user 2026-10-13: look detail Back is labelled on tablet and desktop.** Chevron plus the "Back" label (Figtree), 44px high, radius 12, ghost. On the photo (tablet 834) it uses bg-black/45 with backdrop blur and white text. Accessible name "Back". Phone stays icon-only.
G35b. Selection controls are exempt from G35a (decided 2026-09-29): segment tabs (Saved · Drafts · Profile, phone) and text filter/selection chips such as h5 "Houses" stay pill-shaped. Square radius-12 applies to action buttons (icon and text). *(Amended 2026-10-11, chips redesign.)* The Echo **refine chips** (Darker · Lighter · More tailored · More relaxed) are an exception to this exemption: they are selected states drawn as 44 px radius-12 rounded squares (ink outline unselected, ink fill selected), never pills. On tablet/desktop, segment tabs are underline tabs per G10. *Amended 2027-01-01 (user), Search + Tags:* Refinement, style shortcut and tag chips are pill chips per the Jan 1 button system.
G36. Wider screens get more columns, not bigger controls. No control, chip, hangtag, or bar grows between 768 and 1440.
G37. Each state or pane has one primary action, as on phone.
G38. Hangtag Save / Echo / Share appear only where the phone board specifies them.

## 1.7 Global MUST NOT ADD

- Prices of any kind (no $, €, "from", ranges, or price sort) on any board or size.
- Hover-only actions or information.
- New destinations in side rails, drawers, or the top bar beyond **Looks · Houses · Create · You**. No fifth nav item, no Admin item, no search bar, no "Get the app". No Houses item while the global Houses switch is off. *Amended 2027-01-01 (user), Search + Tags:* The header search icon is allowed (G7); it is not a new destination.
- Filters, sort, search, pagination controls, or bulk actions beyond what the phone boards show. *Amended 2027-01-01 (user), Search + Tags:* The `/search` page and its refinement chips are allowed.
- Multi-column flows that reorder, merge, or skip steps.
- Bigger chrome: no 72px hero wordmark masthead, no oversized buttons, no taller bars.
- Mood pills, creator circle rail, peek strip, Rank, or How-to banners. *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed on web and native. Owner-only tag chips in Create Details / Edit look are not mood pills.
- Fake device bezels or letterboxing in frames (see `LAYOUT-FIX.md`).
- Dual primaries, full-page login, or Echo chrome on Create or You.

## 1.8 Reconciliations with the phone AC (Product)

These places in the responsive brief had to bend to the locked phone AC. They are already encoded in the sections below.

1. **Guest You:** the phone You AC lands a guest on "You · Saved (guest empty)" with **Sign in** opening the sheet. The nav rule is therefore "You routes to the guest-empty page, and the sheet or modal opens from Sign in", not "tapping You opens the sheet".
2. **Home prices:** the locked phone Echo frames still show "3 pieces · €480–€920" and "€320–€650". Responsive frames show "3 pieces" only, and the phone frames should get the same scrub on #51.
3. **Houses entry** *(amended 2026-10-02, user)*: Houses is a top-level nav item on every size: the 2nd phone tab, and the 2nd top-bar item at ≥ 768. The Looks header **Houses** control (phone) and Looks page header link (≥ 768) are removed.
4. **Echo trigger on Home:** phone Home Echo is a pull gesture, and plates carry no More like this. A pointer or keyboard needs a visible trigger, so desktop and tablet show the same **Echo** control as Look detail on the lead look only, never on grid tiles.
5. **Look no-pin panel:** the phone dock with no pin focused shows the look's pieces (name + retailer) with Shop and **Shop whole look**. The pieces list is therefore required, not just preferred, and the calm prompt is dropped. CTA copy is plain **Shop**. The `02-LOOK-SHOP-BRIEF.md` label "Shop · closest match" is stale against the AC and the design system ("closest match is ranking only, never CTA copy"). **Amended 2026-10-16 (user):** this applies to **tablet and desktop only** (unchanged there). On **phone (<768; Amended 2026-10-19 (user), was <600)** there is no dock and no "N pieces" line. The look detail follows RESPONSIVE-PATTERN "Phone look-detail band v2", where band **Shop** opens the Shop sheet (the pieces list lives there). **Shop whole look is hidden on phone by default.** The Admin setting **"Show Shop whole look on phone"** (default off, operators only) turns it on. When on, it shows **only in the phone Shop sheet footer** as a quiet ghost or text action. It is never a second primary and never in the band.
6. **Queue actions:** phone queue v4 locks Waiting = **Approve · Decline · Hold**, and Hold / Declined rows = **Approve · Decline**. Hold is kept, and Decline appears on application rows only, never on Live or Disabled.
7. **Queue button size:** locked `btn-sm` is 36 visual. It stays 36 at every size with a 44 hit area. It does not grow on desktop.
8. **Drafts:** You Drafts stays a list or rail at every size (phone lock: "do not make 2-col"). Only Saved gets 3 and 4 columns.

## 1.9 Global Open for Design

1. Top bar wordmark size. Product default: Playfair around 20–24px. The 72px italic hero wordmark is not used in Phase 1 responsive.
2. Top bar behavior on scroll. Product default: sticky, with a hairline bottom border, 60px, no shrink animation.
3. Signed-in You item. Product default: avatar plus "You" label at ≥ 1024; avatar only is acceptable at 768–1023.
4. Phone tab bar with four tabs. Product default: equal-width tabs with icon plus label, each ≥ 44 hit. The three-tab layout redistributes to equal width when Houses is off (no gap or placeholder).

---

# 2. Board 1 — Home + Echo (`/`)

**Phone ref (locked):** Echo frames 1 default `7540dfc1…` · 2 peel `7f9c5952…` · 3 beat `08cc3e81…` · ~~4 creator run `f19b97ee…`~~ *(Amended 2026-12-09 (user): the creator run is dropped; frame echo4 `f19b97ee` is superseded and no longer an expected behaviour.)*

## Business use cases (tablet / desktop)
- A guest lands from a link or search on a laptop and wants to scan many looks at once before opening one.
- A returning shopper browses on an iPad on the sofa and saves looks for later.
- A shopper wants to pull a thread ("More like this") from one look without switching to a phone gesture they can't do with a mouse.
- Press, houses, and creators judge the brand at desktop size, so the editorial feel has to hold up.

## Layout per breakpoint
- **Tablet 834:** Looks page header row (For you; no Houses control, since Houses is in the top bar), then the lead look at full container width, height-capped so caption and Save sit above the fold, then a **2-col** For you grid.
- **Desktop 1440:** Looks page header row, then the **lead look** (portrait plate spanning 2 of 4 columns with the A′ caption, Save, and Echo in the adjacent columns), then a **4-col** grid.
- **1024–1279 / 1194:** Same as desktop with a **3-col** grid (the lead plate spans 2 of 3 columns, caption in the third).

## Acceptance criteria
H1. Grid columns: 2 at 768–1023, 3 at 1024–1279, 4 at ≥ 1280. Gutter 16 on tablet, 24 on desktop.
H2. The lead look is the current For you look. Its caption is A′: kicker **CREATOR** (Figtree 11, uppercase; amended 2026-10-02: no look-level House name), Playfair title wrapping to 2 lines at most, hairline, pieces caption.
H3. Captions on the lead look and on tiles read "N pieces" with **no price or price range**. *Amended 2027-01-02 (user), Look card D:* Grid tiles use the look card D index, title and @handle below the photo; still no price.
H4. Every tile and the lead look show the **Save** hangtag at rest (ghost). Nothing appears only on hover.
H5. Grid tiles carry **no** Echo or More like this control (phone rule: "No More-like-this on plates").
H6. The lead look shows the **Echo** control (a ghost hangtag, as on Look detail; *amended 2026-10-11, #92*), using the same icon and label as the Echo on Look detail. *(Amended 2026-12-10 (user): on tablet (768–1023 px) the For You lead Echo is icon-only: a square 44 px ghost control with radius 12, the ripple icon, and no visible label. Its accessible name stays "Echo". Phone and desktop keep the icon plus the "Echo" label. This accepts the #271 tablet change.)* Activating it opens the Echo lane in place **below the lead photo**: small left-aligned kicker **MORE LIKE THIS**, a plain Playfair title, then the refine chips (one row of four on tablet and desktop, a 2 × 2 grid on phone), then the grid reweighted from the lead look. Nothing sits over or beside the photo. *(Amended 2026-10-11, chips redesign.)* *(Amended 2026-10-11, #93)* Refine chips and the trail exist only inside the Echo lane, which supersedes "not chips" for the lane. Browser or hardware Back leaves the lane and returns to the same look and position. Once a chip is selected, the trail below the chips shows the chosen steps and one square ghost **Back one step** (44 px, radius 12) removes only the last refinement; it is the only Back in the lane (ET4). Kicker, one string on every surface: "More like this" (rendered as MORE LIKE THIS). Screen reader: "Showing looks like [look title]" plus the refinements, e.g. "Showing looks like [look title], darker, more relaxed" (ET9 pattern).
H7. Back from the Echo lane returns to For you with the same lead look and the same scroll position (stay-on-look, #94). A reload or deep link into a look makes Back go to Home For you at the top, with no error or empty state. A lane trail survives opening a look and Back, and clears when leaving the lane (ET6) *(amended 2026-10-11, #94)*. *Amended 2026-12-23 (user), Echo page redesign: Back from /echo/$lookId uses native history (same look and scroll; reload/deep link keep the page).*
H8. **RETIRED** *(amended 2026-10-11, #92)*. There is no sticky Echo anywhere: Echo stays with the lead look and never follows the shopper. ~~If Echo is made sticky, it is the identical Echo control, keeps the same label, and still acts on the lead look. No second floating CTA and no new label ("Discover", "Shuffle", etc.).~~
H9. Tablet: the phone horizontal pull on the lead look also opens the Echo lane. *Amended 2026-12-23 (user), Echo page redesign: the pull, if kept, navigates to /echo/$lookId.*
H10. Editorial beat: roughly every 5–7 looks, one beat plate with a curator one-liner (for example "Friday night linen") spans one full grid row. It is never a chip row.
H11. ~~Tapping the creator in the caption starts the creator run: 2–3 looks "from [creator]", then For you continues.~~ → **Superseded — Amended 2026-12-09 (user):** Tapping the creator anywhere, including the Home/For You lead kicker, opens their `/@username` profile. There is no creator run. There is no avatar rail anywhere.
H12. Clicking or tapping a tile or the lead look opens Look detail as a guest.
H13. Guest Save opens the account sheet (tablet) or modal (desktop) with "Sign in to save". Cancel returns to the same scroll position. Success fills the hangtag.
H14. **Signed-in state:** the top bar You shows the initials avatar, and saved looks show a filled hangtag. Nothing else changes.
H15. **Loading state:** the skeleton shows the lead plus the grid at the final column count, grey only, fixed 3:4, with no layout shift on load and no shimmer under reduced motion.
H16. **Empty state:** one calm Playfair line plus a single ghost **Browse all styles** (All styles is a deep escape). No mood-chip wall. *Amended 2027-01-01 (user), Search + Tags:* Still no mood-chip wall; Search no-results uses style shortcuts built from tags.
H17. **Error state:** one calm line plus **Try again**. No filters and no chips.
H18. *(Amended 2026-10-02.)* The Looks page header row carries **no Houses control**. Houses is reached from the **Houses** top-bar item (G5).
H19. Keyboard: tiles are focusable in reading order (lead first, then row by row). Enter opens a tile. Save and Echo are separate tab stops with accessible names.
H20. *(v2.)* **Feed Style cards** (§6.0c) may appear in the For you grid. They are visually distinct from look tiles: an inset image on a hairline-framed ground card, a small **HOUSE** label, the Style name in Playfair, and the House name in Figtree. No Save, Echo, "N pieces", or price. Frequency is ≤ 1 in every 8 cards, never the lead, never two in one row or back to back, and none in the Echo lane or a creator run *(Amended 2026-12-09 (user): the creator run is dropped; this exclusion is moot)*. Only Scouted Live Houses appear. The card keeps the same 3:4 footprint and tile size as look tiles at every column count. Tap → Style detail, and Back returns to the same scroll position.
H21. *(v2.)* When the global Houses switch is off, no Style cards appear. The label is "House", never "Ad" or "Sponsored" unless the placement is paid (Open #8).

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | H-T1 guest default · H-T2 signed-in · H-T3 loading · H-T4 empty / error · H-T5 feed with a Style card *(new v2)* |
| Desktop 1440 | H-D1 guest default (includes one beat row) · H-D2 signed-in · H-D3 Echo lane · H-D4 loading · H-D5 empty / error · H-D6 feed with a Style card *(new v2)* |
| 1194 | Optional H-L1 default in 3-col (see Open #6) |

## Must not add (Home)
Prices or price ranges · a House name in look kickers or tiles · Echo on grid tiles · mood pills or All styles as a peer rail · creator circle / avatar rail · Rank · peek strip · search / sort / filter · hover-only reveals · a Houses link in the Looks page header · a Style card as the lead, back to back, in the Echo lane, or labelled "Ad" / "Sponsored" (unless paid) · masthead hero wordmark. *Amended 2026-12-23 (user), Echo page redesign: add: any filter/refine chips on Echo.* *Amended 2027-01-01 (user), Search + Tags:* The header search icon is allowed; "search / sort / filter" still bans filter or sort controls on Home itself.

## Open for Design (Product default)
1. Tablet lead look above the 2-col grid. **Default:** yes, full container width, height-capped to about 60% of the viewport.
2. Desktop lead composition. **Default:** portrait plate spanning 2 grid columns, with caption, Save, and Echo in the adjacent column(s). No wide banner crop.
3. Tablet Echo trigger. **Default:** both the phone pull gesture and the visible Echo control on the lead look.
4. ~~Sticky Echo.~~ **RETIRED** *(amended 2026-10-11, #92)*: no sticky Echo anywhere, and H8 is retired. Echo stays with the lead look.
5. ~~Creator run in a grid. **Default:** one row of 2–3 tiles headed "from [creator]" at the top of the grid, with For you continuing below.~~ **Superseded — Amended 2026-12-09 (user):** the creator run is dropped; tapping the creator anywhere opens their `/@username` profile.
6. 1194 proof for 3-col. **Default:** board one H-L1 frame, since 3-col is otherwise unproven.
7. Empty and error copy lines. **Default:** Design writes one calm line each, in the phone tone. Actions stay **Browse all styles** / **Try again**.
8. Feed Style card label. **Default:** "House". "Sponsored" only if paid placement exists (not in Phase 1). Cap ≤ 1 in 8, never the lead. *Open question for the user.*

---

# 3. Board 2 — Look detail + pin → Shop (`/looks/$lookId`)

**Phone ref (locked):** 1 idle `ee52c629…` · 2 pin spotlight `aa229abf…` · 3 shop dock `1522b49a…` · 4 Echo peel `eda23a72…` · 5 share `f8cccf85…`

## Business use cases (tablet / desktop)
- A shopper on a laptop wants to see the look large and the pieces and retailers side by side, then click through to buy.
- A shopper compares a pinned piece's closest match without losing sight of the look.
- A user copies a look link from desktop to send in chat or email.
- An iPad user browses with touch and needs the same pin-to-Shop path as on phone.

## Layout per breakpoint
- **Tablet 834 portrait:** phone model. Full-width look image with pins, a Save · Echo · Share ghost hangtag row (Echo is a ghost hangtag), a bottom bar with **Shop only** and no Echo *(amended 2026-10-11, #92)*, and the Shop dock as a **bottom sheet** (not a narrow side panel). A pin tap spotlights the piece card over the look, as on phone. Share is a sheet.
- **Desktop 1440:** **split**. Image and pins take about 60% (7 of 12 columns) on the left, sticky under the top bar. A **persistent shop panel** takes about 40% (5 of 12) on the right. **Echo** runs full width below the split. Share is a popover.
- **1194:** Desktop split (touch: tap selects, no hover preview).

## Acceptance criteria
L1. ≥ 1024: the image column is sticky while the panel scrolls. The image unsticks when the Echo section begins. The image is never edge to edge and is capped to the viewport height.
L2. The panel is always present at ≥ 1024. It is not a modal and cannot be dismissed.
L3. **No pin selected:** the panel shows the phone dock content. Header "Shop this look", a "N pieces" line, the pieces list with rows of name + retailer and the same Shop control hierarchy as phone frame 3, and ghost **Shop whole look**. It is never an empty prompt.
L4. **Pin selected** (click or tap on a pin, or on its row in the pieces list): the image gets the soft vignette and the selected pin gets a halo. The panel leads with that piece (name, retailer, primary **Shop** for its closest visual match). Offers are ordered closest match first, and "Compare N shops" expands a retailer list.
L5. CTA copy is exactly **Shop**. Never "Shop · closest match", "cheapest", or a price. Ranking is silent.
L6. **No prices** on the CTA, caption, rows, or compare list. Rows are name + retailer (stock text as on phone is allowed). There is no Closest · Cheapest sort.
L7. Hover over a pin previews it (pin emphasis plus a piece name label) without changing the selection or the panel. Moving away restores the prior state.
L8. Pins are keyboard focusable in their phone numbering order. Enter or Space selects. Tab and arrow keys move between pins (the phone swipe-between-pins). **Esc** clears the selection, the panel returns to L3, and focus stays on the pin.
L9. **No close match** for a selected pin: the panel shows a calm no-close-match message for that piece, with **no** Shop button for it and no disabled or dead Shop. **Shop whole look** stays only if the look has at least one match.
L10. **Echo lane** *(amended 2026-10-11, chips redesign, user decision approved by Principal product)*: **at rest there is no lane, no chips and no strip** (only the hangtag row and Shop). Tapping Echo expands the lane in place **below the photo** (desktop: below the split). Lane header: small left-aligned kicker MORE LIKE THIS, a plain Playfair title ("From [look title]", no border box, no pill), then the refine chips at the top of the lane (phone 2 × 2 equal-width 44 px chips; tablet and desktop one row of four), then the reweighted looks in Home tile DNA (4-col at 1440, 3-col at 1194). No bottom sheet, nothing above the tab bar, nothing over the hero; the chips scroll away with the lane. Reduced motion: no slide-in. See FEED-ENGAGEMENT-ACCEPTANCE ET1–ET4. The current look stays put. A tile opens that look, and Back returns (#94). A reload or deep link into a look makes Back go to Home For you at the top, with no error or empty state; a lane trail survives opening a look and Back and clears when leaving the lane *(amended 2026-10-11, #94)*. *Amended 2026-12-23 (user), Echo page redesign: **L10 retired**: no inline lane or chips; Echo opens /echo/$lookId (2/3/4-col editorial grid).*
L11. Hangtags **Save · Echo · Share** are visible at rest. Echo is a ghost hangtag at every size, and **Shop** is the one primary on Look detail *(amended 2026-10-11, #92)*. Echo moves focus to the Echo section. Guest Save opens the modal "Sign in to save", and Cancel returns to the same look with the same pin selection.
L12. **Share** at ≥ 1024 is a popover anchored to Share, containing **Copy link**, plus the system share option where the browser supports it. At < 1024 Share is the phone sheet. *Amended 2026-12-25 (user), Story-ready 9:16 Share Cards: Share may also offer a **Story card** action that previews and exports a 1080×1920 PNG (Share image / Save image, with Copy link beside it), in the phone/tablet sheet and the desktop popover. This is an image export, distinct from a row of social destination icons.*
L13. *(Amended 2026-10-02.)* The look kicker shows **CREATOR** only. Look detail carries **no look-level House name, House link, chip, or Houses icon**. The only House reference on a look is a Style-linked pin (L18).
L14. **Back** (top-left of the split) returns to the prior Home (For you or Echo lane) at the same lead look and scroll position *(stay-on-look, #94; a reload or deep link into a look makes Back go to Home For you at the top with no error or empty state; amended 2026-10-11, #94)*. *Amended 2026-12-23 (user), Echo page redesign: read 'For you or the Echo page'.*
L15. Tablet 834: the dock sheet opens from **Shop** in the bottom bar. At its half height the look stays visible above it. Pin spotlight shows the phone piece card over the look.
L16. Guests get the full panel and the full dock. There is no sign-in-to-shop.
L17. Each Shop tap opens one destination. **Shop whole look** never opens multiple windows.
L18. *(v2.)* **Style-linked pin:** in the pin card (tablet), the panel lead (desktop, pin selected), and its pieces-list row, a pin linked to a Style shows the **Style name** with the **House name** small beneath it, plus a ghost **View Style** that opens Style detail. Back returns to the same look and pin selection. Retailer offers for that piece, if any, keep the L3 / L4 hierarchy. With none, the row shows View Style only and no "No close match yet". No prices. A pin with no Style link is unchanged.
L19. *(v2.)* If the Style's House is Disabled, the Style is removed, or the global Houses switch is off, the pin falls back to a plain pin (piece name + retailer, no House name).

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | L-T1 idle (bar **Shop** only, no Echo; *amended 2026-10-11, #92*) · L-T2 pin spotlight with dock sheet open · L-T4 Style-linked pin card *(new v2)* |
| Desktop 1440 | L-D1 idle, no pin (pieces list panel + Echo row, tall frame) · L-D2 pin selected / spotlight · L-D3 no close match · L-D4 Share popover · L-D5 Style-linked pin selected (panel lead + list row) *(new v2)* |
| 1194 | L-L1 split proof, pin selected |

The Save gate modal reuses Y-D5 (annotate only).

## Must not add (Look + Shop)
Prices / "from" / price sort · look-level House attribution (kicker, caption, chip) · a price or Shop on a View Style action · dual primary Shop · a narrow side panel on tablet portrait · hover-only piece info · mood pills or All styles · creator circle rail · Rank / Houses / Create chrome · peek strip · multi-window shop-all · a Share modal on desktop · extra retailer filters. *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed.

## Open for Design (Product default)
1. Hangtag placement in the split. **Default:** a Save · Echo · Share row at the top of the panel, above "Shop this look".
2. No-close-match copy. **Default:** "No close match yet", shown on the selected piece's block.
3. Dock header copy: phone frame 3 says "Shop the look" and the all-states board says "Shop this look". **Default:** "Shop this look" on all sizes, with the phone fix raised on #52.
4. Desktop Share popover content. **Default:** Copy link, plus "More…" only when system share exists. No Messages / Mail / Stories row on desktop. *Amended 2026-12-25 (user), Story-ready 9:16 Share Cards: this still bans a row of social destinations. Exporting a Story card image (1080×1920 PNG) from the desktop Share popover is allowed and is not that row.*
5. Tablet dock sheet width. **DECIDED (user feedback):** the sheet itself is max about 600 and centered, not full width. Half and full heights as on phone. See G25a.
6. How much Echo loads below the split. **Default:** it continues on scroll (as the Echo lane), with no "load more" button.

---

# 4. Board 3 — Create / edit Look (`/create`, `/looks/$lookId/edit`)

**Phone ref (locked):** board `30139629…` · frames 1 entry → 8 edit + 3b Find · motion locked

## Business use cases (tablet / desktop)
- A creator has outfit photos on a laptop (shoot exports, downloads) and wants to pin pieces with a mouse.
- A creator pastes retailer links from desktop browser tabs into piece cards.
- An iPad user pins with a finger or pencil on a bigger plate than a phone.
- A signed-in creator reopens a Draft from You on desktop and finishes it with Save changes.

## Layout per breakpoint
- **Tablet 834 (recommended):** **single column**. The phone flow with the top bar instead of tabs. The plate width is capped so the plate and the step's primary fit at 834 × 1194 without scrolling.
- **Desktop 1440:** **two-pane**. The photo plate on the left (7 of 12 columns, capped to the viewport height) and the current step on the right (5 of 12): pins list, piece card, details, publish.
- **1194:** Desktop two-pane.

## Acceptance criteria
C1. Step order is identical to phone at every size: 1 Entry → 2 Reading / preview → 3 Pin on plate (3b Find pieces) → 4 Piece card → 5 Look details → 6 Publish ready → 7 account (sheet or modal). Edit uses the same model with primary **Save changes**. *Amended 2027-01-01 (user), Search + Tags:* Look details (approved frames: "Details · Step 4 of 5", **Next**) gains an optional, collapsed **Tags** block where the creator reviews and edits AI tags; Edit look shows the same block.
C2. Two-pane: the right pane shows **only the current step**. Steps are never merged (for example details beside pins), reordered, or skipped. There is no stepper, breadcrumb, or wizard chrome, and the photo is never stamped.
C3. **Entry:** "Start with a look" plus the phone body line, primary **Choose photo**. **Camera** shows only where capture is supported (tablet yes). The left pane shows an empty plate.
C3a. *Amended 2026-12-25 (user), Instagram Import Phase 1:* `/create` Step 1 may also show the same quiet secondary **Import from Instagram** entry across viewports (multi-select up to 6 photos + optional caption paste → on-device brand suggestion chips; nothing auto-publishes; zero prices).
C3a. *Amended 2026-12-26 (user):* The 2026-12-25 Instagram Import Phase 1 clause above is withdrawn. `/create` Step 1 shows **no** **Import from Instagram** entry at any viewport (390 / 834 / 1194 / 1440) until Phase 2 connects directly to Instagram via Meta OAuth, because **Choose photo** and **Import from Instagram** both opened the same device Photo Library. Entry stays as in C3, and the Step 1 photo primary (**Choose photo**, or **Upload photo** on pointer devices) supports multi-select of up to 6 photos: the first selected photo becomes Slide 1 / Cover, and the extra photos (up to 6 in total) fill the gallery under the 2026-12-22 Multi-Photo Looks rules (C6a). Selecting a single photo still works exactly as before. Admin/concierge claimable-profile features are not affected.
C4. **Pin on plate:** click or tap on the plate places a pin, drag nudges, and delete is in the piece card. **Add pin** is visibly primary over **Done**. **Find pieces in photo** is ghost or secondary, lower weight than both.
C5. **Find (3b):** in-place "Finding…" on the plate, then suggested pins ("3 suggested · tap to edit"). Keep, nudge, or delete them with the same piece cards. It is skippable and guest OK. Soft empty: "No pieces found — tap to pin".
C6. **Piece card:** name + retailer / link, plus optional **Link a Style** (C13), with **no price field**. On desktop it sits in the right pane while the plate shows the selected pin's one-shot halo. On tablet it sits over the plate (phone).
C6b. *Amended 2026-12-23 (user), Paste-a-link Auto-Fill* **Piece card field order and auto-fill:** link-first order `Shop link → Piece → Brand → Link a Style` (no Category field; zero prices anywhere) on phone, tablet and desktop. Non-blocking `Reading link…` state (fields stay editable), `✓ Auto-filled from link` + inline `Undo` suggest-and-confirm state (never overwrites user-typed text), calm manual fallback when a link can't be read. Piece card/sheet uses locked `r12` corner radius.
C6a. *Amended 2026-12-22 (user), Multi-Photo Looks v1* **Photos manage strip (Create / Edit / Admin Claims):** a shared 6-photo strip — `Cover` + up to 5 detail photos — with add, reorder, remove and `Set as cover`. Phone: in the Details step; desktop: right pane. Swapping the cover on a look with pins opens a confirm sheet: **Move pins** (primary), **Clear pins**, **Cancel**. Extra slides auto-center 3:4 (per-slide crop is later).
C7. Create pins are keyboard focusable. A focused pin can be nudged from the keyboard and removed with a visible Delete control (keyboard shortcuts are never the only way).
C8. Publish needs ≥ 1 pin. The link is optional with a soft warning, as on phone.
C9. Guest **Publish** or **Save draft** opens the same account sheet (tablet) or modal (desktop) with the matching context line. Cancel returns to the same step with pins intact. Success resumes the action. *Amended 2027-01-01 (user), Search + Tags:* Guests may edit tags locally; **Next**, **Save draft** or **Publish** opens the same account sheet and keeps the edits. Launch sign-in is email only (Admin toggles off); when the Admin Google toggle is on, Google first then email (#191); Apple follows its own toggle.
C10. **Look details:** Title plus optional Caption, then **Continue**. **Publish ready:** primary **Publish**, ghost **Save draft**. **Edit:** "Edit look", primary **Save changes**. *Amended 2027-01-01 (user), Search + Tags:* Look details also shows the optional Tags block (collapsed by default, "Tags · N suggested" + tertiary **Review**), never required. Title uses Title B: a 48pt pill with r24 that grows into a rounded box keeping r24 when the title wraps. Caption keeps r12. Long desktop forms use a fixed bottom action bar aligned to the form column; the guest "not signed in" banner stays pinned under the header. Unpublished-draft and published-edit button labels stay as currently shipped.
C11. Motion matches the locked Create table (static hint, no pulse (amended 2026-10-12, pin spec v1), suggest stagger, card rise, one-shot halo) at every size. Reduced motion settles instantly.
C12. No Echo and no Share before publish, no prices, no mood pills, and no desktop essay copy. *Amended 2027-01-01 (user), Search + Tags:* Owner-only tag chips in the Tags block are allowed and are not mood pills; mood pills stay banned.
C13. *(v2, Phase 1.)* **Link a Style:** an optional field on the piece card. It is a type-ahead search over Styles from Live Houses (rows: thumb · Style name · House name small). A pick becomes a removable chip (Style · House) with **Remove link**. One Style per pin. It is never required for Publish, adds no step, and is hidden when the global Houses switch is off. On desktop it sits in the right-pane piece card, and on tablet in the card over the plate.

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | C-T1 pin on plate · C-T2 piece card · C-T3 Link a Style picker *(new v2)* · C-T4 6-photo manage strip *Amended 2026-12-22 (user), Multi-Photo Looks v1* |
| Desktop 1440 | C-D1 entry · C-D2 pin on plate · C-D3 Find pieces (3b) · C-D4 piece card · C-D5 publish ready · C-D6 edit / Save changes · C-D7 piece card with Link a Style picker open + linked chip *(new v2)* · C-D8 6-photo manage strip (Cover + up to 5, reorder, remove, Set as cover) + cover-swap confirm sheet (Move pins / Clear pins / Cancel) *Amended 2026-12-22 (user), Multi-Photo Looks v1* |
| 1194 | None (inherits desktop) |

Steps 2 (preview) and 5 (details) plus the account modal are annotated on the board and reuse the right-pane pattern and Y-D5.

## Must not add (Create)
A stepper or progress wizard · two steps visible at once · a reordered flow · price fields · Echo / Share pre-publish · a "drag files here" essay or extra upload copy · dual primaries · mood pills · Houses chrome (the optional **Link a Style** field is the only exception). *Amended 2027-01-01 (user), Search + Tags:* Owner-only tag chips in Details / Edit look are allowed; mood pills stay banned.

## Open for Design (Product default)
1. Tablet 834: single column vs two-pane. **Default:** single column. Two-pane starts at 1024.
2. Nav during pinning (phone hides tabs on 3 / 3b / 4). **Default:** the slim top bar stays visible at ≥ 768.
3. Pin hint copy with a pointer. **Default:** "Click the look to place a pin" at ≥ 1024 with a fine pointer. Phone copy on touch.
4. Keyboard nudge step. **Default:** arrow = 4px, Shift + arrow = 16px. Delete / Backspace removes, and the visible Delete control stays.
5. Desktop Camera and drag-drop. **Default:** Camera hidden without a capture device. Drop is not boarded. Eng may treat a drop on the empty plate as Choose photo with no new UI.
6. Pane split. **Default:** 7 / 5 columns, matching the Look + Shop split.

---

# 5. Board 4 — You / auth (Saved wardrobe + account sheet)

**Phone ref (locked):** you1 Saved 2-col `c368ffdc…` v3 · all-states `648fb0d5…` v4 · account sheet (Create frame 7 DNA)

## Business use cases (tablet / desktop)
- A shopper reviews the Saved wardrobe on a big screen before deciding what to shop.
- A creator opens Drafts on desktop to finish a look started on phone.
- A user signs in on desktop to sync saves made on phone.
- An operator with the Admin role reaches Admin from You (board 6).

## Layout per breakpoint
- **Tablet 834:** segment control **Saved · Drafts · Profile** at the top. Saved is a **3-col** grid. Drafts and Profile use a constrained single column. The account surface is a bottom sheet.
- **Desktop 1440:** the same segment control. Saved is a **4-col** grid across the 1280 container. Drafts and Profile use a constrained centered column. The account surface is a **centered modal**.
- **1194:** Desktop (Saved 4-col).

## Acceptance criteria
Y1. The segment control **Saved · Drafts · Profile** sits at the top at every size, with Saved as the default. It is never a side rail.
Y2. **Saved signed-in:** 3 columns at 768–1023 and 4 columns at ≥ 1024. Large 3:4 full-bleed tiles, gutter 16 / 24, scarce Playfair title overlay optional. Tap opens Look detail.
Y3. The Saved tile hangtag stays at the locked size (about 14px stroke in about 28px soft chip, ≥ 44 hit) at every size. It does not scale up with the tile.
Y4. **Guest You:** "Saved" / "Save looks while you browse" plus primary **Sign in**, which opens the sheet or modal with "Sign in to sync You". No fake grid.
Y5. **Signed-in empty:** "Nothing saved yet" / "Hangtag looks you love while you browse. They land here." No skeleton grid.
Y6. **Drafts:** a list or rail at every size, never a grid. Rows show the title plus a meta line (for example "3 pins · edited today") and **Edit**, which opens Create edit with Save changes. *(Amended 2026-12-18 (user): You → Drafts may also list the owner's own looks. "Not published" rows (owned unpublished looks) show title, meta, **Edit** and **Publish**; rows in a "Published" section (the owner's published looks) show title, meta, **Edit** and **Unpublish**. The local in-progress draft row keeps title, meta and Edit only. Drafts stays a list or rail, never a grid. This accepts the PR #287 change.)*
Y7. **Profile:** initials avatar, name, email, **Sign out** (ghost / danger-quiet). The **Admin** row appears only for the Admin role (board 6). There is no stats dump and no settings.
Y8. **Account:** tablet uses a bottom sheet and desktop a centered modal, with the G21 content and G22–G23 behavior. After auth from You empty, the page lands on Signed-in Saved. After auth from a look, the hangtag fills (post-auth resume).
Y9. Top bar You follows G8–G9 (avatar when signed in, no separate Sign in button).
Y10. You never shows Scouted, Houses, a Following list, Rank, a Creators hub, ~~"Your published looks"~~, social auth, Echo chrome, or prices. *(Amended 2026-12-18 (user): the owner's own published looks are allowed inside You → Drafts, as a "Published" section listing the user's published looks with **Edit** and **Unpublish** actions, next to "Not published" rows for unpublished looks, as shipped in PR #287. There is still no separate "Your published looks" segment or tab; the segment control stays Saved · Drafts · Profile. Everything else in this list is unchanged.)*

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | Y-T1 Saved signed-in 3-col · Y-T2 account sheet over guest empty |
| Desktop 1440 | Y-D1 Saved signed-in 4-col · Y-D2 Saved guest empty · Y-D3 Drafts · Y-D4 Profile (shopper) · Y-D5 account modal (annotate Save / Publish / Save draft / Follow / You entries) |
| 1194 | None (inherits desktop) |

Signed-in empty and post-auth resume are annotated on the board.

## Must not add (You)
A Drafts grid · a side rail of segments · a full-page login · a Sign in button in the top bar · social auth · Scouted / Houses / Following · settings junk · stats · prices · an Admin row for non-admins.

## Open for Design (Product default)
1. Saved at 1024–1279. **Default:** keep 4-col as decided, not the Home 3-col.
2. Drafts and Profile column width on desktop. **Default:** max 720, centered. Saved uses the full 1280.
3. Modal width. **Default:** 480.

---

# 6. Board 5 — Houses Scouted-first (`/houses`, `/houses/$labelId`)

**Phone ref (locked):** Scouted index `573f6208…` · House profile `63e9cc29…` · Follow gate `210e347a…` · ~~Entry from look `c8dadc2d…`~~ (retired 2026-10-02) · Looks → Houses `a18f9b8f…` · Following `95f7f743…` · All-states `a10f052c…`

## 6.0 Houses model: Lines & Styles (amended 2026-10-02, user correction)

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

## 6.0b Separation rule, navigation, and global Houses switch (amended 2026-10-02, user)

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

## 6.0c Looks → Styles links: Style-linked pins and feed Style cards (amended 2026-10-02 v2, user)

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

## Business use cases (tablet / desktop)
- A shopper explores labels editorially on a laptop and scans many house covers at once.
- A shopper opens a House from the Houses index, browses its Lines, and opens Styles large on desktop.
- A shopper follows a House after signing in on desktop.
- A label checking how it appears among Scouted houses (and finding **For houses**, board 6).

## Layout per breakpoint
- **Tablet 834:** top bar with **Houses** active. Index header ("Houses", scarce **For houses**; Back only when arriving from a deep link). Scouted section first, then More houses, as **2-col** cover cards. The profile has a hero, then a 2-col **Lines** grid. Line view is a 2-col **Styles** grid. Style detail is single column (images, then info).
- **Desktop 1440:** the same order with **4-col** cards (3-col at 1024–1279). The profile hero pairs a portrait House cover with name, Scouted mark, city line, and **Follow**. **Lines** follow as a 4-col grid of Line covers. Line view is a 4-col Styles grid. **Style detail** is a split: images 7/12 on the left, and on the right (5/12) name, Line · House links, description, and the optional **Visit [House]** ghost.
- **1194:** Desktop with 3-col.

## Acceptance criteria
HS1. The index scales like Home: 2 columns at 768–1023, 3 at 1024–1279, 4 at ≥ 1280. Gutter 16 / 24. Covers are 3:4.
HS2. The **Scouted** section always leads (mark plus "Picked by Looktag — clothes and covers first."), followed by **More houses** with the same card DNA and a quieter title.
HS3. Cards show the cover, the Playfair name, and the quiet Scouted mark when true. Tap opens the profile. No mood tags, counts, or Rank. *Amended 2027-01-01 (user), Search + Tags:* Moods are removed; no mood tags.
HS4. **House profile** *(amended 2026-10-02)*: a House cover hero (never a look), "House" kicker, Playfair name, Scouted mark, one short line (for example "Paris · charcoal coats & numbered cuts"), primary **Follow**, then the House's **Lines** (Line covers: Line name plus first Style image, 3:4) in the Home grid scale, in manage order. There are no looks on the profile. Tapping a Line opens the Line view.
HS5. Guest **Follow** opens the sheet or modal with "Sign in to follow". Cancel returns to the same profile. Success resumes as **Following** (filled).
HS6. *(Amended 2026-10-02.)* The main consumer entry point is the **Houses** nav item (2nd phone tab, 2nd top-bar item at ≥ 768), which is active on index, profile, Line view, and Style detail. Looks carry no look-level House link (L13). The v2 entries go straight to Style detail: Style-linked pins (L18) and feed Style cards (H20). There is no Houses link in the Looks page header, Look detail, You, or Create.
HS7. **For houses** stays as quiet on the index header as on phone. Its behavior is owned by board 6.
HS8. *(Amended 2026-10-02.)* A **Disabled** House, with all its Lines and Styles, never appears on the index, profile, Line view, or Style detail, at any size. Deep links show a calm not-found (board 6). Pins linked to its Styles fall back to plain pins (L19), and its Styles leave the feed (H20).
HS9. No mood chips, House rank, search, filter, sort, stats disclosure, counts, or Apply CTA, at any size. House content uses only the words **Lines** and **Styles**, never "Collections" or "Pieces". *Amended 2027-01-01 (user), Search + Tags:* The header search icon on the Houses masthead is allowed and opens `/search`; Houses itself still has no search field, filter or sort. Mood chips stay banned.
HS10. Back returns to the prior page: Style detail → Line view → profile → index → Looks.
HS11. **Line view:** Line name (Playfair) with an optional one-line note, then its **Styles** as 3:4 tiles (Style name only) on the Home scale 2 / 3 / 4, in manage order. A tile opens Style detail.
HS12. **Style detail:** Style images (3:4; swipe on tablet, a thumbnail strip or stack on desktop), Style name, the Line name and House name as quiet text links (in-House navigation only), and an optional description. **No prices**, pins, Shop, Echo, Save, or retailer rows. At most one plain ghost **Visit [House name]** button, linking to the House's own site, shown only when set (Open #5).
HS13. **Shopper actions:** **Follow** on the profile is the only gated action. There is no Save on Styles in Phase 1 (Open #6). Browsing is guest-open.
HS14. **Empty states:** a House with no Lines shows the hero, Follow, and the single calm line "No Lines yet." A Line with no Styles is not shown to shoppers.
HS15. **Global switch off** (§6.0b): no Houses nav item at any size (the nav is Looks · Create · You). `/houses` and every House, Line, or Style URL shows the calm page "Houses aren't available right now" with one **Back to Looks**. **For houses** is hidden. Follow is not shown. No feed Style cards appear, Style-linked pins fall back to plain pins, and Create hides Link a Style.

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | HS-T1 Scouted index · HS-T2 House profile (Lines) · HS-T3 Line view (Styles) *(new)* |
| Desktop 1440 | HS-D1 Scouted index (Scouted + More houses + For houses) · HS-D2 House profile with Lines (Follow idle) · HS-D3 Follow gate modal · HS-D4 **Houses top-bar item active** (rework of Looks → Houses: no header link; look kickers CREATOR only) · HS-D5 Line view (Styles 4-col) *(new)* · HS-D6 Style detail *(new)* · HS-D7 Houses off: 3-item top bar + "Houses aren't available right now" *(new)* |
| 1194 | None (inherits desktop) |

Following (post-auth) and the empty state (House with no Lines) are annotated on the board. *(Entry from look is retired 2026-10-02.)*

## Must not add (Houses)
A Houses link in the Looks page header · a Houses item while the switch is off · a 5th destination · Rank / House rank · mood pills · filters · Apply in consumer chrome · Admin chrome · House looks / "looks by this House" · "Collections" or "Pieces" wording for House content · Save, Shop, or pins on Styles · stats · prices · Echo peel chrome · stamp micro-grids · a wide banner hero that crops the cover. *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed.

## Open for Design (Product default)
1. Lines and Styles grid scale. **Default:** the Home scale (2 / 3 / 4), not the Saved scale (3 / 4), for consistency within the board.
2. Desktop profile hero. **Default:** a portrait cover spanning 1 column (4-col) with name, Scouted, line, and Follow beside it. No full-width banner.
3. ~~Houses control in the Looks header~~ → **superseded 2026-10-02:** Houses is the 2nd top-bar item.
4. Empty Scouted / House with no Lines. **Default:** annotate one calm line each ("No Lines yet." for the House).
5. Style outbound link. **Default:** one House-level plain ghost **Visit [House name]** on Style detail (optional House Website field). No per-Style shop links. *Open question for the user.*
6. Save a Style. **Default:** no. Follow a House only in Phase 1, with Style save deferred. *Open question for the user.*

---

# 7. Board 6 — Admin + House account (`/admin`, `/house`) — **desktop-first**

**Phone ref (locked):** hub `d7a3d6bd…` · Houses queue `3b81672b…` v4 · Admin gate `6bc972a2…` · House gate `ad09a3f9…` · House apply `d75acb6c…` · House manage Live `c9e106f8…` · Scouted For houses `0d12dbb3…` · You → Admin `b3aa3fd9…` · You shopper-only `69d1b528…` · All-states `a6f97251…` v8

**Desktop-first callout:** operators review queues at a desk, and houses manage their studio from a laptop. The desktop frames are the primary responsive reference for this board. The phone stays fully supported, and the locked phone frames remain authoritative for behavior.

## Business use cases (tablet / desktop)
- An operator clears the Waiting queue in one sitting and needs every row's state and actions scannable at once.
- An operator toggles Scouted, or disables and re-enables a Live house, while seeing the whole list.
- A house applies, then later edits its details and its **Lines** side by side on a laptop, and adds **Styles** to each Line.
- An operator on an iPad does a quick queue pass between meetings.

## Layout per breakpoint
- **Tablet 834:** Admin hub, queue, gates, apply, and manage follow the phone layouts in a constrained single column. Gates use bottom sheets.
- **Desktop 1440:** the hub is a narrow single column. The **queue is a table-like list** (Waiting section, then All houses). Gates use centered modals. Apply is a single centered column. **House manage is two-pane.**
- **1194:** Desktop.

## Acceptance criteria
**Entry and account model**
A1. The **Admin** row appears on You → Profile only when the account has the Admin role, in the same position at every size. It never appears in the top bar, a side rail, or for guests or shoppers.
A2. Admin row → `/admin` hub with no second sign-in. The top bar stays the consumer bar (Looks · Houses · Create · You, or three items when Houses is off) with You active. The hub has **Back** to You.
A3. Guest on `/admin`: the dimmed hub sits behind the modal (desktop) or sheet (tablet) "Sign in for admin", with Email, **Continue with email**, **Cancel**. Cancel returns. A signed-in non-admin gets the calm deny with no queue visible.
A4. `/admin` is a secondary deep link. The primary path is the You row.

**Hub and queue**
A5. The hub shows title "Admin", "System tools.", and these rows only, in this order: **Houses** (the queue row, "Approve · Scouted"), a separate **Houses for shoppers** row with the global switch (A5a), and **Feed & discovery** (opens `/admin/feed`; FEED-ENGAGEMENT AF1). No Later stubs, no other sections, no side nav, at any width *(amended 2026-10-11, housekeeping)*.
A5a. *(Amended 2026-10-02.)* A dedicated **"Houses for shoppers"** row in the Admin hub (separate from the Houses queue row) carries the **global Houses section switch** (44 × 26) with status "On · visible to shoppers" / "Off · hidden from shoppers". Each flip opens a confirm (modal on desktop, sheet on tablet): "Turn off Houses?" with primary **Turn off Houses** and **Cancel**, or "Turn Houses back on?" with **Turn on Houses** and **Cancel**. Cancel leaves the switch unchanged. The queue stays fully usable while Houses is off. The switch is separate from per-House **Disable** (A10) and never changes any House's status.
A6. Desktop queue: a table-like list with two sections in phone order, **Waiting** first and then **All houses**. Columns are House (name + city, truncate), Status (one badge recipe), Scouted (switch 44 × 26, on Live and Disabled rows only), and Actions (a fixed column).
A7. Actions by state, exactly as phone v4:
   - **Waiting:** Approve · Decline · Hold
   - **Live:** Scouted switch plus **Disable**
   - **Disabled:** Scouted forced off (muted) plus **Enable**
   - **Hold:** Approve · Decline
   - **Declined:** Approve · Decline
A8. **Decline** never appears on Live or Disabled rows. **Disable** never appears on application rows. Decline ≠ Disable.
A9. Uniform controls: every row button is `btn-sm` (36 visual, 44 hit, radius and type as v4) with equal width. Action slots line up vertically across rows. Approve and Enable are primary (solid fill), and Decline, Hold, and Disable are ghost (outline, no fill), per G35. State is never shown by color alone.
A10. **Disable** sets the badge to Disabled, forces Scouted off, and hides the House **and all its Lines and Styles** from every consumer surface. **Enable** restores Live.
A11. No search, filter, sort, pagination controls, bulk select, Rank, or prices. The current app's queue search / filter / sort / pagination must not return.
A12. Keyboard: row controls tab in order, and the switch toggles with Space. Buttons have accessible names that include the house name (for example "Approve Linen Room").
A13. Tablet 834: the queue keeps the phone card anatomy (top row name + city | status chip, bottom row actions) in a constrained single column.

**House session**
A14. `/house` at every size: the top bar shows the wordmark and optional **Back to Looktag** only. There is no shopper nav (Looks · Houses · Create · You), no shopper avatar, and no You chrome.
A15. House gate: a guest on `/house` or **For houses** (Scouted) gets the modal (desktop) or sheet (tablet) "Continue as a House", with Email, **Continue with email**, **Cancel**. Cancel returns. A shopper session on `/house` gets the calm redirect to the House gate.
A16. **House apply:** a single centered column at tablet and desktop. "Apply" plus "First-time house — name, city, about. No moods.", fields House name · City · About, primary **Submit**. No mood pills. *Amended 2027-01-01 (user), Search + Tags:* Copy becomes "First-time house: name, city, about." with no mention of moods.
A17. **House manage Live** (desktop) *(amended 2026-10-02)*: two-pane. Left: house name, **Live** badge, and fields House name / City / About / Website (optional, Open #8). Right: **Lines** with **Add line** and rows (name, tag, reorder handle, **Edit**, **Remove**). There is one primary, **Save changes**.
A17a. **Line editor** (opens from a Line row; on desktop it takes over the right pane, and on phone or tablet it is its own screen): Line name, tag, optional note, then **Styles** with **Add style** and rows (thumb, name, reorder, **Edit**, **Remove**). Empty: "No Styles in this Line yet." with primary **Add style**.
A17b. **Style editor:** photo(s) (at least 1), Style name, optional description, and one primary **Save changes**. No price field, no pins, no retailer or Shop fields.
A17c. Reorder (Lines and Styles) works by drag and by visible **Move up / Move down** controls, keyboard-reachable. It is never drag-only.
A17d. Empty House: the Lines pane shows "No Lines yet. Add your first Line." with **Add line**. House manage never shows looks or a way to add or tag looks.
A17e. **Houses off** (default, open question): House manage is read-only with the notice "Houses are paused on Looktag right now. Your Lines and Styles are safe." There are no edit controls and no **Save changes**. Apply is closed.
A18. Tablet 834: House manage stays single column as on phone.
A19. Pending, Declined, and Disabled House states use a single centered column with calm messaging at tablet and desktop. The Disabled state shows operator-disabled messaging only.
A19a. State copy (decided 2026-09-29), identical at every size:
   - **Pending:** title "Application in review". Body "Thanks for applying. We'll email you once your House is reviewed." One ghost button **Back to Looks**.
   - **Declined:** title "Application not approved". Body "Your House wasn't approved this time. You can still browse and save looks." One ghost button **Back to Looks**. No reapply control in Phase 1.
   - **Disabled:** title "House paused". Body "Your House is hidden from shoppers right now. Your Lines and Styles are safe." One ghost button **Back to Looks**. No reason text and no self-serve Enable.
   - **Non-admin deny (`/admin`):** title "Admins only". Body "This area is for the Looktag team." One ghost button **Back to You**. No queue, counts, or house names visible behind it.

## Required frames
| Breakpoint | Frames |
|---|---|
| Tablet 834 | A-T1 Houses queue (all five row states) · A-T2 House manage Live (Lines) · A-T3 Line editor (Styles) *(new)* |
| Desktop 1440 | A-D1 Admin hub (+ global Houses switch) · A-D11 Houses switch confirm modal *(new)* · A-D2 Houses queue table (Waiting, Live, Disabled, Hold, Declined) · A-D3 Admin gate modal (guest `/admin`) · A-D4 You → Admin (Profile with Admin row) · A-D5 You shopper-only (Admin absent), boarded as a pair with A-D4 · A-D6 House gate modal from Scouted **For houses** · A-D7 House apply · A-D8 House manage Live two-pane (fields left, **Lines** right) · A-D9 Line editor with Styles *(new)* · A-D10 Style editor *(new)* |
| 1194 | None (inherits desktop) |

Pending, Declined, and Disabled House states, the non-admin calm deny, and the empty House / empty Line states are annotated on the board.

## Must not add (Admin + House)
An Admin or House item in the top bar or a side rail · any hub row beyond **Houses**, **Houses for shoppers** and **Feed & discovery** *(replaces the stale "a 4th destination"; amended 2026-10-11, housekeeping)* · Later admin sections (Shops, Studio, Look, Signals) · queue search / filter / sort / pagination / bulk actions · Rank · prices · mood pills on apply · Decline on Live · shopper chrome in the House session · a role picker or multi-role mixer · Profile "Your house" · full-page login · "Collections" or "Pieces" wording in House manage · price fields on Styles · House-side links to looks (adding, tagging, listing, or counting looks).

## Open for Design (Product default)
1. Tablet queue format. **Default:** phone card list at 834. The table starts at 1024.
2. Queue column header row. **Default:** one quiet Figtree 11 kicker row (House · Status · Scouted · Actions).
3. **Save changes** placement in two-pane manage. **Default:** one Save changes at the foot of the left pane that commits both panes (phone has one Save changes).
4. Hub width on desktop. **Default:** max 720, centered.
5. Declined row keeps **Approve · Decline** per v4, although the brief says Decline is for Waiting only. **Default:** phone parity. Raise any change on #56, not here.
6. House sign-out or account controls (not on the phone board). **Default:** out of scope for responsive. If needed, add on phone first.
7. Long queues. **Default:** a continuous list with no pagination UI. Eng may lazy-load silently.
8. House Website field (feeds **Visit [House]** on Style detail). **Default:** an optional field in manage only (apply stays House name · City · About). Dropped if the user rules out the outbound link.
9. Houses-off House manage. **Default:** read-only with paused notice and apply closed. *Open question for the user.*

---

# 8. GitHub plan (not filed; docs-only)

- File **six new responsive sub-issues under parent #50**, one per board. Each is filed **only after that board's responsive frames are user locked**, in board order as locks land.
- Each issue links its phone sub, links the matching section of this doc, and lists the boarded frames (draftIds and previews once they exist). Each carries the design-lock footer (not an eng handoff).
- Label **`product`**. No assignees, no @Engineer, no PRs. Docs-only, not for eng pickup.
- Phone issues #51–#56 get exactly **one line**: "Responsive: see #NN". No other edits to the locked phone bodies.

| New sub (proposed title) | Links phone sub | Doc section |
|---|---|---|
| Phase 1 responsive: Home + Echo (tablet + desktop) | #51 | §2 |
| Phase 1 responsive: Look detail + pin → Shop (tablet + desktop, 1194 proof) | #52 | §3 |
| Phase 1 responsive: Create / edit Look (tablet + desktop) | #53 | §4 |
| Phase 1 responsive: You / auth (tablet + desktop) | #54 | §5 |
| Phase 1 responsive: Houses Scouted-first (tablet + desktop) | #55 | §6 |
| Phase 1 responsive: Admin + House account (desktop-first) | #56 | §7 |

Two phone-level follow-ups surfaced while writing this doc belong on the phone issues, not the responsive ones, and are **not filed**: the price scrub on the Home Echo frames (#51) and the dock header copy mismatch (#52).
