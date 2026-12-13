# Looktag visual suite: FAILED

Tests: 773 | passed 376 | known issues (expected failures) 361 | new failures 32 | fixed known issues (unexpected passes) 4 | flaky 0 | skipped 0

## New drift: these break a design rule and are not in the known-issues map (41)
- [colour] Home / Looks @ desktop-1440: off-palette colour #ececec used as background-color on 1 element(s), e.g. div.wide-beat
- [colour] Home / Looks @ tablet-834: off-palette colour #ececec used as background-color on 1 element(s), e.g. div.wide-beat
- [colour] Home / Looks @ desktop-1194: off-palette colour #ececec used as background-color on 1 element(s), e.g. div.wide-beat
- [spacing-scale] Home / Looks @ phone-390: off-scale spacing 14.4px (paddingRight, paddingLeft) on 2 element(s), e.g. div.style-frame-copy
- [spacing-scale] Home / Looks @ desktop-1194: off-scale spacing 14.4px (paddingRight, paddingLeft) on 2 element(s), e.g. div.style-frame-copy
- [spacing-scale] Home / Looks @ tablet-834: off-scale spacing 14.4px (paddingRight, paddingLeft) on 2 element(s), e.g. div.style-frame-copy
- [spacing-scale] Home / Looks @ desktop-1440: off-scale spacing 14.4px (paddingRight, paddingLeft) on 2 element(s), e.g. div.style-frame-copy
- [colour] Houses (flag off) @ phone-390: off-palette colour #d4d4d4 used as background-color on 15 element(s), e.g. div.img-slot.img-slot-fill
- [spacing-scale] Houses (flag off) @ phone-390: off-scale spacing 9.6px (marginBottom) on 1 element(s), e.g. p.house-drop-house
- [spacing-scale] Houses (flag off) @ phone-390: off-scale spacing 40px (paddingTop) on 15 element(s), e.g. div.house-card-caption
- [page-top] Houses (flag off) @ tablet-834: first line sits 35px below the app bar, expected 32
- [page-top] Houses (flag off) @ desktop-1440: first line sits 39px below the app bar, expected 32
- [page-top] Houses (flag off) @ desktop-1194: first line sits 39px below the app bar, expected 32
- [footer-gap] House apply (flag off) @ phone-390: the footer links start -192.3px below the last content (div.ops-stage), expected 24
- [footer-gap] Houses (flag off) @ tablet-834: the footer links start 56px below the last content (section.mb-8), expected 48
- [grid-gap] Houses (flag off) @ desktop-1440: look grid div.house-index-grid has a 16px column gap, expected 24
- [grid-gap] Houses (flag off) @ desktop-1440: look grid div.house-index-grid has a 16px row gap, expected 24
- [grid-gap] Houses (flag off) @ desktop-1194: look grid div.house-index-grid has a 16px column gap, expected 24
- [grid-gap] Houses (flag off) @ desktop-1194: look grid div.house-index-grid has a 16px row gap, expected 24
- [colour] House apply (flag off) @ phone-390: off-palette colour #e4e4e4 used as border-color on 15 element(s), e.g. a.ops-name-row
- [colour] Houses (flag off) @ tablet-834: off-palette colour #d4d4d4 used as background-color on 15 element(s), e.g. div.img-slot.img-slot-fill
- [colour] Houses (flag off) @ desktop-1440: off-palette colour #d4d4d4 used as background-color on 15 element(s), e.g. div.img-slot.img-slot-fill
- [colour] Houses (flag off) @ desktop-1194: off-palette colour #d4d4d4 used as background-color on 15 element(s), e.g. div.img-slot.img-slot-fill
- [spacing-scale] Houses (flag off) @ tablet-834: off-scale spacing 9.6px (marginBottom) on 1 element(s), e.g. p.house-drop-house
- [spacing-scale] Houses (flag off) @ tablet-834: off-scale spacing 40px (paddingTop) on 15 element(s), e.g. div.house-card-caption
- [spacing-scale] Houses (flag off) @ desktop-1440: off-scale spacing 9.6px (marginBottom) on 1 element(s), e.g. p.house-drop-house
- [spacing-scale] Houses (flag off) @ desktop-1440: off-scale spacing 40px (paddingTop) on 15 element(s), e.g. div.house-card-caption
- [spacing-scale] Houses (flag off) @ desktop-1194: off-scale spacing 9.6px (marginBottom) on 1 element(s), e.g. p.house-drop-house
- [spacing-scale] Houses (flag off) @ desktop-1194: off-scale spacing 40px (paddingTop) on 15 element(s), e.g. div.house-card-caption
- [gutter] House apply (flag off) @ tablet-834: content starts 161px from the left edge, expected 137
- [gutter] House apply (flag off) @ tablet-834: content ends 161px from the right edge, expected 137
- [gutter] House apply (flag off) @ desktop-1440: content starts 464px from the left edge, expected 440
- [gutter] House apply (flag off) @ desktop-1440: content ends 464px from the right edge, expected 440
- [gutter] House apply (flag off) @ desktop-1194: content starts 341px from the left edge, expected 317
- [gutter] House apply (flag off) @ desktop-1194: content ends 341px from the right edge, expected 317
- [page-top] House apply (flag off) @ tablet-834: first line sits -60px below the app bar, expected 32
- [page-top] House apply (flag off) @ desktop-1440: first line sits 0px below the app bar, expected 32
- [page-top] House apply (flag off) @ desktop-1194: first line sits 0px below the app bar, expected 32
- [colour] House apply (flag off) @ tablet-834: off-palette colour #e4e4e4 used as border-color on 15 element(s), e.g. a.ops-name-row
- [colour] House apply (flag off) @ desktop-1440: off-palette colour #e4e4e4 used as border-color on 15 element(s), e.g. a.ops-name-row
- [colour] House apply (flag off) @ desktop-1194: off-palette colour #e4e4e4 used as border-color on 15 element(s), e.g. a.ops-name-row

## Fixed: retire these known-issue entries (4)
- C01 no longer reproduces on Sign-in sheet @ phone-390 (colour). Delete or narrow that entry in e2e/visual/known-issues.ts.
- C01 no longer reproduces on Sign-in sheet @ tablet-834 (colour). Delete or narrow that entry in e2e/visual/known-issues.ts.
- C01 no longer reproduces on Sign-in sheet @ desktop-1194 (colour). Delete or narrow that entry in e2e/visual/known-issues.ts.
- C01 no longer reproduces on Sign-in sheet @ desktop-1440 (colour). Delete or narrow that entry in e2e/visual/known-issues.ts.

## Known issues still present: 28 IDs across 361 tests (647 individual violations)
- C01: 69 test(s)
- K01: 56 test(s)
- K02: 4 test(s)
- K03: 4 test(s)
- K04: 4 test(s)
- K05: 5 test(s)
- K06: 4 test(s)
- R01: 16 test(s)
- S01: 62 test(s)
- T01: 6 test(s)
- V01: 24 test(s)
- V02: 1 test(s)
- V03: 7 test(s)
- V04: 80 test(s)
- V05: 1 test(s)
- V06: 1 test(s)
- V07: 9 test(s)
- V08: 6 test(s)
- V09: 8 test(s)
- V10: 12 test(s)
- V11: 4 test(s)
- V12: 3 test(s)
- V13: 2 test(s)
- V14: 28 test(s)
- V15: 1 test(s)
- V16: 4 test(s)
- V17: 15 test(s)
- V18: 1 test(s)

