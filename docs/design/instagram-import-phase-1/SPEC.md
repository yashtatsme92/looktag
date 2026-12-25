# Instagram Import Phase 1 — design frames & spec

Source spec: `/workspace/issues-ig-import/instagram-import-phase-1.md` (origin/main `57151b3`). Repo untouched. Photos are real Looktag images from `public/looks` (`amara-*` for the import, `nora-*` for Maya's claim preview). Frames are rendered with `render.mjs` (Playwright, Playfair Display + Figtree); `qa.json` holds the automated checks.

## Files
| Flow | 390×844 | 1440×900 | Sheet |
|---|---|---|---|
| /create Step 1 entry | `ig-step1-entry-390.png` | `ig-step1-entry-1440.png` | `sheet-ig-step1-390-1440.png` |
| Photos & caption | `ig-step1-import-390.png` | `ig-step1-import-1440.png` | (same sheet) |
| Pin step handoff | `ig-pin-handoff-390.png` | `ig-pin-handoff-1440.png` | `sheet-ig-pin-handoff-390-1440.png` |
| Claim preview | `ig-claim-preview-390.png` | `ig-claim-preview-1440.png` | `sheet-ig-claim-preview-390-1440.png` |

`LookEditor` forces `phone = true`, so Create renders the phone step flow at every width. The 1440 Create frames show that same flow centred inside the desktop chrome (Looks · Houses · Create · You).

## 1. /create Step 1: entry
- The existing `PhotoEntry` is unchanged: phone shows **Start with a look**, primary **Choose photo** and secondary **Camera**. Pointer devices show **Choose a look photo** (code copy in `create-upload.ts`), **Choose photo** and **Take photo**.
- Below an `or` hairline sits a quiet text action, **Import from Instagram**: 44px tall, transparent and underlined, with a stacked-photos icon, never filled. Its helper line reads **"Pick up to 6 photos you saved, then paste the caption."**
- It opens a new hidden `multiple` input. `libraryRef` is unchanged. Guests can use it. Tapping it fires `ig_import_started`.

## 2. Photos & caption (header "From Instagram")
- The photo grid shows 6 slots in 3:4 tiles: 3 columns at 390 and 6 at 1440. The count reads **"4 / 6 photos"**. Tile 1 carries a **Cover** badge. Every tile has a remove × and a drag handle, both 28px visible inside a 44px hit area and shaped as r8 squares. Empty slots show **Add photo** (dashed r12). The helper reads **"Drag to reorder. The first photo is the cover."** If more than 6 photos are picked, the existing toast reads **"A look can have 6 photos."**
- The caption field is labelled **Paste Instagram caption · optional**, with placeholder **"Paste the caption from your post"** and a 4000-character counter. It parses on the device on blur or Continue, with a 300ms debounce. Nothing goes over the network.
- The result row reads **"5 pieces found — you’ll place them next."** Desktop also shows the chip **Use “Autumn layers” as title**, which appears only while the title is empty. A chip that would be cut off was dropped at 390.
- Actions: ghost **Skip** and primary **Continue to pin**. The source spec labels this **"Continue"**. **Continue to pin** is clearer and is the only change. Under the actions: **"Nothing is published until you tap Publish look."**
- The source spec orders the steps photo pick → Crop (cover) → Caption → Pin. This frame combines photo review and caption for the brief. Engineering can place the caption block after Crop without any visual change.

## 3. Pin step handoff (brand chips from the caption)
- A muted **FROM CAPTION** kicker sits above the locked dock (ghost **Done** + primary **Add pin**), with **"2 pinned · 3 to place"** on the right. Chips sit in one horizontal row that scrolls when needed. All three fit at 390.
- Each chip is an r12 rectangle, 44px tall, showing the brand in bold and the piece in muted text (`COS Jacket`), plus a dismiss × (30×44 target). Chips are never circles or pills.
- Chip states:
  - **Idle:** 1px white outline at 30% opacity.
  - **Selected (armed):** 2px solid white outline and `aria-pressed`. The hint reads **"Tap the photo to place COS"**. Only one chip can be armed at a time.
  - **Placed:** the next tap on the photo drops a numbered circular pin, prefilled with the piece, brand and URL in empty fields only. The chip then leaves the row and the count updates. Enter places the pin at the centre of the plate.
  - **Dismissed:** × removes the chip for this draft. Unused chips are never saved as pins.
- In the frame, pin 1 is **Bag · Mango** and pin 2 is **Boots · Toteme**, both already placed. **COS** is armed and **Arket** and **Zara** are idle. Circles appear only on garment pins.
- Nothing is auto-dropped or auto-published. The creator still taps **Publish look**. Suggestions are mirrored to `looktag-create-ig-v1` in sessionStorage.
- Parser note: the alias list needs `cosstores → COS` so that the handle maps to the RETAILERS name.

## 4. Concierge claim preview `/preview/profile/<batchToken>`
- Sent with `noindex, nofollow, noarchive`, `no-store` and `no-referrer`. The desktop chrome note reads **"Only people with this link can see it"**.
- Eyebrow **PRIVATE PREVIEW** (lock icon), heading **"Your Looktag is ready"**, line **"Nothing is live yet. Claim your looks to review them privately; each stays unpublished until you publish it."**
- Identity: r12 square monogram **MV**, **Maya Verma**, **@maya.verma**, and the bio. There are no follower counts. The only count is the neutral **Looks · 4 looks**.
- Look grid at 3:4: 2 columns at 390 and 4 at 1440. Each tile shows a title and **"Ready to review"**. There are no prices.
- There is one filled CTA, **Claim your Looktag**. It is sticky at the bottom on phone and sits in the #F4F4F4 card on desktop. Its note reads **"One email code claims all 4 looks. Nothing is public until you claim and publish."** One verification covers the whole batch, then the creator lands in You → Drafts → Not published.

## Rules held in every frame
- Colours `#111 / #F4F4F4 / #FFF`. Every control is 44px tall. Radius r12 (small badges and tile controls r6/r8). Buttons inherit the global `.btn` tokens, so they will follow the button revamp when it lands.
- At most one filled primary per view. Circles are used only for garment pins: the entry mark, the avatar and the chips are r12 squares. (Production's `.create-entry-mark` is currently a circle and `.create-entry-plate` uses a 24px radius; the frames use r12.)
- No prices, follower counts or engagement numbers. Nothing is auto-published, and nothing goes public until it is claimed and published. Nothing depends on Meta.

## Self-QA (`qa.json`, all 8 frames)
No clipped text, no overlapping text, no text off-screen, no broken images, every `[data-ctl]` and chip is 44px tall, `.btn-primary` appears once per view, there are 0 non-pin circles, and the price and follower regexes return no matches. I also checked every frame by eye. Sheets are quantised PNGs.
