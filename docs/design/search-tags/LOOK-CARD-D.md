# Look card D: applied frames

Yash picked look card D on 2027-01-02. Spec: `buttons/BUTTONS.md`, section "Look card (D)". Shared renderer: `look-card-d.mjs`.

## Feature cadence
Two full regular rows, then one feature block, repeating, on every breakpoint:

- Phone, 2 columns: 4 regular items, then a full-width feature. Features at 05, 10, 15.
- Tablet, 3 columns: 6 regular items, then a feature block: the feature spans 2 columns × 2 rows, with 2 cards stacked in the third column. 9 items per cycle, features at 07, 16, 25.
- Desktop, 4 columns: 8 regular items, then a feature block: the feature spans 2 columns × 2 rows, with a 2×2 block of 4 cards beside it. 13 items per cycle, features at 09, 22, 35.

The feature photo height matches the block beside it, so the bottoms align.

Minimum length: a feature block appears only once a grid has at least one full cycle (phone 5, tablet 9, desktop 13 items). A shorter grid uses plain D cards.

Title: Playfair Display regular 16pt everywhere (the size Yash saw in D.png), in the frames and in the docs.

## Updated files

### Home
- `final-pill/01a-home-for-you.png`
- `final-pill/01c-home-cold-start.png`
- `final-pill/01d-home-why-this.png`
- `home-v2/01a-home-for-you.png`
- `home-v2/01b-home-discover-scroll.png`
- `home-v2/01c-home-cold-start.png`
- `home-v2/01d-home-why-this.png`
- `home-v2/01e-home-tablet-1024.png`

### House detail
- `final-pill/04-house-detail-v2.png`

### Search + Tags
Plain D, no feature: 03 (pre-search, Trending strips), 04 (pre-search fallback, Trending worldwide strip), 06 (All tab, Looks section), 08c (photo results, "Looks with similar pieces"), 09 and 09b (guest camera sheet, results behind it), 10 (typo results), 11 (no results, "Trending worldwide" strip).
D with the feature cadence where the grid reaches one full cycle: 07a (Looks tab).

- `search-tags/native-390/`: 03-pre-search, 06-results-all, 08c-photo-results, 09-guest-camera, 09b-guest-camera-email, 11-no-results
- `search-tags/web-390/`: 03-pre-search, 04-pre-search-fallback, 06-results-all, 07a-results-looks, 08c-photo-results, 09-guest-camera, 09b-guest-camera-email, 10-typo, 11-no-results
- `search-tags/web-834/`: 03-pre-search, 06-results-all, 07a-results-looks, 08c-photo-results, 09-guest-camera, 09b-guest-camera-email, 11-no-results
- `search-tags/web-1194/`: 03-pre-search, 06-results-all, 07a-results-looks, 08c-photo-results, 09-guest-camera, 09b-guest-camera-email, 11-no-results
- `search-tags/web-1440/`: 03-pre-search, 04-pre-search-fallback, 06-results-all, 07a-results-looks, 08c-photo-results, 09-guest-camera, 09b-guest-camera-email, 10-typo, 11-no-results

07a shows the 6 long-coat looks, labelled "6 looks". Six is below one full cycle on tablet (9) and desktop (13), so those show plain D cards; phone (cycle 5) shows feature 05 full width, then 06 as the next regular card. The feature cadence itself is shown in the You v2 frames.

### Sheets
- `final-pill/final-pill-sheet-1.jpg`, `final-pill/final-pill-sheet-2.jpg` (rebuilt as clean labeled grids of the updated frames). `final-pill/final-pill-web.jpg` is unchanged: it shows only the locked web buttons, no look cards.
- `home-v2/sheet-home-v2.png`, `home-v2/sheet-home-v2.jpg`, `home-v2/sheet-home-v2-tablet.png`, `home-v2/sheet-home-v2-tablet.jpg`
- `search-tags/sheet-native-390.jpg`, `sheet-web-390.jpg`, `sheet-web-834.jpg`, `sheet-web-1194.jpg`, `sheet-web-1440.jpg`

### Docs and source
- `buttons/BUTTONS.md`: new "Look card (D)" section.
- `search-tags/SEARCH-TAGS.md`: amendment note for the D card.
- `look-card-d.mjs`, `home-v2/render.mjs`, `final-pill/render-final.mjs`, `search-tags/render.mjs`.
- Previous frames: `final-pill/pre-D-backup/`, `home-v2/pre-D-backup/`, `search-tags/pre-D-backup/`.

You grids were updated separately in `you-v2/`.
