# Look detail + pin → Shop — product acceptance

> **Amendment 2026-12-23 (user): Echo page redesign.** The inline Home `#echo:` ghost lane, the `?echo=1` expanding Look-detail lane, the 4 refine chips (Darker / Lighter / More tailored / More relaxed), the Echo trail and the `feedEchoTrail` admin switch are **retired**. Echo now opens a dedicated editorial page `/echo/$lookId`: a compact anchor bar with a small 3:4 source thumbnail (48×64 phone, 56×75 tablet/desktop), square 44px r12 `< Back`, Playfair title, a plain "Why these" line and a `View look` ghost button; **zero filter/refine chips**, no sort, no `tone` param; an editorial grid of 2 cols (390) / 3 (834, 1194) / 4 (1440, 1280px max) with the **Save hangtag only** (no Follow, no prices, no Echo, no Style cards or modules); honest sparse ("Two echoes so far") and empty ("Few looks like this yet": primary `Explore [House]` + ghost `Back to Looks`) states. Results come from a deterministic server-side similarity score (same piece/Style, brand + category, same House, shared moods, creator tie-break only) with a **12-point floor**, max 3 per creator, and **no silent For you fallback**. Native browser Back/Forward/reload/deep link work on the page (#94). Legacy `#echo:` / `?echo=1` URLs redirect to `/echo/$lookId`. The Echo hangtag itself is unchanged (ET8: lead look only, same icon and label, not sticky). Where a line below mentions the Echo lane, chips or trail, read it per this amendment.

Phone first. Echo Home locked. Creative lead: **Pin spotlight**.  
Shop primary: **Shop** (user + Principal product 2026-09-25).  
**No prices anywhere** on Look+Shop (steering 2026-09-25).

## Must-keep
1. Guest opens look — full-bleed hero; browse pins + shop, no auth
2. One primary CTA: **Shop** (single surface; visual match to plate / pin — NOT cheapest)
3. Pins on plate; tap → **spotlight** piece (focus + match-ranked offers + Shop for that pin); secondary quiet **Shop whole look** in dock
   - **Multi-photo gallery, Amended 2026-12-22 (user), Multi-Photo Looks v1:** a look holds up to 6 photos. Pins live on **Slide 1 (Cover) only**; Slides 2–6 have no pins. Shop (dock / sheet / panel) stays reachable on every slide. On Slides 2–6, tapping a piece row or thumbnail jumps to Slide 1 and spotlights that pin; tapping the **Shop** CTA opens the shop link directly in 1 tap (no slide jump).
   - **Phone (<768), Amended 2026-10-16 (user), breakpoint amended 2026-10-19 (user):** no dock and no "N pieces" line. The look detail follows RESPONSIVE-PATTERN "Phone look-detail band v2", where band **Shop** opens the Shop sheet. **Shop whole look is hidden by default.** The Admin setting **"Show Shop whole look on phone"** (default off, operators only) turns it on. When on, it appears **only in the phone Shop sheet footer** as a quiet ghost or text action. It is never a second primary and never in the band. Tablet and desktop are unchanged (quiet Shop whole look in the dock/sheet/panel as before). *Amended 2026-10-19 (user): "phone" for this rule means **<768**, not <600 (same as the G3 phone breakpoint); 600–767 follows the phone rule.*
4. Save / Follow → account sheet only; cancel → same look
5. Stay-on-look: Echo / MLT reweights next; current look stays (#94). Back returns to the same look and scroll position; a reload or deep link into a look makes Back go to Home For you at the top, with no error or empty state *(amended 2026-10-11, #94)*
6. Back → prior Home (For you or Echo lane) *Amended 2026-12-23 (user), Echo page redesign: read 'For you or the Echo page'.*
7. Share light: native sheet + copy link *Amended 2026-12-25 (user), Story-ready 9:16 Share Cards: Share may also offer a **Story card** export, a preview of a 1080×1920 PNG with Share image / Save image and Copy link, alongside native share + copy link.*

## Shop (locked)
- Pin spotlight primary: `Shop` for focused pin’s best visual match
- Dock, no pin focused: `Shop` for look’s best overall match
- Ranking: visual fidelity to plate (and pin crop when spotlighted)
- **No prices** on CTA, caption, or dock rows — rows = name + retailer only
- Caption: pieces count OK without $
- Tertiary: `Shop whole look` — ghost/text only; no price line; one destination per tap; no multi-window spray as hero
- Do **not** board Closest · Cheapest sort on this board; default sort = likeness

## Kill list
Mood pills / All styles on look detail · creator circle rail · Rank/Houses/Create · dual primary Shop · multi-window shop-all as primary · peek strip on look detail · count noise · **price-led primary / “cheapest” as hero CTA** · **any $ / from $X on Look+Shop** *Amended 2027-01-01 (user), Search + Tags:* Mood pills stay banned; moods are removed on web and native.

## Pin spotlight
*v2 (2026-10-02):* a pin linked to a Style shows Style name + House name (small) + ghost **View Style** → Style detail. Retailer Shop is unchanged when present. It falls back to a plain pin if the House is Disabled or Houses is switched off. There is no look-level House attribution (kicker creator-only).
Idle: numbered pins per **pin spec v1** (28px white dot, 44px hit area, #111 Figtree 700 12px number; selected = #111 fill with a white number, a 2px white ring and a 6px halo; focus ring; no pulse; PIN-CROP-ACCEPTANCE P1–P16, user locked 2026-10-12). Tap: soft vignette + piece card over look; swipe pins in spotlight. Echo from detail expands the lane in place below the photo (no peel from the edge, no rail) *(amended 2026-10-12, chips redesign)*; label **Echo** (MLT = engine). Beat copy under caption if arrived from beat — disposable.

## Shop dock
Primary: Shop. List pins/offers as name + retailer. Guest: full dock. No sign-in-to-shop.
Tab bar: the phone look detail keeps the 4-tab bar (Looks · Houses · Create · You; three when Houses is off), while Create pin steps 3 / 3b / 4 hide it *(amended 2026-10-11, housekeeping)*.
Echo is a ghost hangtag in the Save · Echo · Share row; Shop is the one primary *(amended 2026-10-11, #92)*.

## Frames
1 Idle · 2 Pin spotlight · 3 Shop dock · 4 Echo lane from detail (expands below the photo) · 5 Share light · 6 Gallery slide (no pins) *Amended 2026-12-22 (user), Multi-Photo Looks v1*: up to 6 photos total; Slides 2–6 show unobstructed detail / back / texture shots with zero pins; feed and grids stay single-cover. *Amended 2026-12-23 (user), Echo page redesign: frame 4 becomes 'Echo opens /echo/$lookId' (no inline lane).*

## Out
Create, You, Houses, Rank, desktop (later), auth beyond Save/Follow gate


## Spacing / principles (look detail)
- Space scale 4/8/12/16/24/32/48 only
- Outer radius = inner + padding
- 44px tap targets; piece card and Shop clear tab/safe area
- Scarce chrome; look is hero; one primary Shop


## Product clear (2026-09-25)
**PASS WITH GAPS** — soft gap Bookmark→Save scrubbed. Type: Playfair Display + Figtree. *(stale “Awaiting user lock” line removed 2026-10-11, housekeeping; see USER LOCKED block below)*


## USER LOCKED (2026-09-25)
Phone Look + pin → Shop locked. Soft gaps closed (Save label, Playfair, custom icons). Next board: Create / edit.

## Amendment 2026-10-16 · Shop whole look on phone (user)
- **Phone = <768** *(Amended 2026-10-19 (user); was <600)*. **Default: OFF on phone.** No "Shop whole look" appears in the look-detail band (band v2) or in the default phone Shop sheet. Removed from Look/3 `1522b49a` v13, Look/3b `53caf853` v3, LD05 Phone `feeef37a` v2.
- **Admin setting "Show Shop whole look on phone"** (default Off). When it is On, the phone Shop sheet gets one quiet secondary action in the **sheet footer only**: "Shop whole look · N pieces", a 44px ghost (radius 12, 1px #E0E0E0, ink #111). It is the same height and radius as Shop and differs only in color. It is never a second primary and never sits in the band. The footer sits above the tab bar, which carries the safe-area/home-indicator inset. Frame: `8cc28305` v1.
- Tablet and desktop shop surfaces are unchanged.
