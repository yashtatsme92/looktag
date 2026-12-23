# Looktag — Dedicated Editorial Echo Page (`/echo/$lookId`)

**Direction:** Direction 1 — Dedicated Editorial Echo Page (replaces inline `#echo:...` Home hash mode and below-the-fold Look detail Echo lane).  
**Status:** Design frames + implementation spec ready for engineering handoff.  
**Repo:** `yashtatsme92/looktag` (untouched during design).

---

## 1. Route, Entry Points & Back/Deep-Link Behaviour (#94)

- **Route:** `/echo/$lookId` (real TanStack Router route; no `#echo:...` hash state, no `?tone=` query param).
- **Entry points:**
  - **Home (`/`):** Tapping `Echo` on the lead look navigates to `/echo/$lookId`. (Grid tiles continue to carry no `Echo` control per `H5`.)
  - **Look detail (`/looks/$lookId`):** Tapping `Echo` in the hangtag action row (`LookPlate` / `WideLook`) navigates to `/echo/$lookId` instead of expanding an inline lane below the fold.
- **Navigation & Back (#94):**
  - `< Back` in the anchor bar calls browser history back when navigated from within Looktag (preserving prior scroll position on Home or Look detail).
  - On direct deep-link or reload with no in-app referrer, `< Back` falls back cleanly to `/` (Home `For you`) with zero error or flash.
  - Tapping any tile in the Echo grid opens `/looks/$tileId`; pressing Back returns to `/echo/$lookId` at the same scroll position.
  - Tapping `View look` in the anchor bar navigates directly to `/looks/$lookId`.
  - If `$lookId` does not exist or is unpublished, render the calm editorial 404/unavailable card with a primary `Back to Looks` CTA (`/`).

---

## 2. Page Anatomy

### 2.1 Navigation Chrome
- **Phone (`< 768px`):** Standard 64px bottom tab bar (`Looks` active · `Houses` · `Create` · `You`). No top nav bar.
- **Tablet & Desktop (`>= 768px`):** Standard slim 60px top nav (`Looktag` Playfair Display wordmark + `Looks` active · `Houses` · `Create` · `You`), `max-width: 1280px`.

### 2.2 Compact Single-Row Top Anchor Bar (No Big Hero)
Sits directly at the top of the viewport on phone (or immediately beneath the 60px top nav on tablet/desktop) so the **echoed looks grid starts immediately above the fold** at every breakpoint.

- **Surface:** `#FFFFFF` with `1px solid rgba(17,17,17,0.10)` bottom hairline on `#F4F4F4` page canvas.
- **Left-to-right single row:**
  1. **Back control:** Ghost button, `44px` height, `border-radius: 12px`. Icon-only `44×44` (`aria-label="Back"`) on phone `390`; chevron + `Back` label on tablet/desktop.
  2. **Small 3:4 source thumbnail:** `48×64px` on phone (`390`), `56×75px` on tablet/desktop (`834`/`1194`/`1440`), `border-radius: 12px`, `object-fit: cover`, `object-position: center 20%`.
  3. **Editorial copy block (`flex: 1; min-width: 0`):**
     - Kicker: `ECHOING` (phone) or `ECHOING · @handle` (tablet/desktop), Figtree `10.5px` uppercase, `letter-spacing: 0.08em`, `#595959`.
     - Title: Source look title in **Playfair Display** (`17px` phone / `21px` tablet & desktop), **wraps cleanly, never ellipses** (`text-overflow: ellipsis` forbidden).
     - **"Why these" line:** Quiet plain editorial copy explaining the similarity basis (Figtree `12px` phone / `13.5px` tablet & desktop, `#595959`), wrapping cleanly.
  4. **1-tap source return:** Ghost `View look` button (`44px` height, `border-radius: 12px`) linking to `/looks/$lookId`.
- **Zero filter/refine chips:** No `Darker` / `Lighter` / `More tailored` / `More relaxed` chips, no filter drawer, no sort dropdown, no result counts, no sliders, no colour swatches.

### 2.3 "Why These" Editorial Copy Rules
Generated server-side from the top matching signals of the returned set (plain editorial prose, **zero prices**, **zero match percentages/scores**, **zero AI jargon**):
- **House + fabric/piece match:** `"Echoing tailored camel wool, quiet knitwear, and pieces from Atelier Noir."` (compact phone variant: `"Tailored wool · Atelier Noir"`)
- **Piece/brand match:** `"Echoing pieces from Fernhollow and structured outerwear."`
- **Mood-only fallback:** `"Echoing quiet tailoring and muted winter layers."`

---

## 3. Server-Side Similarity Matching

Echo results are computed server-side (replacing client-side mood-only deck shuffling) using weighted signals and a **strict minimum similarity threshold**:
1. **Exact piece / brand / garment category overlap** (highest weight)
2. **House overlap** (shared Scouted House or Line)
3. **Mood / silhouette tag overlap**
4. **Soft creator tie-break** (slight preference when tied; never dominates or turns Echo into a creator feed)
5. **Minimum threshold:** Looks below the threshold are excluded rather than padded with unrelated `For you` looks. The source look itself is always excluded.

---

## 4. Responsive Editorial Grid & Tile Chrome

- **Container:** `max-width: 1280px`, centered.
- **Columns & gutters:**
  - Phone `390`: **2 columns**, `10px` gap, `12px` horizontal padding.
  - Tablet `834`: **3 columns**, `16px` gap, `24px` horizontal padding.
  - Desktop `1194`: **3 columns**, `20px` gap, `32px` horizontal padding.
  - Desktop `1440`: **4 columns**, `20px` gap, `0` extra padding inside `1280px` container.
- **Tile chrome (strictly scarce):**
  - 3:4 hero cover photo (`border-radius: 12px`, `object-fit: cover`).
  - **Save hangtag only** in top-right corner: `44×44px`, `border-radius: 12px`, translucent glass (`rgba(255,255,255,0.88)`, `backdrop-filter: blur(10px)`, `1px solid rgba(17,17,17,0.14)`), `aria-label="Save look"`.
  - **Forbidden on tiles:** Follow button, Echo button, prices, creator overlays, pin counts, or feed modules / House Style cards.

---

## 5. Honest Sparse & Empty States

Never silently redirect or pad with `For you`. Keep the compact source anchor bar intact at the top so the shopper never loses context.

- **Sparse state (1–3 matches above threshold):**
  - Render the real matching tiles in the grid first.
  - Directly below the grid, render a calm editorial footer card (`#FFFFFF`, `border-radius: 12px`, `1px solid rgba(17,17,17,0.10)`):
    - Kicker: `SPARSE MATCH`
    - Playfair heading: e.g. `"Two echoes so far"` (pluralized accurately: `"One echo so far"`, `"Two echoes so far"`, `"Three echoes so far"`)
    - Body: `"Only looks sharing [House] pieces or [mood/material] meet the match bar. More will appear here as creators post."`
    - Actions: **1 filled primary CTA** (`#111`, `44px`, `r12`): `Explore [House]` (if source has a House; otherwise `Back to Looks`) + ghost secondary (`44px`, `r12`): `Back to Looks`.
- **Empty state (0 matches above threshold):**
  - Render a calm editorial card (`#FFFFFF`, `r12`, `max-width: 540px` centered on desktop):
    - Kicker: `NO CLOSE MATCHES`
    - Playfair heading: `"Few looks like this yet"`
    - Body: `"We only echo looks that share pieces, a House, or a close mood with [Look title]—we won't pad this page with unrelated looks."`
    - Actions: **1 filled primary CTA** (`Explore [House]`) + ghost secondary (`Back to Looks`).

---

## 6. Design System & Accessibility Compliance

- **Palette:** `#111111` ink/primary · `#F4F4F4` canvas · `#FFFFFF` surfaces · `#595959` muted ink (passes WCAG AA on both `#FFFFFF` and `#F4F4F4`).
- **Typography:** Playfair Display (headings, wordmark) + Figtree (UI, body). Titles wrap and never use `text-overflow: ellipsis`.
- **Controls:** Every interactive control is `>= 44px` high with `border-radius: 12px`. **Zero circular buttons, zero circular dots, zero pill buttons** (`border-radius: 999px` unused; circles remain strictly reserved for garment pins on look detail).
- **Primary CTA budget:** Zero filled primaries on the default grid; exactly 1 filled primary CTA on sparse and empty states. Primary vs ghost differ by colour only.
- **Reduced motion:** Respect `prefers-reduced-motion: reduce` (instant route transition and tile reveal; zero parallax or spring animations).

---

## 7. Locked-Doc Amendments Required

1. **`.superdesign/FEED-ENGAGEMENT-ACCEPTANCE.md` (§3 Echo trail `ET1–ET10`, §8.2 Admin Echo trail, `AF2`):**
   - Retire inline Echo lane expansion on Home and Look detail, retire the 4 refine chips (`Darker`, `Lighter`, `More tailored`, `More relaxed`), retire the breadcrumb trail / `Back one step` control, and retire the `Echo trail` Admin toggle in favour of the dedicated `/echo/$lookId` route with server-side similarity matching.
2. **`.superdesign/RESPONSIVE-ACCEPTANCE.md` (`G35b`, `H6`, `L10`):**
   - Remove the `G35b` Echo refine-chip clause (chips are dropped).
   - Update `H6` / `L10` so tapping `Echo` on Home lead look or Look detail navigates to `/echo/$lookId` rather than entering `#echo:...` hash mode or expanding an inline lane.
3. **`.superdesign/HOME-ACCEPTANCE.md` & `.superdesign/LOOK-SHOP-ACCEPTANCE.md`:**
   - Note that `Echo` navigates to `/echo/$lookId` and fixes Back/deep-link restoration (#94).

---

## 8. Deliverables in `/workspace/echo-redesign/`

- **Individual viewport frames (7):**
  - `echo-390-default.png` (390×844)
  - `echo-390-sparse.png` (390×844)
  - `echo-390-empty.png` (390×844)
  - `echo-834-default.png` (834×1194)
  - `echo-1194-default.png` (1194×834)
  - `echo-1440-default.png` (1440×900)
  - `echo-1440-empty.png` (1440×900)
- **Presentation comparison sheets (3, each < 480 KB):**
  - `sheet-echo-phone-390.png`
  - `sheet-echo-tablet-desktop.png`
  - `sheet-echo-states-1440.png`
