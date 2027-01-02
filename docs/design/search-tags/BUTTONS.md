# Looktag buttons: locked spec

Locked by Yash. This replaces the earlier r12 button radius and the no-pill rule.

Design only. The repo was not touched.

## Shape

| Control | Shape |
|---|---|
| Text buttons | Direction A at full pill. Height 44pt, radius 22 (half the height). |
| 44×44 icon buttons | Full circles. Radius 22, half of 44. |
| Lens On / Off | Pill chip, height 44, radius 22. |
| For you \| Following | Text tabs with an underline. Not a pill segmented control. |
| Containers, sheets, cards, rows | Radius 12 by default. |
| Garment pins | Circles, but smaller and visually distinct from icon buttons. See the pin rule below. |
| Look pin card | The one container that leaves r12. Locked to P2, chosen by Yash on 2027-01-01: radius 38, circular close, full-width pill Shop. |

r22 on a 44pt-tall text button is the full pill. A 44×44 icon button is a full circle. Yash changed this from the earlier r16 rounded square.

## Text buttons

Direction A, Refined Atelier, with the pill radius.

| Token | Value |
|---|---|
| Height | 44 |
| Radius | 22, full pill |
| Padding | 0 18. Shop in a list row 0 14. Tertiary and destructive 0 12. |
| Type | Figtree 15 semibold, letter-spacing −0.01em. Shop and Lens 13–14. |
| Primary | #111111 fill, white label. |
| Primary pressed | #3A3A3A fill, white label. |
| Primary disabled | #E5E5E5 fill, #9A9A9A label. |
| Secondary | #F4F4F4 fill, #111111 label, no border. |
| Secondary pressed | #E5E5E5 fill. |
| Tertiary | Text only, #111111, no fill and no border. |
| Destructive | Text only, #B42318, no fill and no border. |
| Follow | Primary pill. |
| Following ✓ | Secondary pill, #F4F4F4, no border. |
| Shop ↗ on the pin card | Primary pill, the one filled CTA on the card. |
| Shop ↗ in a list row | Secondary pill, #F4F4F4, no border, 44 tall. |
| Shop this look | Primary pill on the Look sheet. While the pin card is open it becomes the secondary pill, so the card keeps the one filled CTA. |

## Icon buttons

| Token | Value |
|---|---|
| Size | 44×44 |
| Radius | 22, full circle |
| Over photos | rgba(17,17,17,.40) with blur, white icon. Back and Share. |
| In sheets | #F4F4F4 tonal, no border, ink icon. Save, Echo, close. |
| Tab bar Create | #111111 fill, white plus, full circle. The filled + is a 44 icon control, so it is a circle for consistency with the other icon buttons. |

The small overflow control on a Home card is a 30×30 glyph at radius 8, inside a 44pt hit area. It is not a 44×44 icon button, so it stays at radius 8.

## Pins and icon buttons

Icon buttons and garment pins can both be circles, so they are kept apart by size, content and colour.

| | Garment pin | Icon button |
|---|---|---|
| Size | About 24–28pt. The Look pins are 26pt. | 44×44pt. |
| Content | A number. | An icon: back, share, close, save, echo, search, saved, settings, share profile. |
| Colour | Solid white with a black numeral. Selected: solid black with a white numeral, plus a white ring. | Translucent over photos, or #F4F4F4 in sheets. |
| Edge | Crisp. | Soft translucent or tonal fill. |

A pin is never 44pt, and an icon button never carries a numeral. Where an icon button sits near a pin, check that the two do not read as the same thing.

## Chips and toggles

| Control | Treatment |
|---|---|
| Lens · On | Pill chip. Dark translucent rgba(17,17,17,.40) with blur, white eye and label. |
| Lens · Off | Pill chip. White translucent rgba(255,255,255,.78), ink eye-off and label, no border. |
| For you \| Following | Text tabs. Active #111111 semibold with an underline, inactive #666666. |

For you \| Following stays text tabs with an underline. A pill segmented control would add a filled track in the header, compete with the pill buttons, and change the approved Home layout. It does not fit clearly better.

## Containers

Sheets, cards, list rows and image tiles stay radius 12. The why-this rows stay outlined radius 12 rows. The Shop this look sheet keeps a radius 12 top. List rows lose the outline so they do not clash with the pill Shop buttons, and they stay radius 12.

The Look pin card is the one container exception to r12. It is locked to P2, chosen by Yash on 2027-01-01.

| Card | Shape | Notes |
|---|---|---|
| P2 Soft card, full-width pill | Radius 38, which is the pill radius 22 plus 16pt padding | Chosen by Yash. Round 44pt piece thumbnail, name and retailer on top, circular 44×44 close, full-width pill Shop ↗ below. The thumbnail, the text block and the close share one vertical centre. |

The other options, not chosen: P1 capsule bar (radius 40, docked above the sheet) and P3 callout on the pin (radius 38 capsule with a pointer, no close).

## Piece thumbnails

| Token | Value |
|---|---|
| Shape | Circle. |
| Size | 44pt diameter, the same as the circular close button. |
| Where | The P2 pin card and every row of the Shop this look list. |
| Crop | The photo is scaled past cover and placed so the garment is centred in the circle and fills it: the gold dress mid-lower in the photo, the alpaca cardigan on its left sleeve. Not the face or the background. |
| Shop this look rows | Round thumbnail, row number, name and retailer, and the secondary pill Shop stay vertically centred on each other. |

