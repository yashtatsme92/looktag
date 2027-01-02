# You v2 · look card directions

Design only. Yash found the large Playfair titles under the You v2 look cards wrap to 2–3 lines and make the grid uneven. Three directions, each on the native 390 You › My Looks screen (same header, profile block, tabs and tab bar as ../native-390/a-my-looks.png), with the same 4 looks: "Open-weave alpaca long cardigan", "Studio Morning in Oatmeal Knit and Chocolate Leather", "Sun-bleached linen, wide trousers", "Quiet tailor".

All three are scrolled identically by 182pt, so the profile block is partly out of view (the photo, name and bio are above the header; the bottom of Edit profile still shows). The header and bottom tab bar stay pinned. Each frame is 390×844pt at 2x (780×1688). Photos have r12 corners and 3:4 top-anchored crops. No prices, no follower counts.

Render: `node render.mjs`, comparison: `node compare.mjs`.

## A · Photo only (`A.png`)
The card is just the photo. The title shows on the Look page. Rows are even. The trade-off is that the grid gives no text cue about which look is which.

## B · Title overlaid on the photo (`B.png`)
White Playfair Display title at the bottom of the photo, over a soft gradient from transparent to rgba(17,17,17,.6) covering the bottom 58%. Max 2 lines, 12px inset, 11px from the bottom.
- **Size: 12pt** (line-height 1.2). The card is 173pt wide, so the text has 149pt. At 12pt the long title fits on exactly 2 lines ("Studio Morning in Oatmeal / Knit and Chocolate Leather"). At 12.5pt it breaks to 3 lines. So the long title is **not clamped** here, but 12pt is small for Playfair, and a longer title would be cut at 2 lines.
- Readability: on the light alpaca photo the white text sits on the darkened lower part of the gradient and is readable. It is weaker where the cardigan is brightest, but still legible.
- Rule: a 2-line cap can conflict with "titles always wrap, never truncated" whenever a title needs 3 lines. None of these 4 titles is clamped.

## C · Small one-line title below the photo (`C.png`)
Figtree 14pt #111111, one line, cut with … when too long. Three of the 4 titles are cut ("Open-weave alpaca long …", "Studio Morning in Oatme…", "Sun-bleached linen, wide …"). Rows are even.
- **Rule conflict:** this breaks the locked "titles always wrap, never truncated" rule and would need an amendment approved by Yash. It is flagged on the image.

## Where this look card appears (checked in the approved frames)
- **Home feed** (final-pill/01a-home-for-you.png): the 2-column grid under the hero uses the same card, with a Playfair title and @handle under the photo. The **Home hero card already uses an overlaid title like B**: white Playfair title, @handle and reason line over a dark bottom gradient.
- **Home discovery rows** (home-v2/01b-home-discover-scroll.png, "Trending in Berlin this week"): horizontal look cards with a Playfair title and handle under the photo.
- **Houses** (final-pill/03c-houses-pick.png): the "More Houses" grid uses House cards (House name + city · looks), not look cards. The House of the week cover has an overlaid name.
- **House detail looks grid** (final-pill/04-house-detail-v2.png): the same look card, with a Playfair title and @handle under the photo.
- **Search results** (search-tags native 06-results-all Looks section, web 07a-results-looks): the same look card, with a Playfair title and @handle.
- **You › My Looks and Saved** (you-v2/native-390/a-my-looks.png, c-saved.png; web 834/1440): the same look card. Saved adds the @handle.

So a change to the look card title affects Home grid and rows, House detail, Search Looks and You. If Yash picks one direction, it should probably apply to all of them, unless You is treated separately.

## D · Catalogue index + Playfair title (`D.png`, feature: `D-feature.png`) — recommended
Same grey theme and fonts, classier, and the full title always shows: it wraps, is never truncated and has no line cap. D keeps the wrap rule, so no amendment is needed.
- 5 looks: the 4 existing ones plus "Oat cardigan, wide denim" (oat asset) as the 5th, full-width feature.
- Grid: 20pt page margins, 18pt column gutter, 28pt row gap. CSS grid with `align-items:start`, so both cards in a row share the row height, captions align to the top, and photo tops line up even when "Studio Morning in Oatmeal Knit and Chocolate Leather" wraps to 3 lines.
- Photo: 3:4, top-anchored, r12, 1px #E5E5E5 hairline (inset), no shadow.
- Caption: index "01"… in Figtree 11pt medium, uppercase, 0.12em tracking, #666666, 10pt below the photo. Title in Playfair Display regular 16pt, line-height 1.25, -0.01em, #111111, `text-wrap: balance`, 4pt under the index. The muted @handle line is for Saved only and is not shown on My Looks.
- Feature (5th look): full width, 4:5 photo, r12. Below it, the index and title are both Playfair italic 20pt (index #666666, title #111111), with the full title wrapped.
- Scroll: D and D2 use the same screen but are scrolled 126pt further than A/B/C (to -190pt). At the A/B/C scroll the row 2 captions sat behind the tab bar. At this scroll both rows of captions show, and the profile tabs scroll under the header. The feature card is below the fold there, so `D-feature.png` shows the same screen scrolled to the feature.

## D2 · Italic "No. 01" + Figtree title (`D2.png`, feature: `D2-feature.png`)
Same layout, photos, spacing and feature as D. The title is Figtree medium 14pt, line-height 1.35, #111111. The index is Playfair italic 13pt, "No. 01". The feature index and title are Playfair italic 20pt, as in D.

**Pick: D.** The Playfair serif titles give the grid a magazine, lookbook feel, and the small tracked Figtree numbers read as quiet catalogue labels. D2's sans titles look tidy but more like a standard app list, and the italic "No. 01" competes a little with the title.
