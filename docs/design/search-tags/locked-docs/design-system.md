# Looktag design system (Superdesign summary)

Adapted from `/workspace/looktag-design-system/DESIGN-SYSTEM.md` for this repo’s Superdesign init.
Tokens live in `src/styles.css` (`@theme` / `:root`) and are inventoried in `src/lib/design/system.ts`. Default skin: **Ink**.

**North star:** Classy editorial fashion — scarce chrome, **look is hero**, one primary action per screen.  
**Skins:** Desktop website (≥768px) · Mobile web · App (Capacitor).  
**Stack:** React 19 · TanStack Router/Start · Vite · Tailwind v4 · Radix/shadcn-style UI · Figtree + Playfair Display.

---

## Principles

1. **Look is hero** — chrome never competes with the plate.
2. **One primary action** per screen/state (**Shop**, Publish, Continue). Echo is a ghost hangtag, never a primary action *(amended 2026-10-11, #90, #92)*. Closest-match is ranking only — never CTA copy. No prices on Look+Shop chrome.
3. **Guest-first** — browse & shop without account; auth sheet only on Save / Follow / Publish.
4. **Grey three-surfaces** — ground (`#F4F4F4`), ink (`#111111`), studio (`#111111`). No extra hues except destructive (`#7A3A3A`).
5. **Two type families only** — Figtree (UI) + Playfair Display (titles / wordmark).
6. **Tokens only** — no raw hex in JSX; add to CSS + `system.ts` together.
7. **Device-real** — iOS ≥16px fields, safe areas, keyboard-safe sheets, 44px targets.

---

## Ink palette (consumer default)

| Role | Token | Hex |
| --- | --- | --- |
| Page ground | `background` | `#F4F4F4` |
| Ink / text / primary CTA | `foreground` / `primary` | `#111111` |
| Raised card | `card` | `#FFFFFF` |
| Quiet fill | `muted` | `#ECECEC` |
| Secondary text | `muted-foreground` | `#6B6B6B` |
| Hover wash | `accent` | `#E8E8E8` |
| Hairline | `border` | `#E0E0E0` |
| On primary | `primary-foreground` | `#F4F4F4` |
| Danger | `destructive` | `#7A3A3A` |
| Photo ground | `studio` / `studio-fg` | `#111111` / `#F4F4F4` |

Admin skins (Paper, Night, Snow, Stone, Carbon, Slate, Bone, Navy, Moss) remain via `html[data-theme]` — Phase 1 consumer default stays Ink.

---

## Typography

- **Figtree** — kicker 11 · caption 13 · body 14 · lead/inputs **16**
- **Playfair Display** — card title 20 · section clamp 20–28 · screen clamp 24–36 · hero wordmark 72 italic (desktop masthead)
- Titles wrap (max ~2 lines) — never ellipsis screen/section/card/native-header titles *Amended 2027-01-02 (user), Look card D:* Look card D titles show the full title with balanced wrap and no line cap.

---

## Spacing · radius · elevation · motion

- Space: 4 / 8 / 12 / 16 / 24 / 32 / 48 (`--space-1`…`7`); thumb/sheet safe pads for docks
- Radius: xs4 · sm8 · md12 (controls) · lg16 · xl24 (cards/plates/sheets)
- Elevation: `shadow-border` rest · `shadow-border-hover` lift — not 1px solid on cards
- Motion: quick 150 · fast 250 · slow 400; ease-out / ease-smooth-out; honor `prefers-reduced-motion`
  - Create pin (subtle): static hint (no pulse, amended 2026-10-12) · suggest stagger · card rise · one-shot halo; honor reduced-motion
  - **Pin spec v1 (USER LOCKED 2026-10-12, PIN-CROP-ACCEPTANCE P1–P16):** one pin everywhere. A **28px white dot** (#FFFFFF) inside a **44px hit area**, with the number in **#111 Figtree 700 12px** (always numbered, matching the Shop row). Shadow `0 0 0 1px rgba(17,17,17,.12), 0 2px 6px rgba(0,0,0,.30), 0 0 12px rgba(0,0,0,.18)`. **Selected:** same 28px, **#111 fill with a white number**, a **2px white ring and a 6px white halo** (40%) (`0 0 0 2px #FFF, 0 0 0 6px rgba(255,255,255,.40), 0 4px 12px rgba(0,0,0,.36)`). **Focus-visible:** a 3px white gap plus a 2px #111 ring (38px total). **No pulse** and no size change between states. Never partly clipped: near an edge the hit area and dot nudge inside, and a hidden pin shows a "+N pieces" chip (P13–P14).

---

## Layout breakpoints

| Range | Chrome |
| --- | --- |
| <768px | Phone product: full-bleed plates, bottom **TabBar**, sheets |
| ≥768px | Website: **WebHeader** masthead, portrait grid, **no tab bar**, no fake bezel |
| ≥1024px | Desktop look detail: sticky photo + shop column |

Plates never stretch edge-to-edge on desktop.

---

## Chrome budget (Phase 1)

- **Nav:** Looks · Houses · Create · You (three when Houses is off) *(amended 2026-10-11, #90; the shipped `src/components/layout/app-nav.ts` still has the older three items; redesign target amended 2026-10-02)*
- **Home (Echo locked):** For you snap + A′; no mood pills / creator circles on default; Echo peel + editorial beats *Amended 2027-01-01 (user), Search + Tags:* Moods are removed on web and native; mood pills/chips stay banned.
- **Create (USER LOCKED 2026-09-26):** Pin on the plate phone board; subtle motion locked
- **You + auth (USER LOCKED 2026-09-26):** Savedwardrobe; **Saved 2-col Phase 1 locked**; bottom account sheet; soft gaps: guest draft republish in flight; entry pills=annotation; layout iterate post-lock
- **Houses (Scouted-first boarded 2026-09-26):** Superdesign frames 1–6 + all-states via import-design-draft (0 credits) · **await Product clear** · *(amended 2026-10-02: Houses IS a top-level tab, Looks · Houses · Create · You)* · no Rank/moods/Apply/Admin in consumer chrome *Amended 2027-01-01 (user), Search + Tags:* Moods are removed on web and native; mood pills/chips stay banned.
- **Kill from consumer chrome:** Rank, persistent How-to, release banners, Admin (admin is deep-link / trailing for admins only)

---

## Iconography & density

- Lucide stroke icons 16–20px inside 44px hit targets
- Scarce labels: icon-only OK with aria-label (Save, Share) *(amended 2026-10-11, #90: “More like this may show text” removed)*
- No badge piles on plates — one meta caption line max

---

## Upstream reference (verbatim principles source)

The Phase 1 brief that this summary adapts:

```markdown
# Looktag Phase 1 — Design System

**Status:** Source of truth for Phase 1 revamp (Looks · Houses · Create · You; three when Houses is off) *(amended 2026-10-11, #90)*  
**North star:** Classy editorial fashion — scarce chrome, look is hero, one primary action per screen.  
**Skins:** Desktop website (≥768px) · Mobile web · App (mobile + camera / haptics / OS share)  
**Out of scope:** Houses Phase 2 expansion · Rank · new IA

Implement against existing tokens in `src/styles.css` (`@theme` / `:root`) and inventory in `src/lib/design/system.ts` / `/admin/look`. Extend — don’t fork a second palette.

---

## 1. Principles

1. **Look is hero** — chrome never competes with the plate.
2. **One primary action** per screen/state (**Shop**, Publish, Continue). Echo is a ghost hangtag, never a primary action *(amended 2026-10-11, #90, #92)*. Closest-match is ranking only — never CTA copy. No prices on Look+Shop chrome.
3. **Guest-first** — browse & shop without account; sheet only on Save / Follow / Publish.
4. **Grey three-surfaces** — ground, ink, studio. No extra hues except destructive.
5. **Two type families only** — Figtree (UI) + Playfair Display (titles / wordmark).
6. **Tokens only** — no raw hex in JSX; add to CSS + `system.ts` together.
7. **Device-real** — iOS ≥16px fields, safe areas, keyboard-safe sheets, 44px targets (see Mobile Appendix).

---

## 2. Color (Ink default)

| Token | CSS | Hex | Role |
| --- | --- | --- | --- |
| background | `--color-background` | `#F4F4F4` | Page ground |
| foreground | `--color-foreground` | `#111111` | Ink / primary text |
| card | `--color-card` | `#FFFFFF` | Raised surface |
| muted | `--color-muted` | `#ECECEC` | Quiet fill |
| muted-foreground | `--color-muted-foreground` | `#6B6B6B` | Secondary text |
| accent | `--color-accent` | `#E8E8E8` | Hover wash |
| border | `--color-border` | `#E0E0E0` | Hairline |
| primary | `--color-primary` | `#111111` | Primary CTA fill |
| primary-foreground | `--color-primary-foreground` | `#F4F4F4` | On primary |
| destructive | `--color-destructive` | `#7A3A3A` | Remove / danger only |
| studio | `--color-studio` | `#111111` | Photo / device ground |
| studio-fg | `--color-studio-fg` | `#F4F4F4` | Type on studio |

Theme palettes (Paper, Night, Snow…) remain admin-selectable via `html[data-theme]`. Phase 1 consumer default = **Ink**.

---

## 3. Typography

| Role | Token / class | Size | Family | Notes |
| --- | --- | --- | --- | --- |
| Kicker | `text-kicker` / `ds-kicker` | 11px | Figtree | Uppercase / section label |
| Caption | `text-caption` | 13px | Figtree | Meta, tab labels, plate caption |
| Body | `text-body` | 14px | Figtree | Secondary copy |
| Lead / inputs | `text-lead` | **16px** | Figtree | **All form fields ≥16px (iOS)** |
| Card title | `ds-card-title` | 20px wrap | Playfair Display | Panel titles |
| Section | `ds-section-title` | clamp 20–28 | Playfair Display | Pieces, sections |
| Screen | `ds-screen-title` | clamp 24–36 | Playfair Display | Look / screen titles |
| Hero wordmark | `text-hero` | 72px | Playfair Display italic | Desktop masthead only |

**Rules:** Titles wrap (max ~2 lines) — never ellipsis screen/section/card/native-header titles. Plate meta = one Figtree caption line.

---

## 4. Spacing

`--space-1`…`--space-7` → 4 / 8 / 12 / 16 / 24 / 32 / 48px.

**Phase 1 additions (document in CSS):**
- `--space-safe-bottom`: `env(safe-area-inset-bottom)`
- `--space-thumb`: 16px padding above home indicator for primary CTAs in sheets
- `--dock-sticky-top`: `4.75rem` (md) / `5.25rem` (lg) under masthead

---

## 5. Radius
*Amended 2027-01-01 (user), Search + Tags:* **Inputs:** every single-line text input is a full pill (radius = height / 2: search 44/r22, form fields 48/r24), 20pt left padding, label indented 20pt to align with the text. Create Details Title = Title B (48pt pill r24, grows into a rounded box keeping r24 on wrap). Multi-line boxes (Caption) keep r12.

| Token | Value | Use |
| --- | --- | --- |
| radius-xs | 4px | Tiny marks |
| radius-sm | 8px | Chip inner |
| radius-md | 12px | Buttons, inputs, chips | *Amended 2027-01-01 (user), Search + Tags:* Superseded by the Jan 1 system: buttons full pills, icon buttons circles, chips pills, single-line inputs full pills; containers, cards and multi-line boxes stay r12.
| radius-lg | 16px | Nested panels |
| radius-xl | 24px | Cards, plates, sheets |
*Amended 2027-01-02 (user), Look card D:* **Look card (D)** (Yash, 2027-01-02, everywhere): Look cards in grids and rails use look card D: 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline; 2-digit catalogue index (position in the current grid, restarts per grid, tab or section) in Figtree 11pt #666666; full title in Playfair Display regular 16pt with balanced wrap, never truncated; @handle where creators mix; rows aligned at the top. Feature cadence: two full regular rows, then one feature block, only once a grid has one full cycle: phone (2 col) cycle 5, features at 05, 10, 15, full width; tablet (3 col) cycle 9, features at 07, 16, 25; desktop (4 col) cycle 13, features at 09, 22, 35. Shorter grids use plain D cards. No prices, no follower counts.

**Nested radius:** outer = inner + padding. Cards `xl`; controls `md`.

---

## 6. Elevation

- Rest: `shadow-border` (not 1px solid on cards)
- Lift / menus / selected pin ring companion: `shadow-border-hover`
- Sheets: card surface + top hairline + soft upward shadow; respect backdrop dim `rgba(17,17,17,0.32)`

---

## 7. Motion

| Token | Value | Use |
| --- | --- | --- |
| motion-quick | 150ms | Press, hover, More like this fill |
| motion-fast | 250ms | Sheet open, step change, feed slot enter |
| motion-slow | 400ms | Page / panel reveal |
| ease-out | cubic-bezier(0.23, 1, 0.32, 1) | Default |
| ease-smooth-out | cubic-bezier(0.22, 1, 0.36, 1) | Enter |

**`prefers-reduced-motion: reduce`:** snap opacity/position; no scale bounce on pins/sheets/More like this.

**Create pin discoverability (subtle):** static hint line (no pulse, amended 2026-10-12, pin spec v1) · suggest stagger enter · piece card rise · one-shot selected-pin halo. Pins never pulse; never fight look-is-hero. Honor `prefers-reduced-motion` (disable / instant).


---

## 8. Layout breakpoints

| Range | Skin |
| --- | --- |
| <768px | Phone product: full-bleed plates, bottom tabs, sheets |
| ≥768px | Website: masthead, portrait grid, no tab bar, no fake bezel |
| ≥1024px | Desktop look detail: sticky photo + shop column |

Plates never stretch edge-to-edge on desktop.

---

## 9. Chrome budget (Phase 1)

**Nav:** Looks · Houses · Create · You *(amended 2026-10-02; Looks · Create · You when Houses is switched off)*.  
**Rails:** For you (default) · Creators · Saved *(amended 2026-10-11, #90: “moods” removed)*.  
**Kill:** Rank, persistent How-to, release banners, Admin in consumer chrome.

---

## 10. Iconography & density

- Stroke icons (Lucide) 16–20px inside 44px hit targets.
- Scarce labels: icon-only OK when paired with aria-label (Save, Share) *(amended 2026-10-11, #90: “More like this may show text” removed)*.
- No badge piles on plates — one meta caption line max.
```

---

## You + auth (Phase 1 · Savedwardrobe)

**Status:** USER LOCKED 2026-09-26 · after Product PASS WITH GAPS (`YOU-ACCEPTANCE.md`) · soft gaps: guest draft republish in flight; entry pills=annotation · next = Houses (Scouted-first)  
**Creative lead:** **Savedwardrobe** — look-forward Saved as **2-col Phase 1** (equal cols · gutter 12/16px · **large** full-bleed tiles), not Instagram micro/stamp grid, not settings dump. **Open Q #1 → 2-col locked** (Product 2026-09-26).

### Structure
- Segments: **Saved** (default) · **Drafts** · **Profile**
- Tabs: Looks · Houses · Create · **You** (three when Houses is off) *(amended 2026-10-11, #90)*
- Guest Saved empty: Playfair title + “Save looks while you browse” · primary **Sign in** → account sheet (no fake grid)
- Signed-in Saved: **2-col** large look tiles · scarce Playfair overlay optional · hangtag · tap → look detail · Drafts stay list/rail
- Drafts: draft row/card → Edit (Create Save changes)
- Profile: initials avatar scarce · display name · **Sign out** ghost/danger-quiet · no settings junk / stats dump

### Auth
- **One shared bottom account sheet** (Create frame 7 DNA) — never full-page `/login` as You home
- Primary: scarce email field + **Continue with email** · Cancel → prior state
- Multi-entry annotate: via Save · Publish · Save draft · Follow · You
- After auth: dismiss · resume interrupted action (e.g. hangtag filled on look)
- Social (Google/Apple/X) out of Phase 1

### Kill (absent on You)
Mood pills · creator circles · peek · Rank · Houses · Scouted · prices · dual primaries · settings junk drawer · Echo chrome on You · full-page auth as You home *Amended 2027-01-01 (user), Search + Tags:* Moods are removed on web and native; mood pills/chips stay banned.

### Contrast vs current app (capture 2026-09-26)
Current: guest You = full-page `/login`; Publish gate = `/login?next=…`; signed-in = creators profile form + SCORE/LOOKS/PINS/COMPARED. Redesign replaces with Savedwardrobe + overlapping sheet.


---

## Houses (Phase 1 · Scouted-first)

**Status:** Boarded Superdesign 2026-09-26 · Product PASS-ready AC (`HOUSES-ACCEPTANCE.md`) · **await Product clear** then user lock  
**Creative lead:** **Scouted-first** — editorial discovery of labels; Scouted section first; cover-led House cards; Follow gated; browse guest-open.  
**Houses tab** *(amended 2026-10-02)*: tabs are **Looks · Houses · Create · You**. Houses entry = the Houses tab (the Looks header control is removed). Admin global switch off → tab hidden + "Houses aren't available right now". *(Amended 2026-10-02: Houses are standalone. No look-level House name. Houses show **Lines** → **Styles**. *v2:* looks may point to Styles through Style-linked pins and feed Style cards, but Houses never list or count looks. See `HOUSES-ACCEPTANCE.md` → Houses model.)*

### Structure
- **Scouted index** (`/houses`): Scouted houses first (mark + short Figtree line) · More houses below · 2-col cover cards (~12px gutter) · scarce Playfair name · quiet Scouted mark · **no mood chips · no Rank** *Amended 2027-01-01 (user), Search + Tags:* Moods are removed on web and native; mood pills/chips stay banned.
- **House profile**: House cover hero (never a look) · Playfair name · Scouted mark · primary **Follow** / **Following** · **Lines** 2-col → Line view (**Styles** 2-col) → Style detail (no prices; optional **Visit [House]** ghost) · Back
- **Follow gate**: guest Follow → shared bottom account sheet (“Sign in to follow”) · Continue with email · Cancel → same profile · annotate Follow joins Save / Publish / Save draft / You
- ~~**Entry from look**~~: retired 2026-10-02. No look-level House name, and the look kicker is CREATOR only. v2: Style-linked pins and feed Style cards open Style detail.
- ~~**Looks → Houses** header control~~: superseded 2026-10-02 by the Houses tab

### Auth
Reuse locked bottom account sheet (You/Create DNA `dfc9fe32` / create-7). Context line only changes.

### Kill (absent on Houses consumer)
Houses link in Looks header · Rank on index · mood pills · Apply in chrome · Admin · prices · dual primaries · settings dump · Echo peel on Houses · stamp micro-grid · full-page login as Houses home · Scouted buried *Amended 2027-01-01 (user), Search + Tags:* Moods are removed on web and native; mood pills/chips stay banned.

### Contrast vs current app (capture 2026-09-26)
Current index still ships mood filter rail + House rank; profile is Collections-led with stats disclosure and **no Follow**; Apply/Admin routes exist but are auth-gated and out of guest chrome. Redesign drops moods/Rank from Phase 1, adds Follow + **Lines → Styles** (ex-Collections; amended 2026-10-02, no looks grid) + single scarce entry, keeps Apply/Admin for later/separate boards.

### Soft / later
Empty Scouted · House with no Lines ("No Lines yet.") · Save a Style (deferred) · Following list on You · Admin board last
