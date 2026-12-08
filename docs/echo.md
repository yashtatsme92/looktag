# Echo

One engine, one session, one lane. HOME and RESPONSIVE acceptance files are not in this repo. This is the definition the code and tests follow. Locked acceptance docs are not edited here.

## Ranking (#91)

`reweightLooks` and `rankEcho` are the same function. Home and look detail both call `rankEcho`.

1. Drop the anchor and any look with no image.
2. Similar means a shared mood or the same creator.
3. When the anchor has moods and at least one similar look exists, drop the rest. A seed with no moods, or no similar look, keeps the For you order so the lane is not empty (MLT7). This is stricter than the old `reweightLooks`, which reordered the whole deck and broke ties by title.
4. Sort the remaining looks by shared-mood count, then same creator, then session bias, then For you order. Never by title.
5. For you order is show-less, then saves tune, then Fresh first. The caller applies it before ranking.
6. Style-card limits (at most one in eight, never before slot 4) stay on the feed. Ranking does not add a slot and does not move those cards.
7. Ids already on screen stay in front. The bias never reorders that prefix or what is behind Back.

## Session

`sessionStorage` key `looktag-echo-session`, shape `{ counts, activations, lastActiveAt }`. One tab. Idle longer than 30 minutes resets it. Nothing is stored on the server or the account.

The bias applies only after 2 activations, and only as a tie-break.

## Copy and controls (#93)

The only entry control is the Echo button. Chips exist only inside the lane.

| Piece | Copy |
| --- | --- |
| Kicker | More like this |
| Heading | From [look title] |
| Chips | Darker, Lighter, More tailored, More relaxed |
| Trail | Plain text, not tappable |
| Undo | Back one step (last refinement only) |
| Screen reader | Showing looks like [look title], then each refinement |

Do not use "More like this look".

Browser or hardware Back leaves the lane and returns to the same look and scroll position. It does not undo a chip. Leaving the lane clears the trail.

If Admin feed Echo trail is off, hide the chips, the trail and Back one step. The lane still ranks.

Reduced motion: no slide and no height animation. The lane appears at once.

## Look detail (#125)

Echo does not navigate Home and does not write `looktag-echo-from`. The URL stays `/looks/$lookId` with `?echo=1` and an optional `trail`.

The lane sits below the photo on phone and tablet, and below the split on desktop. Nothing covers the hero. No sheet.

Columns: 390 and 834 are 2, 1024 to 1279 (including 1194) are 3, 1280 and 1440 are 4.

A reload or `?echo=1` restores the lane. With no in-app history, the in-app Back control goes to Home For you at the top (#94). A tile opens that look; Back returns to the open lane, trail and scroll included.

Echo is guest-safe. Enter or Space opens it, focus moves to the heading, and Escape or Back closes it and returns focus to Echo.

The lane region is labelled "More like this".
