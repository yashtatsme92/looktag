# Create + edit Look — Product AC (phone-first)

**Status:** **USER LOCKED 2026-09-26** · **Creative lead:** Pin on the plate  
**Date:** 2026-09-26 · via Principal product  
**After:** Home Echo + Look+Shop locked

## Design system (locked)
- Ink grey-only; Playfair Display + Figtree; custom icons (Save hangtag on drafts; Share/Echo only post-publish if shown)
- 44px; space 4/8/12/16/24/32/48; tokens only; one primary; look hero

## Story
Not a form wizard with thumbnail photo. Full-bleed plate → tap pins → piece cards (spotlight DNA) → quiet metadata → one Publish.  
Guest: capture/upload + pin locally. **Publish** / **Save draft** → account sheet; cancel returns to same step.

## Auth
| Allowed guest | Gated |
|---|---|
| Open Create, photo, pins, edit piece fields locally | Save draft, Publish |

## Happy path
1. Entry — Camera or Choose photo  
   *Amended 2026-12-25 (user), Instagram Import Phase 1:* Step 1 may also show a quiet secondary **Import from Instagram** entry (never a second primary). It allows multi-select of up to 6 photos plus an optional caption paste, which becomes on-device brand suggestion chips on the pin step. Nothing auto-publishes; zero prices.
   *Amended 2026-12-26 (user):* The 2026-12-25 Instagram Import Phase 1 entry above is withdrawn. Step 1 on `/create` shows **no** **Import from Instagram** entry (no button, no "or" divider, no helper copy) until Phase 2 connects directly to Instagram via Meta OAuth. Reason: **Choose photo** and **Import from Instagram** both opened the same device Photo Library, so the two CTAs did the same thing. Step 1 stays **Camera** or **Choose photo** as locked. **Choose photo** (the Step 1 photo primary, labelled **Upload photo** on pointer devices) supports multi-select of up to 6 photos: the first selected photo becomes Slide 1 / Cover, and the extra photos (up to 6 in total) fill the gallery under the 2026-12-22 Multi-Photo Looks rules. Selecting a single photo still works exactly as before. The Phase 1 **From Instagram** caption step and **From caption** chips are not reachable from `/create` while the entry is hidden. Admin/concierge claimable-profile features are not affected.
