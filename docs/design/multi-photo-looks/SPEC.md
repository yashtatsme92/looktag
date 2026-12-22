# Multi-Photo Looks (v1) — Design & Interaction Spec

**Status:** Design frames ready for Yash's approval (aligned with Product codebase & locked-doc pass, `origin/main` @ `3ac16fe`)  
**Scope:** Up to **6 photos per look** across `LookPlate` (390, 834), `WideLook` (1194, 1440), claim preview (`/preview/$token`), and the shared upload/manage strip (`/create`, `/looks/$lookId/edit`, `/admin/claims`).  
**Unchanged in v1:** Feed and profile grids continue rendering the single hero photo only (zero in-feed carousels or dot clutter on cards).

---

## 1. Visual & Design System Compliance (Locked)

- **Palette:** `#111111` (ink), `#F4F4F4` (subtle surface), `#FFFFFF` (canvas), `rgb(17 17 17 / 16%)` (hairline borders), `#6B6B6B` (muted ink).
- **Typography:** Playfair Display (display titles, Looktag wordmark) + Figtree (UI & body). Titles wrap and never truncate with an ellipsis. **Zero prices anywhere.**
- **Controls:** Every interactive control is **44px tall** (or **44×44px** square) with **border-radius 12px** (buttons, counter pill, prev/next arrows, thumbnails, `+ Add` tile, cover-swap confirm sheet controls).
- **Circles ONLY for garment pins:** Garment pins on Slide 1 follow pin spec v1 (28px white circle, 44px hit area, `#111` Figtree 700 12px numeral). Prev/next arrows are 44×44px `radius 12` translucent glass squares; phone slide indicators use a quiet segmented dash rail + `1 / 5` `radius 12` counter pill (no circles).
- **Primary vs Ghost:** Primary (`#111111` fill, `#FFFFFF` text) vs Ghost (transparent / translucent glass, `#111111` text, `1px solid rgb(17 17 17 / 16%)`) differ by colour only. **Strictly one filled primary per view.**
- **3:4 Aspect Ratio (G20a / G20c):** Every slide renders in the same 3:4 crop frame (`object-fit: cover`), ending above the phone metadata band and 4-tab bar.

---

## 2. Interaction, Gesture & Accessibility Spec

### 2.1 Gallery Navigation (`LookPlate`, `WideLook`, and `/preview/$token`)
- **Pins on Slide 1 (Hero) only:** Slide 1 displays numbered garment pins. Slides 2–6 render unobstructed detail, back, or texture photos with zero pins.
- **Persistent Shop surface:** The Shop band/dock (390/834) and Shop panel (1194/1440) remain available for the whole look across all slides. On desktop Slides 2–6, a subtle `#F4F4F4` `r12` note reminds shoppers that pins live on Slide 1 (Hero) while keeping all pieces shoppable.
- **Single-photo looks:** When a look has only 1 photo, all gallery chrome (counter pill, dash rail, prev/next arrows, thumbnail strip) is omitted — zero visual regression for existing single-photo looks.
- **Shared gallery wrapper for claim preview:** `/preview/$token` renders `LookCanvas` directly and adopts the same gallery wrapper so creators previewing a claimed look see all uploaded slides cleanly.

### 2.2 Gesture Priority Rule on `LookPlate`
- **When a pin spotlight is open:** Horizontal swipe on the piece card and Left/Right arrow keys step between **pins** (preserving existing spotlight navigation).
- **When no pin spotlight is open:** Horizontal swipe on the photo (touch/pointer threshold ≥ 48px) and Left/Right arrow keys change **gallery slides** (clamped at Slide 1 and Slide N, no wrap-around bounce).
- Tapping a pin on Slide 1 opens spotlight as before; tapping the photo background closes spotlight.

### 2.3 Keyboard & Screen Reader Accessibility
- Gallery container uses `role="region"`, `aria-roledescription="carousel"`, `aria-label="Look photos"`, with a polite `aria-live="polite"` announcement (`"Photo 2 of 5"`).
- Prev/Next buttons (`44×44px`, `r12`) carry `aria-label="Previous photo"` / `aria-label="Next photo"` and `disabled` + muted opacity at Slide 1 / Slide N.
- Thumbnail strip buttons carry `aria-label="View photo N of M"` (Slide 1: `"View hero photo 1 of M, 3 pins"`) and `aria-current="true"` on the active slide.
- Keyboard Left/Right steps slides when gallery has focus and no pin spotlight is active; `Esc` clears pin spotlight/focus (L8).

### 2.4 Reduced Motion (`prefers-reduced-motion: reduce`)
- Under `prefers-reduced-motion: reduce`, slide changes perform an **instant swap** with zero smooth-scroll animation, zero rubber-band bounce, and zero opacity/transform transitions.

