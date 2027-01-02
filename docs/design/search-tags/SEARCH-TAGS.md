# Looktag Search + Tags: design frames

Source: `/workspace/issues-search/search-and-tagging-spec.md` §6 (18-frame table). Rendered from local HTML/CSS (`lib.mjs`, `render.mjs`, `sheet.mjs`). Re-render with `node render.mjs` then `node sheet.mjs`.
Web PNGs at 390 / 834 / 1194 / 1440; native as 390 phone frames. Every main frame is one viewport at true size (390×844 @2x phones; 834×1194, 1194×834, 1440×900 web). When a Tags frame is taller than one viewport, the main PNG is scrolled to the state that matters with the header (Back, title/Step, Save draft, progress) pinned at the top and the Next / Save changes bar pinned at the bottom, and the full-length capture is kept next to it as a `-full.png` reference (not on the contact sheets). Other screens (F1–F12) are unchanged: full-length captures where they are long.

Viewport + `-full` pairs (2027-01-01):
- native-390 and web-390: 13, 14, 15a, 15b, 16, 17a, 18. 13 scrolls just enough that the Tags row clears the Next bar.
- web-834 and web-1194: 14, 18. web-1440: 14, 15a, 15b, 17a, 18. Desktop 13 fits one viewport (834: 1194; 1440: 900) or is 11px over (1194: 845) and stays a full capture, so its cover card isn't cut.
- Scroll targets: 14 and 18 show the Look tags and the first piece; 15a/15b show the type-ahead and its whole dropdown; 16 shows the locked chip and its note; 17a shows the guest banner and Tags; 18 keeps Save changes pinned.
- `web-1194/13-details-tags-collapsed-full.png` is a leftover copy of the main 13 from an earlier run (kept, since nothing is deleted); ignore it.
- Proposals shown in the viewport frames, for Yash: (a) on long desktop forms, Cancel / Next / Save changes sit in a fixed 80pt bottom bar (white, 1px #E5E5E5 top line) lined up with the form column, like the phone Next bar; (b) on 17a the "You're not signed in" banner stays pinned under the header while the form scrolls. The `-full` renders show both in normal flow.

Yash's decisions applied (Jan 1): web search opens from a header search icon (no always-on field); photo search signed-in only, guest camera → existing account sheet; pre-search shows "Trending in <country>" + "Trending worldwide", country strip hides when data is thin (F4); no moods anywhere; creators can optionally edit AI tags in Create Details and Edit look.

## File → spec frame

| Frame | File | What it shows | Viewports |
|---|---|---|---|
| F1 | 01a-entry-home.png | Native entry: Home header, Saved + Search right | native-390 |
| F1 | 01b-entry-houses.png | Native entry: Houses masthead, Search right | native-390 |
| F2 | 02a-entry-looks.png | Web entry: header search icon on Looks | web-390, web-834, web-1194, web-1440 |
| F2 | 02b-entry-houses.png | Web entry: Houses masthead with search icon | web-390 |
| F3 | 03-pre-search.png | Pre-search: Recent, Trending in Germany + worldwide, Browse by style | web-390, web-834, web-1194, web-1440, native-390 |
| F4 | 04-pre-search-fallback.png | Thin-country fallback: worldwide only | web-390, web-1440 |
| F5 | 05-typing.png | Typing 'lin': vocabulary + look/House/creator suggestions | web-390, web-834, web-1194, web-1440, native-390 |
| F6 | 06-results-all.png | Results, All tab | web-390, web-834, web-1194, web-1440, native-390 |
| F7 | 07a-results-looks.png | Looks tab, 'Long' chip on | web-390, web-834, web-1194, web-1440 |
| F7 | 07b-results-pieces.png | Pieces tab, 'Long' chip on | web-390, web-834, web-1194, web-1440 |
| F7 | 07c-results-houses.png | Houses tab | web-390, web-834, web-1194, web-1440 |
| F7 | 07d-results-creators.png | Creators tab | web-390, web-834, web-1194, web-1440 |
| F8 | 08a-photo-focus.png | Photo picked, tap-to-focus on coat | web-390, web-834, web-1194, web-1440, native-390 |
| F8 | 08b-photo-loading.png | Photo search loading | web-390, web-834, web-1194, web-1440, native-390 |
| F8 | 08c-photo-results.png | Photo results, Pieces first | web-390, web-834, web-1194, web-1440, native-390 |
| F9 | 09-guest-camera.png | Guest taps camera: account sheet, query kept. With Admin sign-in toggles on (Apple/Google enabled) | web-390, web-834, web-1194, web-1440, native-390 |
| F9 | 09b-guest-camera-email.png | Guest taps camera: account sheet, query kept. Launch: email only (Admin toggles off) | web-390, web-834, web-1194, web-1440, native-390 |
| F10 | 10-typo.png | Typo 'cot' → results for coat | web-390, web-1440 |
| F11 | 11-no-results.png | No results: did-you-mean + browse | web-390, web-834, web-1194, web-1440, native-390 |
| F12 | 12a-loading.png | Loading skeleton | web-390, web-1440 |
| F12 | 12b-error.png | Error + Try again | web-390, web-1440 |
| F13 | 13-details-tags-collapsed.png | Create Details: Tags · 13 suggested | web-390, web-834, web-1194, web-1440, native-390 |
| F14 | 14-details-tags-expanded.png | Tags expanded: look + per-piece | web-390, web-834, web-1194, web-1440, native-390 |
| F15 | 15a-add-tag.png | Add tag type-ahead | web-390, web-1440, native-390 |
| F15 | 15b-add-tag-limit.png | Limit reached: Style 3 of 3 | web-390, web-1440, native-390 |
| F16 | 16-admin-locked-tag.png | Admin-locked tag, no × | web-390, native-390 |
| F17 | 17a-guest-tags.png | Guest edits tags, banner | web-390, web-1440, native-390 |
| F17 | 17b-guest-account-sheet.png | Guest → account sheet, edits kept. With Admin sign-in toggles on (Apple/Google enabled) | web-390, web-1440, native-390 |
| F17 | 17c-guest-account-sheet-email.png | Guest → account sheet, edits kept. Launch: email only (Admin toggles off) | web-390, web-1440, native-390 |
| F18 | 18-edit-look-tags.png | Edit look with Tags, Save changes | web-390, web-834, web-1194, web-1440, native-390 |

Contact sheets: `sheet-web-390.jpg`, `sheet-web-834.jpg`, `sheet-web-1194.jpg`, `sheet-web-1440.jpg`, `sheet-native-390.jpg` (each 0.4–0.7 MB, no split needed). Each email-only variant sits next to its original.

## Sign-in sheet variants (F9, F17)
Which sign-in options the account sheet shows is controlled from Admin (sign-in toggles). Two versions are drawn:
- **With Admin sign-in toggles on (Apple/Google enabled):** `09-guest-camera`, `17b-guest-account-sheet`. Continue with Apple (the filled primary), then Continue with Google (secondary), "or", Email, and Continue with email (secondary).
- **Launch: email only (Admin toggles off):** `09b-guest-camera-email`, `17c-guest-account-sheet-email`. Same title, context line, × close and terms line; only the Email field and a filled "Continue with email" primary (the one filled primary). No Apple/Google buttons, no "or" divider. The sheet or modal shrinks to fit: 24 under the context line, 12 between field and button, 16 to the terms line. The button is 44 tall, the × is 44×44 and the field is 48.
F1 native frames are copies of the approved `final-pill/01a-home-for-you.png` and `final-pill/03c-houses-pick.png` (unchanged header: left wordmark, Home right = Saved then Search).
Frames drawn only where the spec table asks: 04, 10, 12, 15, 17 at 390 + 1440; 16 at 390; native has no 02/04/07/10/12 (web-only or identical states).

## Design decisions
- Inputs (Yash, 2027-01-01, reference: option B in input-shape/email-field-compare-crop.png): every single-line input is a full pill. The search field and tag type-ahead are 44/r22, and the email fields in 09, 09b, 17b and 17c are 48/r24. Text starts 20pt from the edge (1px border + 19 padding), and the search icon starts at 20pt. Labels are indented 20pt to line up with the text. The × and camera are 44×44 inside the pill, and the type-ahead suggestion rows are inset 20pt. The Create Details Title is option B (Yash, 2027-01-01): a 48pt pill with 24pt corners that grows into a rounded box with the same 24pt corners when the title wraps (2 lines on 13, 14 and 18; the 1-line "Studio Morning" on 15a, 15b, 17a, 17b and 17c shows the plain pill). Caption stays a multi-line box with 12pt corners. Both keep the 20pt padding and label indent. The full rule is in buttons/BUTTONS.md under "Inputs".
- Phone search: pill field (placeholder "Search looks and pieces", camera inside, × to clear) + tertiary Cancel. Desktop: site header (search circle filled #F4F4F4 while on /search); pre-search/typing/no-results/photo sit in a centred 960 column (770 at 834); results pages align the field (max 760) with the content grid's left edge at full content width (1280 max at 1440).
- Tabs All / Looks / Pieces / Houses / Creators, underlined text, min 44 wide. Refinement chips are 44-tall pills; selected chip = #111 outline + check.
- All tab: Looks 2-up (390), 3 (834), 4 (≥1194); Pieces as round-44 thumb rows, 3-up at ≥1194, 2-up at 834; Houses and Creators two-up rows (look counts only, no follower counts).
- Trending strips: horizontal tiles (132 wide on phone so the 3rd peeks); desktop strips get a round 44 arrow button.
- Photo search (signed-in): photo chip "Your photo" in the field, tap-to-focus ring with label, one filled primary "Search this photo", tertiary "Choose another photo", privacy line; results show "Pieces like this" first, then "Looks with similar pieces".
- Guest camera: the existing account sheet (phone bottom sheet / 440 desktop modal); close × = Cancel and the query and results stay.
- Typo: "Showing results for coat. Search instead for cot." Error: "Search isn't available right now." + secondary Try again.
- Tags in Create Details: collapsed row "Tags · 13 suggested" with tertiary Review; expanded = Look (Style, Occasion, Season) and per-piece (Garment, Colour, Material, Pattern). AI suggestions = dashed #666 chips with ×; confirmed = #F4F4F4 fill; Add tag pill opens a vocabulary-only type-ahead; limit state greys the option and explains "Style is full: 3 of 3". Admin-locked chip has a lock, no ×, note "Set by Looktag. You can't remove it."
- Guest tag edits: "You're not signed in" banner; Next opens "Sign in to save your look", edits kept.
- Edit look reuses the same Tags block; one primary "Save changes" (+ tertiary Cancel on desktop).
- No keyboard drawn; no prices, no "cheapest", no moods, no follower counts (HTML grep clean).

## Conflicts with locked docs (need Yash's OK)
1. Spec F1 says "wordmark centred"; approved header (HEADER-LOGO.md / final-pill) is left-aligned italic wordmark, ink 24pt from left. Frames follow the approved header.
2. Spec F13 says "Step 5" / "Continue"; approved Create flow is Step 4 of 5 with Next. Frames keep Step 4 of 5 / Next.
3. Spec shows no always-visible web search field in older RESPONSIVE G7; now a header icon per Yash (part of §4.4 amendment).
4. ~~Create Details Title: option A (r12 box) or B (pill that grows into a rounded box)?~~ **Closed: Yash picked B, 2027-01-01.** Applied to 13, 14, 15a, 15b, 16, 17a, 17b, 17c and 18 on every viewport, in both the viewport and `-full` versions. Reference: input-shape/title-field-options.png.

## §4.4 amendments these frames assume (apply only with Yash's OK)
- HOME-ACCEPTANCE: remove mood lines.
- FEED-ENGAGEMENT: drop Mood runs MR1–MR9; AF2 7 → 6 rows; interleave update; Q13/Q26/Q27; R3 chips r12 → pill.
- RESPONSIVE: G7 header search icon, §1.7, H16, C1/C10 Tags block, C9 guest, C12, G35a/b, HS3/HS9/A16.
- CREATE, LOOK-SHOP, YOU, HOUSES, ADMIN acceptance: remove mood lines.
- RESPONSIVE-PATTERN.md and design-system.md: search field/chip and tag-chip entries.
- RESPONSIVE-PATTERN.md and design-system.md: add the Inputs rule. Single-line inputs are full pills (r = h/2: search 44/r22, form fields 48/r24), the text and leading icon start 20pt from the edge, labels are indented 20pt, and × and camera are 44×44 inside the pill. The Create Details Title is a 48/r24 pill that keeps r24 as it grows when the title wraps. Caption keeps r12. Both use the same padding and label indent. This is the same rule as the BUTTONS.md "Inputs" section.
- RESPONSIVE-PATTERN.md and design-system.md: add the Look card (D) (Yash picked D, 2027-01-02; needs Yash's OK for the spec docs). Look cards use a 3:4 top-anchored photo, r12, 1px #E5E5E5 hairline, a 2-digit catalogue index, and the full title in Playfair Display 16pt with balanced wrapping, plus the @handle where creators mix. Numbering is the position in the current grid and restarts per grid, tab or section. Feature cadence: two full regular rows, then one feature block. Phone (2 columns): features at 05, 10, 15, full width. Tablet (3 columns): features at 07, 16, 25, feature spanning 2 columns × 2 rows with 2 cards stacked beside it. Desktop (4 columns): features at 09, 22, 35, feature spanning 2 columns × 2 rows with a 2×2 block of 4 cards beside it. The feature photo bottom aligns with the lowest side photo. Applied here to 06, 07a, 08c, 09, 09b, 10 and 11; only 07a (Looks tab) uses the feature cadence. Full spec: `../buttons/BUTTONS.md` "Look card (D)" and `../LOOK-CARD-D.md`.