1b. Crop — one locked 3:4 crop, optional (Skip); see the 1b Crop amendment below  
2. Reading/preview — no free crop handles; ghost **Edit crop** reopens 1b Crop  
3. Pin on plate — tap add, drag nudge, delete  
4. Piece card — name + retailer/link; no $ · *v2 (2026-10-02):* optional **Link a Style** type-ahead (Live Houses' Styles, one per pin, removable, never required; hidden when Houses is switched off)    
   *Amended 2026-12-23 (user), Paste-a-link Auto-Fill:* link-first field order `Shop link → Piece → Brand → Link a Style` (no Category field; zero prices anywhere). Pasting a link shows a non-blocking `Reading link… you can keep typing` state (fields stay editable), then `✓ Auto-filled from link` + inline `Undo` with `· Suggested` labels (suggest and confirm; never overwrites user-typed text); if parsing fails, a calm manual fallback (`Couldn't read that link — fill in below`, link kept, focus to Piece). Piece card/sheet uses locked `r12` radius.
5. Look details — title (+ optional caption) *Amended 2027-01-01 (user), Search + Tags:* Look details (approved frames: "Details · Step 4 of 5", **Next**) gains an optional **Tags** block, collapsed by default ("Tags · N suggested" + tertiary **Review**). Expanded: look-level Style, Occasion, Season and per-piece Garment, Colour, Material, Pattern. AI tags show as "Suggested" pill chips with a remove ×; **Add tag** opens a vocabulary-only type-ahead (no free text). Limits: look max 3 style, 2 occasion, 1 season; piece 1 garment, 2 colours, 2 materials, 1 pattern. Admin-locked tags show a lock and no ×. Never required; no new required fields. Title uses Title B (48pt pill r24, grows into a rounded box keeping r24 on wrap); Caption keeps r12; single-line inputs are full pills with 20pt left padding and labels aligned to the text.
6. Publish ready — primary Publish; ghost Save draft  
7. Account sheet on Publish *Amended 2027-01-01 (user), Search + Tags:* Guests may edit tags locally; saving opens the account sheet and keeps the edits. Launch sign-in is email only (Admin toggles off).
Edit existing: same model; primary **Save changes**. ≥1 pin to publish; link optional (soft warn). *Amended 2027-01-01 (user), Search + Tags:* Edit look shows the same optional Tags block. Long desktop forms use a fixed bottom action bar aligned to the form column; the guest "not signed in" banner stays pinned under the header.

## Kill
Mood pills, circles, peek, Rank, Houses *(Houses chrome only: the optional **Link a Style** field on the piece card is the one exception, and the **Houses** item in the app nav is navigation, not Create chrome; amended 2026-10-11, housekeeping)*, dual primaries, prices, wizard that stamps the photo, Echo on Create, desktop essay copy on phone. *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; owner-only tag chips in the Tags block are allowed and are not mood pills.

## Frames (7 + optional edit)
1 Create entry · 2 Reading/preview · 3 Pin on plate · 4 Piece card · 5 Look details · 6 Publish ready · 7 Account sheet · (8 Edit / Save changes)
*Amended 2027-01-01 (user), Search + Tags:* Frames add: Details with Tags collapsed, Details with Tags expanded, Add tag type-ahead, limit reached, admin-locked tag, guest tags + account sheet, Edit look with Tags.

## Out of board
You deep redesign, Houses, Rank, desktop Create, Home/Look re-litigation.

## Find pieces in photo (Product 2026-09-26 — Phase 1)
- **In** Phase 1 Create on frame 3 only
- Ghost/secondary copy: **Find pieces in photo** (not equal weight to tap-to-pin / Done)
- In-place loading on hero plate → suggested pins; keep / nudge / delete
- Same piece-card DNA; no prices; guest OK; skippable
- Soft empty: “No pieces found — tap to pin”
- Board optional frame **3b** (finding → suggestions)
- Out: Find as only path; multi-step detect wizard

## Product clear (2026-09-26) — PASS WITH GAPS
Gaps before lock:
1. All-states must include frame 8 Edit / Save changes (`b2bd14aa`)
2. Account sheet: same sheet gates Publish **and** Save draft (annotate)
3. Frame 3b Find pieces in photo on board; re-clear when up
Soft: Add pin clearly primary over Done on frame 3

## Product clear (2026-09-26) — **PASS · lock**
Gaps closed. Product PASS·lock recorded.

## **USER LOCKED 2026-09-26**
Phone Create / edit board locked (same day as Product PASS·lock). Board `30139629-ec45-4143-8fea-4464062f6bcb`; frames entry→edit + Find 3b; subtle motion locked. Next: **You / auth**.


## Motion (Create pin)
Subtle discoverability only — look stays hero; no bounce/spin/confetti/infinite pin throb.

| Frame | Motion | Token |
|---|---|---|
| 3 pin | Hint line static *(hint pulse removed 2026-10-12, pin spec v1: no pulse)*; Add pin soft scale-in once (0.98→1.0); quiet pins static | fast 250 · ease-out |
| 3b find | Suggested pins stagger fade+scale (50ms apart, 250ms each); chip fades after; Finding indicator soft opacity breathe while finding | fast 250 · ease-out |
| 4 piece | Card rise 10px + fade once (250ms); selected pin one-shot halo expand then hold; quiet pins static | fast 250 / slow 400 |

**`prefers-reduced-motion: reduce`:** all animations/transitions disabled (instant settle). Method: `get-design` → edit CSS → `import-design-draft --into` (0 credits).


## Amendment 2026-10-12: 1b Crop (Principal product) · **USER LOCKED 2026-10-12**
New step **1b Crop** between 1 Entry and 2 Preview: one locked 3:4 crop, Use photo (primary) / Change photo (ghost), zoom 1× up to min(3×, native), Reset, and the small-photo note. **Edit crop** (ghost) is added to 2 Preview and 8 Edit, with the "N pieces are outside the crop" warning (Keep crop / Adjust). Frame 2 drops its free crop handles. Pins follow spec v1 (user-chosen). Crop is optional (Use photo at 1× = centred 3:4, or **Skip**). Back keeps the photo and the pan/zoom. Guests sign in only at upload or publish, never on Crop. Full criteria: `PIN-CROP-ACCEPTANCE.md` (C0–C15, P1–P16).


## Amendment 2026-10-15: phone regression *(user 2026-10-15)*
- **Exactly one Done per step** *(user 2026-10-15)*. 3 Pin: the header Done is removed; the bottom pair is ghost **Done** + primary **Add pin** (fb450bfc v9). 3b Find: header Done removed; bottom primary **Done** (ffaf5889 v10). 4 Piece card: card **Done** only.
- **Never stretch; 3:4 box** *(user 2026-10-15)*. 2 Preview, 3, 3b, 4, 5 Details, 6 Publish, 7 account, 8 Edit draw the stored 3:4 crop with object-fit cover in a 3:4 box (Details: 210×280 thumbnail). Tall 9:16 / 2:3 photos are fitted in **1b Crop** by pan, never squashed (R02 `2f58942b`).
- **Pin area ends above the dock** *(user 2026-10-15)*. On 3 / 3b / 4 the 3:4 plate sits under the header and the hint, Find pieces, Done and Add pin sit below it, so no pin is under a control (R03 `ade8bf22`).
- **Keyboard on 5 Details** *(user 2026-10-15)*. Tab bar hidden; focused Title or Caption scrolled above the keyboard; **Continue** docked directly above the keyboard via visualViewport; nothing overlaps the input (R01 `56894e72`, R01b `558bba9b`). Same rule for Publish and Save changes.

## Amendment 2026-12-22 (user): Multi-Photo Looks v1
- **Photos strip:** shared 6-photo manage strip on Create, Edit and Admin Claims: `Cover` + up to 5 detail photos; add, reorder, remove, `Set as cover`. Phone: in 5 Look details; desktop: right pane. Pins stay on the Cover only.
- **Cover swap:** swapping the cover on a look with pins opens a confirm sheet: **Move pins** (primary), **Clear pins**, **Cancel**.
- Extra slides auto-center in a 3:4 box; per-slide crop edit is later (v1.1). See RESPONSIVE-ACCEPTANCE C6a.
