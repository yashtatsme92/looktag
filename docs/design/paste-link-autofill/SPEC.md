# Paste-a-link Auto-Fill in /create: design spec

Source: `/workspace/issues-autofill/paste-link-autofill-create.md`. Piece card checked against `origin/main` `8d14887` (`PieceChip` in `src/components/looks/phone-create.tsx`, `.create-piece*` in `src/styles.css`). The repo was not modified.

## Files
- `sheet-autofill-390-1440.png`: the comparison sheet. It shows Phone 390 in all 4 states and Desktop 1440 in all 4 states. Size about 613 KB, 2320×2640.
- `autofill-390-state1..4.png` (@2x), `autofill-1440-prefilled.png`, `autofill-1440-fallback.png` (@2x). Extras: `autofill-1440-state1.png` (idle) and `autofill-1440-state2.png` (reading).
- `render.mjs` builds all the frames. `qa.json` holds the automated QA results.

## Field order
There is one shared card for phone, desktop and edit:
1. Header: `PieceThumb` 44px r12, "Piece N" (Playfair) with "Pinned on the photo", and a ghost **Remove** button (44px).
2. **Shop link** · optional. It has a link icon, `inputMode="url"`, is autofocused when a new pin opens, and shows the placeholder `Paste a product link to auto-fill`.
3. A status row appears only after a paste. It is 44px, `#F4F4F4`, r12, `role="status"`, `aria-live="polite"`.
4. **Piece**, set in Playfair the way it is today. Placeholder `e.g. Camel wool coat`.
5. **Brand**, which is the old Retailer field relabelled; it still writes through `applyRetailer`. Placeholder `e.g. COS, Zara, Myntra`.
6. Link a Style · optional (unchanged). The desktop frame shows it; the phone frames leave it off for height.
7. **Done**: the only filled primary button in the view. Desktop page actions **Back** and **Next: details** are ghosts.

There is no price field, price or currency anywhere. There is also no Category field: the Product spec and `productTagSchema` have none, so it is left out on purpose.

## Copy for each state
| State | Shop link field | Status row | Piece / Brand |
|---|---|---|---|
| 1 Idle | Focused. Placeholder `Paste a product link to auto-fill`. Helper: `Brand and piece fill in for you. Edit anything before you save.` | none | empty |
| 2 Reading | Shows the URL, with a 2px indeterminate bar on the bottom edge and a × to clear | `Reading link… you can keep typing` | empty and editable, never disabled |
| 3 Prefilled | URL and × | ✓ `Auto-filled from link` with a text button **Undo** | filled, with a "· Suggested" label suffix |
| 4 Fallback | The URL is kept exactly as pasted, with × | ✎ `Couldn't read that link — fill in below` (neutral ink, not red) | empty. Piece gets focus automatically |

## Triggers
- Parsing starts on a `paste` of a valid `https` URL, or on blur or Enter (`enterKeyHint="next"`) after typing one. It does not run on every keystroke. A typed URL is debounced by 400ms.
- `detectRetailer(url)` still runs right away, so Brand can fill instantly from `RETAILERS` before the server answers.
- The server has 3s. When it fails, returns 403, times out or gets a 401 (guest), the UI goes to state 4. Manual save works at every moment, and Done is never disabled.
- When the result arrives, focus moves to Piece in state 3 or state 4.

## Undo and clear
- **Undo** (state 3) puts back the values the fields had before the fill. Only fields that were filled by the suggestion are reverted; the link stays. The status row then shows nothing. After an edit, that field's suggestion is accepted, so Undo leaves it alone and sends `autofill_edited`.
- **× in Shop link** clears only the link and hides the status row. Piece and Brand are kept.
- Suggestions never overwrite a field the creator has already typed in. A field the creator has edited is locked against refills.
- Escape still closes the card.

## Accessibility and tokens
- Every control, field, status row and text button is **44px**. Adjacent controls match exactly in height: Remove matches the header, Back matches Next, and Undo matches the status row. QA measured 44px for each of them.
- `r12` everywhere through the global `.btn` and field tokens: cards, fields, status row, buttons and thumb. The phone sheet uses `r12` on its top corners.
- Circles are used only for the garment pins on the photo; the active pin is ink with a white ring. Nothing that animates is a circle: the loading state is a straight bar plus three square dots, and the fallback icon is a pencil.
- Under `prefers-reduced-motion` the bar and dots are static.
- Palette `#111` / `#F4F4F4` / `#FFF` with hairline borders `rgba(17,17,17,.10–.16)`. The focused field gets an ink border plus a 3px `rgba(17,17,17,.08)` ring.
- Long URLs fade out at the right edge instead of using an ellipsis, and the full URL is available on focus. Titles wrap and never get an ellipsis.

## Self-QA (Playwright, `qa.json`)
All 9 renders came back clean: 0 clipped text, 0 overlapping text, 0 ellipsis, 0 price or currency strings, exactly 1 primary button in each frame, and every photo loaded. Fonts: Playfair Display and Figtree rendered, confirmed by eye. The `document.fonts` check comes back empty under `setContent`.

## Notes for Product
- **Fallback copy:** I used the spec's `Couldn't read that link — fill in below`. The brief had the longer `…fill in the details below`.
- **Card radius:** the real desktop `.create-piece` is `border-radius: 24px` and the phone sheet is `1.25rem`. These frames follow the locked r12.
