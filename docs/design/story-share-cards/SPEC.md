# Story-ready 9:16 Share Cards: design spec

Based on `/workspace/issues-story-cards/story-share-cards.md` (origin/main @ `57151b3`) and uses the same visual style as the `#319` OG cards (`/workspace/link-in-bio-og`). Only design frames here. The repo is untouched. To regenerate everything, run `node render.mjs` and then `python3 shrink.py <colors> sheet-*.png`.

## Files
| File | Size | What |
|---|---|---|
| sheet-story-triggers-390-1440.png | 443 KB | Every trigger and preview frame (390 + 1440) |
| sheet-story-look-9x16.png | 119 KB | Look Story card, clean and with safe-zone guides |
| sheet-story-creator-9x16.png | 141 KB | All 4 creator Story cards with safe-zone guides |
| story-look-1080x1920.png | 722 KB | `GET /story/look/$id.png` |
| story-creator-{3up,2up,1up,0looks}-1080x1920.png | 1.39 MB / 959 KB / 921 KB / 40 KB | `GET /story/creator/$handle.png` |
| trigger-look-390-sheet.png, preview-look-390-sheet.png | @2x 780×1688 | Phone ShareSheet and Story card preview sheet |
| trigger-look-1440-popover.png, preview-look-1440-modal.png | @2x 2880×1800 | Desktop `.wide-share` popover and preview modal |
| trigger-creator-390.png, trigger-creator-1440.png | @2x | `/<handle>` header with Share and Story card |
| render.mjs, qa.json, shrink.py | | Playwright renderer, automated QA output, PNG quantiser |

The 3 sheets total about 703 KB. Every Story PNG is under the 1.5 MB target.

## Locked system
- Colours: `#FFFFFF` canvas, `#F4F4F4` wells and monogram tile, `#111111` ink, secondary text `rgba(17,17,17,.6)`.
- Type: Playfair Display 500 for titles, names and the wordmark. Figtree 500/600 for everything else. The renderer must bundle the TTFs (spec §2 tofu bug).
- Corners: `r12` on photos, avatar tile, monogram tile, sheet top corners, popover, modal and every button. Circles appear only on the garment pins (1–4) in the look-detail background. No pins are drawn on the Story PNG.
- No prices, currency, follower counts or stats anywhere. The only count is the neutral "Looks · 8 looks" on the profile.

## Story cards: 1080×1920. Safe zone y = 220…1640 (top 220 and bottom 280 left empty)
I measured every box in the DOM render (qa.json). Nothing is drawn outside y 220–1640, photos included.

**Look card (`/story/look/$id.png`)**: centred column, x 96–984.
| Element | y |
|---|---|
| `LOOKTAG` kicker, Figtree 600 24px, tracking .34em | 248–277 |
| Cover photo 3:4, 552×736, r12, slide 1 only, no pins | 313–1049 |
| Title, Playfair 500 64/70, max 2 lines, balanced, max-width 860 | 1089–1230 |
| `@handle`, Figtree 500 34px | 1246–1287 |
| Up to 4 piece lines, Figtree 29px: **Brand** · name, de-duplicated, in pin order, never price | 1317–1492 |
| Footer: 1px hairline, then `Looktag` wordmark (Playfair 36) on the left and `thelooktag.com/<handle>` (Figtree 30) on the right | 1536–1612 |
With 0 pieces, the list is left out. With no creator handle (House look), the `@handle` line is left out and the footer reads `thelooktag.com/looks/<id>`.

