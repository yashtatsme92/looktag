# Looktag — Link-in-Bio Storefront (`/<handle>`) & Dynamic OG Cards

Design spec for the pre-4 PM CET sprint. Built on the merged `/$username` route (`src/routes/$username.tsx`, `origin/main` 4a9e57b). Repo untouched; frames are rendered by `render.mjs` in this folder.

## Locked system
- Ink `#111111` · surface `#F4F4F4` · canvas `#FFFFFF` · hairline `1px solid rgba(17,17,17,0.10)` (ghost button border is 0.16, same as the existing `.house-ghost`).
- Playfair Display for the name, section titles and wordmark; Figtree for UI and body. Titles wrap (`overflow-wrap:anywhere`, `text-wrap:balance`) and never use an ellipsis.
- No prices, follower counts, likes or stat rows anywhere on the storefront or the OG card. **Change from current main:** remove `<ProfileStats>` from `CreatorSummary`. Only the neutral “N looks” label next to the Looks section stays.
- The avatar or monogram is a **rounded square, r12** (64px on mobile, 96px on tablet, 112px on desktop), with a hairline border. Circles are only for garment pins. **Change from current main:** the `rounded-full` avatar becomes `rounded-[12px]`.
- Look tiles are a single 3:4 cover, `object-fit:cover`, r12. The title sits below the tile, 13.5px/500, and wraps.
- **Buttons:** Share, Edit profile and Follow use the global button token: **44px tall, r12, 14px/600**, the same as `.house-ghost` / `.house-primary` today. Buttons side by side always share one height. They inherit the token and never set their own height, so Yash's upcoming minimal-classic button update applies with no change here.
- At most **one filled primary** per view.

## Layout by breakpoint
| Width | Header | Actions | Grid |
|---|---|---|---|
| 390 | Top bar 56px (back + wordmark). Avatar 64 + name 30px Playfair + @handle 14px. Bio 14.5/1.5, link below | Full-width row, two equal `flex:1` buttons, 8px gap | 2 columns, 12px gap. First tiles start at y≈362, above the fold. Bottom tab bar 72px |
| 834 | Avatar 96 + name 44px. Bio, link and actions span the full width below | Left-aligned, min-width 148px each | 3 columns, 12px gap, 32px gutters |
| 1194 | Three-column header: avatar 112 · name 52px + handle + bio (max 560px) + link · actions on the right, vertically centered. Hairline underneath | Right-aligned, min-width 148px | 4 columns, 40px gutters |
| 1440 | Same as 1194, content max-width 1328px (56px gutters) | Same | 4 columns |

Order: header → bio → external link → actions → hairline → “Looks · N looks” → grid.

## Roles and button rules
- **Owner (populated):** `Edit profile` (ghost, pencil icon) + `Share` (**filled primary**, share icon). Share is the owner's hero action because the whole point is getting the link into a bio.
- **Visitor:** `Follow` (ghost) + `Share` (ghost). No filled button, so the looks stay the focus. This keeps the existing `FollowButton` slot but styles it as ghost.
- **Owner (empty):** `Edit profile` and `Share` are both ghost. The single filled primary is `Create first look` in the empty panel.

## External link
- One optional link, shown on one line (`white-space:nowrap`, clipped by its container, no ellipsis on titles).
- Display a sanitized domain only: strip the protocol, `www.`, any trailing slash, query and hash, then lowercase. For example `https://www.MayaVerma.studio/?utm=ig` shows as `mayaverma.studio`. Keep the path only if it is short (≤ 24 characters in total).
- Accept only `https:` / `http:`. Reject `javascript:`, `data:` and the like when saving. The anchor uses `target="_blank" rel="noopener noreferrer"`, plus a 13px ↗ icon and a 3px-offset underline at 25% ink.

## Share: one-tap copy-link feedback
1. Tap → `shareOrCopy` (existing). On touch devices where `navigator.share` exists, open the native sheet with `{ title: "<Name> on Looktag", url }` and show no inline state.
2. Fallback (desktop, or when there is no Web Share API): `navigator.clipboard.writeText(url)`, then swap the button **in place** to a check icon + `Link copied`, on a `#F4F4F4` fill, for **2 s**, then revert.
3. No layout shift: on mobile both buttons are `flex:1` (fixed width). On desktop they have `min-width:148px`, which fits “Link copied”. Height stays 44px. Announce the change with `aria-live="polite"` on the button label.
4. A cancelled share or a clipboard failure leaves the button unchanged (no error toast). Keep the `profile_shared` tracking as it is.

## Empty states (0 published looks)
- **Owner:** the same calm header, then a `#F4F4F4` r12 panel with the title “Your page is ready for its first look” (Playfair 22, balanced wrap), one line of body copy, and **one filled `Create first look`** button (→ `/create`).
- **Visitor:** a white r12 hairline panel with “No looks published yet”, “<First name> hasn't shared a look yet. Check back soon.”, and a ghost `Explore Looks` link (→ `/`). No primary button.
- Keep the route's existing `noindex` for 0-look profiles.

## Dynamic OG card: 1200×630 PNG
Served from a cacheable image endpoint (for example `/api/og/creator/<handle>.png`) and referenced by `og:image` / `twitter:image` (`summary_large_image`) in `creatorShareMeta`. Bust the cache on the latest look's `updatedAt`. Use the `images.card` crops so photos stay sharp.
- **Shared left column:** 72px left padding. Looktag wordmark (Playfair 30/600) at the top. Avatar r12 72px (only if one exists). Name in Playfair 68px/500, wrapping to two lines at most. @handle 28px at 60% ink. A hairline, then “Shop the looks · N looks” at 24px. `thelooktag.com/<handle>` at 20px along the bottom.
- **3+ looks:** left column 420px; the right side is a `#F4F4F4` panel with a hairline divider. Three 3:4 frames at 225×300, r12, 12px gaps, with the middle frame raised 26px and the outer two lowered 26px for an editorial stagger.
- **2 looks:** left column 450px; two 3:4 frames at 338×450, 20px gap, centered in the surface panel.
- **1 look:** left column 620px; one 3:4 frame at 338×450, centered. There are never empty placeholder boxes or stretched images.
- **0 looks:** purely typographic. Inset hairline frame (28px, r12), centered r12 monogram tile 132px (initials in Playfair 52), name in Playfair 76, @handle, then the wordmark and URL along the bottom.
- If a display name is too long for two lines at 68px, step down to 56px and then 48px. Never use an ellipsis.

## Files
- Frames: `storefront-390-owner.png`, `storefront-390-copied.png`, `storefront-390-empty-owner.png`, `storefront-390-empty-visitor.png`, `storefront-834-default.png`, `storefront-1194-default.png`, `storefront-1440-default.png` (all @2x)
- OG cards: `og-card-3plus.png`, `og-card-1to2.png`, `og-card-1look.png`, `og-card-0looks.png` (exactly 1200×630)
- Comparison sheets: `sheet-storefront-mobile-390.png`, `sheet-storefront-responsive.png`, `sheet-og-cards-1200x630.png`
- QA: `qa.json` (control heights, broken images, primary count, grid top)
