# Home (/) + guest discovery — product acceptance

> **Amendment 2026-12-23 (user): Echo page redesign.** The inline Home `#echo:` ghost lane, the `?echo=1` expanding Look-detail lane, the 4 refine chips (Darker / Lighter / More tailored / More relaxed), the Echo trail and the `feedEchoTrail` admin switch are **retired**. Echo now opens a dedicated editorial page `/echo/$lookId`: a compact anchor bar with a small 3:4 source thumbnail (48×64 phone, 56×75 tablet/desktop), square 44px r12 `< Back`, Playfair title, a plain "Why these" line and a `View look` ghost button; **zero filter/refine chips**, no sort, no `tone` param; an editorial grid of 2 cols (390) / 3 (834, 1194) / 4 (1440, 1280px max) with the **Save hangtag only** (no Follow, no prices, no Echo, no Style cards or modules); honest sparse ("Two echoes so far") and empty ("Few looks like this yet": primary `Explore [House]` + ghost `Back to Looks`) states. Results come from a deterministic server-side similarity score (same piece/Style, brand + category, same House, shared moods, creator tie-break only) with a **12-point floor**, max 3 per creator, and **no silent For you fallback**. Native browser Back/Forward/reload/deep link work on the page (#94). Legacy `#echo:` / `?echo=1` URLs redirect to `/echo/$lookId`. The Echo hangtag itself is unchanged (ET8: lead look only, same icon and label, not sticky). Where a line below mentions the Echo lane, chips or trail, read it per this amendment. *Amended 2027-01-01 (user), Search + Tags:* In the similarity score, read "shared moods" as "shared tags" (style, occasion, garment categories, dominant colours); moods are removed on web and native.

## Lead direction: Echo — USER LOCKED 2026-09-25 (Phase 1 Home phone)
Look-native discovery. Guests don’t pick moods; they pull a thread from the look they’re in. *Amended 2027-01-01 (user), Search + Tags:* Moods are removed altogether on web and native; discovery runs on tags, and Search opens from the header search icon.

### Default Home (scarce)
- Single-look vertical snap + A′ editorial caption
- No mood pills, no creator circle rail, no Rank/grid on For you *Amended 2027-01-01 (user), Search + Tags:* Still no mood pills. The header search icon is allowed (see RESPONSIVE G7).
*Amended 2027-01-02 (user), Look card D:* Home grid and discovery rails: look cards use look card D: 3:4 top-anchored photo, r12, 1px #E5E5E5 inset hairline; 2-digit catalogue index (position in the current grid, restarts per grid, tab or section) in Figtree 11pt #666666; full title in Playfair Display regular 16pt with balanced wrap, never truncated; @handle where creators mix; rows aligned at the top. Feature cadence: two full regular rows, then one feature block, only once a grid has one full cycle: phone (2 col) cycle 5, features at 05, 10, 15, full width; tablet (3 col) cycle 9, features at 07, 16, 25; desktop (4 col) cycle 13, features at 09, 22, 35. Shorter grids use plain D cards. No prices, no follower counts. The Home hero card keeps its overlaid title.
- Echo is the ghost hangtag discover move (Save · Echo · Share); the peek strip is killed *(amended 2026-10-11, #92, #90)* *Amended 2026-12-23 (user), Echo page redesign: the Echo ghost hangtag opens /echo/$lookId.*
- *Amended 2026-10-02 v2:* the feed may mix in **Style cards** (House promotion). They are visually distinct (on phone a Style card is its own snap, an inset framed card rather than full-bleed), labelled "House", tap → Style detail, ≤ 1 in 8, never the lead, Scouted Houses only, and none when Houses is switched off. See `HOUSES-ACCEPTANCE.md` → Looks → Styles links.

### Echo pull
- Horizontal pull / left-edge drag on hero → Echo lane (still one look per snap, full-bleed)
- Soft kicker: “More like this” *(amended 2026-10-11, #93: one kicker string per surface. Home lane = “More like this”; look detail lane = “More like this look”)* *(Amended 2026-12-10 (user): one kicker on every surface, "More like this", including look detail.)*. Refine chips and the trail exist only inside the Echo lane (this supersedes “not chips” for the lane); there are still no chips on For you, tiles or the Echo control *(amended 2026-10-11, #93)*
- Screen reader: “Showing looks like [look title]” plus the refinements, e.g. “Showing looks like [look title], darker, more relaxed” (ET9 pattern) *(amended 2026-10-11, #93)*
- Reweighted from the current look: ranking is shared moods first, then same creator, then the shopper’s existing For you order; same engine for Home Echo and look-detail Echo (MLT = the engine, different entry) *(amended 2026-10-11, #91)* *Amended 2026-12-23 (user), Echo page redesign: ranking is now the server similarity score (12-point floor, no For you fallback).* *Amended 2027-01-01 (user), Search + Tags:* Echo ranking uses tag similarity (style, occasion, garment categories, dominant colours) in place of shared moods; creator stays a tie-break only.
- Back returns to For you on the **same look** and scroll position (stay-on-look, #94). A reload or deep link into a look makes Back go to Home For you at the top, with no error or empty state. A lane trail survives opening a look and Back, and clears when leaving the lane (ET6) *(amended 2026-10-11, #94)*
- Browser or hardware Back leaves the lane and returns to the same look and position; “Back one step” removes only the last refinement *(amended 2026-10-11, #93)*
- Guest-safe; Save/Follow still gate

### Session memory *(amended 2026-10-11, #91)*
- A session is one tab or app session and resets after 30 minutes idle (Q12)
- After 2 or more Echo activations the session bias is a silent tiebreak applied last, after Fresh first (FF1) and House-item limits (P6) and Show less (ST4) *Amended 2026-12-23 (user), Echo page redesign: session bias retired for Echo.*
- It never adds a slot or reorders what is already on screen or behind Back (Q22)
- No visible strip or chip (the “More like” mood strip was dropped by the user) *Amended 2027-01-01 (user), Search + Tags:* Moods are removed; no mood strip or mood chips return.

### Editorial beats
- Every ~5–7 For you looks: one beat plate with curator one-liner; silently reweights next cards
- Time-aware when useful — never as a chip row
- Cold start: gentle opener beat, not mood picker wall *Amended 2027-01-01 (user), Search + Tags:* Moods are removed; no mood picker or mood wall.

### Creator
- ~~Tap creator in A′ → short creator run (2–3 snaps) then dissolve into For you~~ → **Superseded — Amended 2026-12-09 (user):** tapping the creator anywhere, including the Home/For You lead kicker (A′), opens their `/@username` profile. There is no creator run.
- No avatar rail on default Home

### Chrome
- Tabs: Looks · Create · You only *(amended 2026-10-02: **Looks · Houses · Create · You**; three items when Admin switches Houses off)*
- All styles = deep escape (You / overflow), not Home peer
- Shop is the one primary; Echo is the ghost hangtag; More like this is the engine and the lane kicker only *(amended 2026-10-11, #90, #92)* *Amended 2026-12-23 (user), Echo page redesign: 'lane kicker' reads 'page kicker'.*

### Skins
- Phone: full-bleed + tab/safe area
- Desktop redesign later

## Out of scope this board
Look Shop dock, Create, You session, Houses