**Creator cards (`/story/creator/$handle.png`)**: `LOOKTAG` kicker at 248–277. Footer `Shop my looks · thelooktag.com/<handle>` at 1567–1604 (Figtree 30, "Shop my looks" in ink 600), with a hairline above it at about 1540, x 96–984.
| Variant | Composition | Avatar tile 96 r12 | Name (Playfair 92) | @handle |
|---|---|---|---|---|
| 3+ looks | Editorial collage: one 612×816 cover (317–1133) plus two 300×400 covers stacked (317–717, 733–1133), all 3:4, 20/16 gaps | 1181–1277 | 1301–1397 | 1411–1452 |
| 2 looks | Two 440×587 covers, the second offset 64px down (317–904, 381–968) | 1020–1116 | 1140–1235 | 1249–1290 |
| 1 look | One 600×800 cover (362–1162) framed in a `#F4F4F4` r12 well (317–1207) | 1255–1351 | 1375–1471 | 1485–1526 |
| 0 looks | Hairline r12 inner frame (244–1616, x 72–1008). Kicker at 304. 280×280 `#F4F4F4` r12 monogram tile with the first letter of the name in Playfair 150. Name 1041–1137, handle 1155–1196 | n/a | yes | yes |
The 0-look footer is only `thelooktag.com/<handle>` (1519–1556), because "Shop my looks" has nothing behind it.

## Trigger and preview flows (one filled primary per view, every control 44px r12, global `.btn` tokens)
- **Look, < 1024 (ShareSheet)**: title "Share look" with the look title as a subtitle. Rows in this order: **Copy link** (filled), **Share via…** (ghost, only when `canNativeShare()`), **Story card** (ghost, new), **Cancel** (plain). The sheet has r12 top corners only and a scrim at rgba(17,17,17,.42).
- **Look, Story card preview sheet**: a header row with **Back** and **Close** as 44×44 r12 icon buttons. The 9:16 preview sits in a `#F4F4F4` well. Hint: "Post it to your Story, then add a link sticker with thelooktag.com/<handle>". **Share image** is filled and shown only when `navigator.canShare({ files })` is true. It calls `navigator.share({ files: [new File([blob], "looktag-<handle>-story.png", { type: "image/png" })] })` with the blob prefetched when the preview opens, so the tap still counts as a user gesture. **Save image** and **Copy link** sit below as a ghost pair of equal width. `AbortError` keeps the preview open.
- **Look, ≥ 1024 (`.wide-share` popover)**: "Share this look" with **Copy link** (filled), **Story card** (ghost) and **Close** (plain). It's anchored 8px below Share, which takes a `#F4F4F4` pressed state.
- **Desktop preview modal**: 440px wide, r12, backdrop rgba(17,17,17,.36), 9:16 preview at 520px tall. **Save image** (filled, download fallback via object URL + `<a download>`) and **Copy link** (ghost) side by side.
- **Creator `/<handle>`, 390 and 1440 (owner)**: **Edit profile** (ghost), **Share** (filled, unchanged one-tap `shareOrCopy`) and **Story card** (ghost, new) are all 44px r12. On 390 they're 3 equal columns with no icon on Edit profile. Section label "Looks · 8 looks". No follower counts. For visitors, Share and Story card are both ghost.
- Not drawn in this pass: the error state "Couldn't prepare the Story card" with Copy link still active, the iOS hint "Press and hold the image to save", and "Link copied". They reuse the same sheet layout.

## Gaps against the spec, for Product and Yash to decide
1. The filled CTA label uses the spec wording **"Share image"** (§3.2). The brief called it "Share to Story". The spec label is more accurate because the system sheet also offers Save, Messages and others.
2. Piece lines show **Brand · piece name** as the brief's examples do. Spec §3.1 says brand only, falling back to name. Either way, never price.
3. The desktop preview is a **modal**, as the brief asks. The spec suggests the preview could live inside the popover. The modal gives the 9:16 image enough height.
4. The monogram uses the **first letter** (spec §3.1). The `#319` OG fallback used two initials.
5. Photo radius is r12, the locked system. The spec mentions about 8 to match the live OG wells.

## Self-QA (qa.json)
- 5/5 Story PNGs are exactly 1080×1920. All measured content sits between y 244 and 1616. There are 0 overlapping element boxes.
- Every control in the 6 UI frames is exactly 44.00px tall. Each view has exactly 1 filled primary.
- 0 broken images and 0 clipped text. No price, currency or follower text was found in the rendered text.
- Fonts resolve to PlayfairDisplay-VariableFont_wght.ttf and Figtree-VariableFont_wght.ttf (fc-match).