## Inputs
Rule from Yash, 2027-01-01. It applies to the app and the web. The reference is option B in `search-tags/input-shape/email-field-compare-crop.png`.

| Part | Rule |
|---|---|
| Single-line inputs | A full pill with radius = height / 2. The search field is 44 tall with r22. The email field and other form fields are 48 tall with r24. The tag type-ahead uses the search field. Form fields have a 1px #E5E5E5 border on a white fill. The search field has a #F4F4F4 fill with no border; when focused it turns white with a 1.5px #111 inner outline. |
| Inner padding | Text starts 20pt from the outer edge (1px border + 19 padding). When a field has a leading search icon, the icon starts at 20pt and the text follows it. |
| Label | Sits above the field, indented 20pt so it lines up with the inner text. Any right-hand hint (Required, Optional) is inset 20pt from the right. |
| Icons inside | The clear (×) and camera buttons are 44×44 targets that sit fully inside the pill, on the right. |
| Suggestion list | Rows under a type-ahead are inset 20pt, so their text lines up with the search icon. |
| Create Details Title (option B, Yash 2027-01-01) | A full pill: 48 tall with 24pt corners for one line (1px #E5E5E5 border, 10pt top and bottom padding, Playfair Display 20/26). When the title wraps, the field grows into a rounded box that keeps the same 24pt corners (78 tall for two lines). It is never cut off. It uses the 20pt inner padding and the 20pt label indent. |
| Multi-line boxes | Caption keeps 12pt corners and grows with its text. It uses the same 20pt inner padding and the same 20pt label indent. |
| Not inputs | Chips, buttons and containers keep their own rules above. |


## Web

The same tokens on desktop web: pill text buttons at 44pt and radius 22, 44×44 icon buttons as full circles, Lens as a pill chip, For you \| Following as underline text tabs, containers at radius 12.

## Frames

Locked frames are in `/workspace/native-app-redesign/final-pill/`. Only button, icon and chip styling changed. Layouts stay as approved, except the Look pin card, which is P2 as chosen by Yash, with a round 44pt piece thumbnail. The Shop this look rows use the same round thumbnail.

## Look card (D)
Picked by Yash, 2027-01-02. Applies to look cards in grids and rails on Home, House detail, Search + Tags and You. The Home hero card keeps its overlaid title.

| Part | Rule |
|---|---|
| Photo | 3:4, top-anchored, r12 corners, 1px #E5E5E5 inset hairline, no shadow. |
| Catalogue index | "01", 10pt below the photo. Figtree 11pt medium, uppercase, 0.12em tracking, #666666. |
| Title | Playfair Display regular 16pt, line-height 1.25, -0.01em, #111111, `text-wrap: balance`, 4pt under the index. The full title wraps and is never truncated. |
| @handle | Optional line under the title, Figtree 12pt #666666, where the grid mixes creators (Home, Search, House detail, Saved). |
| Reason line | Where Home shows a reason, it stays under the handle, Figtree 12pt #666666. |
| Row alignment | Cards in a row share the row; photo tops line up even when titles wrap to different lengths (`align-items: start`). |
| Spacing | 20pt page margins, 18pt column gutter and 28pt row gap on phone; 20pt gutter and 32pt row gap on web. |
| Not on the card | No prices, follower counts or "cheapest". |

### Numbering
The index is the look's position in the current grid, written with 2 digits ("01", "02" …). It restarts at 01 for each grid, tab or section. It is not the creator's look number. A feature card keeps its position number.

### Feature card and cadence
Rule: two full regular rows, then one feature block, repeating. This holds on every breakpoint, so a feature never leaves an orphan gap.

| Breakpoint | Columns | Before each feature | Feature block | Cycle | Features at |
|---|---|---|---|---|---|
| Phone | 2 | 4 regular items (2 rows) | the feature, full width, 4:5 photo | 5 items | 05, 10, 15 |
| Tablet | 3 | 6 regular items (2 rows) | feature spans 2 columns × 2 rows, with 2 cards stacked in the third column | 9 items | 07, 16, 25 |
| Desktop | 4 | 8 regular items (2 rows) | feature spans 2 columns × 2 rows, with a 2×2 block of 4 cards beside it | 13 items | 09, 22, 35 |

On tablet and desktop the feature photo height matches the block beside it, so the feature photo bottom lines up with the lowest side photo bottom.

Minimum length: a feature block appears only once a grid has at least one full cycle (phone 5, tablet 9, desktop 13 items). A shorter grid uses plain D cards. So 6 results show no feature on tablet or desktop; on phone, 6 results show feature 05, with 06 as the next regular card, which starts the next cycle.

Feature type: the index is Playfair Display italic 20pt #666666, the title Playfair Display italic 20pt #111111, line-height 1.25. The phone feature uses a 4:5 photo.

Where the feature appears: long grids such as the Search Looks tab (07a) and the You grids. Short sections and strips (Search All tab Looks section, photo results, typo results, the no-results "Trending worldwide" strip, Home discovery rails) use the plain D card with no feature.

Compact Home discovery rails (01b, 01c) keep their approved short photo crops; they take the D index, title and handle.