### 2.5 Upload & Manage Strip (`/create`, `/looks/$lookId/edit`, `/admin/claims`)
- **Shared component:** One photo-strip component is reused across `/create`, `/looks/$lookId/edit`, and `/admin/claims`.
- **Cap:** Up to **6 photos per look** (Slide 1 = Hero; Slides 2–6 = detail shots). Displays an explicit `N / 6` counter and a dashed `r12` `+ Add` tile (hidden once 6/6 is reached).
- **Accessible reordering:** Phone (390) provides thumb-friendly **44×44px** `r12` **Move left** (`‹`) and **Move right** (`›`) buttons plus **Set as hero** and **Remove** in a single uncluttered row (never relying on fragile drag-only gestures on mobile). Desktop (1440) supports both drag-and-drop grips and the same 44px arrow/action bar.
- **Cover-swap with existing pins:** When a look already has ≥ 1 pin on Slide 1 and the creator clicks **Set as hero** / **Make hero** on another photo (or moves another photo into Slot 1), open a `radius 12` confirm sheet/modal with 44px controls and **one filled primary**:
  1. **Move pins** (Primary, `#111` fill) — promotes the chosen photo to Slide 1, carries existing pins over, and opens the Pin step so the creator can nudge/recheck pin positions.
  2. **Clear pins** (Ghost) — promotes the chosen photo to Slide 1 and clears old pins.
  3. **Cancel** (Ghost) — closes the sheet and keeps the current Slide 1 Hero unchanged.

---

## 3. Locked-Doc Conflict Check (Targeted Amendments for Yash)

The following locked acceptance rules assume a single-photo look and require targeted v1 amendments before implementation:

1. **`LOOK-SHOP-ACCEPTANCE.md` (L39 — Frames / States list & L10 — Pins on plate):**
   - **Conflict:** L39 enumerates 5 Look-detail states (`1 Idle · 2 Pin spotlight · 3 Shop dock · 4 Echo lane · 5 Share light`) and L10 assumes pins sit on the sole look photo.
   - **Proposed amendment:** Add a **6th state: "Gallery slide (no pins)"** for Slides 2–6, and clarify that pins sit on **Slide 1 (Hero / cover photo)** only, while the Shop dock/band/panel remains persistent across all slides.
2. **`RESPONSIVE-ACCEPTANCE.md` (C3–C6 & Create frame table, L295–296) and `CREATE-ACCEPTANCE.md` (Happy path & 7+1 frame table):**
   - **Conflict:** C3–C6 and the Create frame table (L295–296) assume a 1-photo Create/Edit flow (`Choose photo → 1b Crop → Reading/preview → Pin on plate`).
   - **Proposed amendment:** Extend Step 2 (Reading/preview) and Edit to include the **Photos strip** (up to 6 photos: add, reorder, remove, set hero) and add **cover-swap with pins** (`Move pins` / `Clear pins` / `Cancel`) to the Create/Edit frame table, while keeping single-photo creation zero-friction (clicking `Continue to pins` immediately after 1 photo works unchanged).
3. **`RESPONSIVE-ACCEPTANCE.md` (L8 — Keyboard arrow keys on Look detail):**
   - **Clarification:** Confirm the gesture/keyboard priority rule: when a pin is focused or spotlighted, Left/Right arrows step between pins; when no pin is focused/spotlighted, Left/Right arrows step between gallery slides.

*(No conflicts with G5 top bar, G19 spacing/radius, G20a 3:4 crop, L5 plain `Shop` CTA, L6 zero prices, or Phone look-detail band v2.)*

---

## 4. File Manifest (`/workspace/multi-photo-looks/`)

### Comparison Sheets (Presentation-ready, all < 500 KB)
- `sheet-lookplate-390-834.png` — Phone (390) & Tablet (834) Slide 1 vs Slide 2 comparison + design annotations
- `sheet-widelook-1194-1440.png` — Desktop (1194 & 1440) Slide 1 vs Slide 2 comparison + design annotations
- `sheet-create-manage-390-1440.png` — Phone (390) & Desktop (1440) upload/manage strip comparison + interaction notes

### Individual Viewport Frames (Exact dimensions)
- `lookplate-390-slide1.png` (390×844) — Phone LookPlate Slide 1 (Hero with 3 pins)
- `lookplate-390-slide2.png` (390×844) — Phone LookPlate Slide 2 (Knitwear detail, 0 pins)
- `lookplate-834-slide1.png` (834×1194) — Tablet LookPlate Slide 1 (Hero with 3 pins)
- `lookplate-834-slide2.png` (834×1194) — Tablet LookPlate Slide 2 (Knitwear detail, 0 pins)
- `widelook-1194-slide1.png` (1194×834) — Desktop 1194 WideLook Slide 1 (Hero + thumbs + Shop panel)
- `widelook-1194-slide2.png` (1194×834) — Desktop 1194 WideLook Slide 2 (Detail + thumbs + Shop panel)
- `widelook-1440-slide1.png` (1440×900) — Desktop 1440 WideLook Slide 1 (Hero + thumbs + Shop panel)
- `widelook-1440-slide2.png` (1440×900) — Desktop 1440 WideLook Slide 2 (Detail + thumbs + Shop panel)
- `create-strip-390.png` (390×844) — Phone `/create` & Edit photo upload/manage strip
- `create-strip-1440.png` (1440×900) — Desktop `/create`, Edit & `/admin/claims` shared photo strip

### Supporting Assets
- `SPEC.md` — This specification
- `render.mjs` — Playwright/Chromium renderer
- `crops/` — 5 high-resolution 3:4 crops + 3 piece thumbs derived from Looktag's real `studio-knit.webp`
