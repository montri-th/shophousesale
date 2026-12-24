# CityMETER Shophouse for Sale 0.1.1 — verification

**Release 0.1.1 (2026-12-25, cache tag `20261225-r2`):** citymeter-shell 0.7.8 (25 files; the picker lists 47 demos). `npm test`: 211 pass, 0 fail. The data files are those of release 0.1.0; everything below was recorded for that release unless it says otherwise.

Release 0.1.0 (cache tag `?v=20261225-r1`), the first release of this demo: the code of CityMETER · Office
(montri-th/office @610f14a) carried to shophouse listings with the demo hub's recipe; citymeter-shell 0.7.7.
Results are from 2026-12-25 (Asia/Bangkok), on the generated tree before any commit. Local results are not proof of a
live release: section 6 stays empty until the page is published.

## 1. Data build

- Master: CityMETER Shophouse for Sale Thailand — Research Master 2026-12-19 (`research.TH.shophouse_for_sale`), tabs `01_LISTINGS` and `02_SOURCES`, one xlsx export kept outside
  the repository: SHA-256 `5540d91e94398519b75a76a487f6e0e4c258e04dd312daa6df713e7f7efbf2f9`, 122,681 bytes, read 2026-12-24.
- Rows: the register holds 36 listings (3 pass the sheet's count rule, `dataset_status = verified`) ·
  2 from 1 source site(s) the sheet records as not allowing outside use are not written at all (0 of them pass) ·
  34 rows in `data/listings.json` · 0 duplicate(s) shown under the listing repeated, in no total.
- The two numbers of the headline: **34 listings in the research register · 3 pass the sheet's count rule** ·
  31 wait for a check (street_sign 12 · needs_check 19).
- Places: 10 provinces, 11 districts; every row names its district (0 at province only). The builder stops
  on a row without a province: this export has none.
- Points (34 rows): the listing's own pin 7 (listing's map 6, research team's check 1) ·
  position not verified 12 (camera of the street image 12, road level 0) · no point 15.
  No point lies outside its row's province; no area-level reference point is in the export.
- Asking amounts: 21 of 34 listings (3 among those that pass).
- Links: 14 portal pages published; 8 held (the address of the page carries the listing's own words, or cannot be read): the
  site is named without a link. No link into street imagery.
- Rights: built with `--facts-for yes,unclear` at the owner's request (`meta.rights.override` = true, wording
  `override`). The sheet records the source right of the rows shown as: unclear 34. Never a
  permission a source gave.
- The master's own conditions before a public demo (its tab `00_README`): the right to publish checked against 02_SOURCES.
  Where this release stands: 34 of the 34 rows shown come from sources not checked yet.
  **Not met**: the page shows every listing at the owner's request, and the sheet's line stands as written.
- For the research sheet (`data/build-report.json` `checks`; nothing is patched in `data/`):
  - `link.listing_words`: 8 — SFS-TH-warin-001, SFS-TH-yala-001, SFS-TH-surin-001, SFS-TH-surin-002, SFS-TH-surin-003 …
  - `roadNotPublished`: 1 — SFS-TH-roiet-204
  - `sharedPoint`: 1 — SFS-TH-ubon-204 + SFS-TH-ubon-205

## 2. Tests, checker and colour parity

- `npm test`: **204 pass, 0 fail** (204 tests: the data contract and the show-all rule, rights and privacy of every row,
  points and their cue, views in Thai and English, the first finding, the area context, release consistency, publication
  hygiene, and the tests the demo kind carries — camera, massing, building join, map style, shell).
- `node <hub>/scripts/check-new-demo.mjs . --family <another demo>`: all 10 checks pass.

```
PASS files        14 files
PASS shell        24 files of citymeter-shell 0.7.7
PASS discovery    robots noindex, nofollow
PASS languages    citymeter:languages = th en
PASS versions     versions {"package":"0.1.0","designIntent":"0.1.0","brief":"0.1.0"} · cache tags in index.html 20261225-r1 · releaseTag 20261225-r1 · delivery.cacheTag ?v=20261225-r1
PASS identity     citymeter-shophouse-sale · Shophouse for Sale · https://montri-th.github.io/shophousesale/ · citymeter-shophousesale-theme
PASS trend        uses ./shell/trend.js · own files 0 · context sets population
PASS trend-files  no file of its own
PASS hygiene      no spreadsheet, no private id
PASS budget       106 files on the portal · budget 250 · assets/js/vendor/ and root .css count twice
```

- `node scripts/check-lds-parity.mjs --lds <LDS 0.9.7 file>` against the file with SHA-256 `d3085cbc0a50195f1cbf0c77b1d77c0d19b84364daf2948eb367348d65432d96`:
  **130 ok, 0 failed** (`count` and `price` LUTs, anchors, scale versions, `dataState`, series fills, theme tokens, cue order).

## 3. Privacy checks from outside the tree

A script kept outside the repository read the public master export and every file of this tree, and found:

- none of the 4 telephone-like strings the master holds (as written, and as bare digits);
- none of the 2 ids of rows whose source allows no outside use, and none of the 2 names and hosts of
  their sites; the rows of the file are exactly the 34 rows of the master whose source may be shown;
- no text of a column the method never publishes (titles, addresses, notes, reasons, terms: 119 cells looked for, also inside
  the decoded links);
- nothing in a data row that reads as a telephone number, an e-mail address, a LINE id or a social account.

The research team's private contact files were not opened. `tests/data.test.js` repeats the pattern checks on every run.

## 4. Local render (before publication)

Playwright + headless Chrome + MapLibre GL JS 5.6.2 in the build container, this tree served beside CityMETER ·
Administrative Area. The page asked for 3 outside hosts (s3.amazonaws.com, tiles.openfreemap.org, unpkg.com): each was answered inside the harness
(the MapLibre bytes of the npm package, an empty basemap, a flat terrain tile) and nothing else could leave the machine.
So these frames check layout, copy and data — **not** the basemap, the 3D buildings or the building a pin is joined to.

| view | what | size · theme · language | ready (ms) | console errors | failed local requests | i18n missing |
|---|---|---|---|---|---|---|
| `th-desktop-light` | first screen | 1440 × 900 · light · th | 3,067 | 0 | 0 | 0 |
| `en-desktop-dark` | first screen | 1440 × 900 · dark · en | 2,588 | 0 | 0 | 0 |
| `th-phone-light` | first screen | 393 × 740 · light · th | 2,616 | 0 | 0 | 0 |
| `en-phone-dark` | first screen | 393 × 740 · dark · en | 914 | 0 | 0 | 0 |
| `x-th-area` | a district | 1440 × 900 · light · th | 1,433 | 0 | 0 | 0 |
| `x-en-area` | a district | 1440 × 900 · light · en | 1,449 | 0 | 0 | 0 |
| `x-th-listing` | a listing with its own pin | 1440 × 900 · light · th | 1,666 | 0 | 0 | 0 |
| `x-en-listing` | a listing with its own pin | 1440 × 900 · dark · en | 1,280 | 0 | 0 | 0 |
| `x-th-listed` | filter: passes the count rule | 1440 × 900 · light · th | 791 | 0 | 0 | 0 |
| `x-th-review` | filter: waits for a check | 1440 × 900 · dark · th | 822 | 0 | 0 | 0 |
| `x-en-review-phone` | filter: waits for a check, sheet open | 393 × 740 · light · en | 783 | 0 | 0 | 0 |
| `x-th-unverified` | a listing whose position is not verified | 1440 × 900 · light · th | 936 | 0 | 0 | 0 |
| `x-en-unverified-phone` | a listing whose position is not verified, sheet open | 393 × 740 · light · en | 971 | 0 | 0 | 0 |
| `x-th-nopoint` | a listing without a point | 1440 × 900 · light · th | 1,153 | 0 | 0 | 0 |
| `x-th-all-areas` | every area in focus | 1440 × 900 · light · th | 1,800 | 0 | 0 | 0 |
| `x-en-price` | the asking-amount measure | 1440 × 900 · light · en | 1,763 | 0 | 0 | 0 |
| `x-th-phone-area-full` | a district, sheet open | 393 × 740 · light · th | 3,134 | 0 | 0 | 0 |
| `x-th-table` | the table | 1440 × 900 · light · th | 867 | 0 | 0 | 0 |
| `x-en-chart` | the comparison chart | 1440 × 900 · light · en | 1,439 | 0 | 0 | 0 |
| `x-th-chart` | the comparison chart | 1440 × 900 · dark · th | 1,388 | 0 | 0 | 0 |
| `x-en-chart-phone` | the comparison chart | 393 × 740 · light · en | 1,240 | 0 | 0 | 0 |
| `x-th-phone-sheet` | first screen, sheet open | 393 × 740 · light · th | 2,001 | 0 | 0 | 0 |
| `x-en-phone-listing` | a listing with its own pin | 393 × 740 · dark · en | 2,521 | 0 | 0 | 0 |
| `x-th-province` | a province | 1440 × 900 · dark · th | 3,652 | 0 | 0 | 0 |
| `x-en-help` | the help dialog | 1440 × 900 · light · en | 3,169 | 0 | 0 | 0 |

- 25 views, all ready (slowest 3,652 ms: `x-th-province`), no page error, no failed local request, no horizontal overflow,
  no clipped text, no text under 12 px, `window.__citymeterI18n.missing` empty on every English view.
- First screen, Thai: “34 รายการในทะเบียนวิจัย · 3 ผ่านเกณฑ์นับของชีต · 31 รอตรวจ 7 จาก 34 อยู่ใน อำเภอเมืองอุบลราชธานี อุบลราชธานี”.
- First screen, English: “34 listings in the research register · 3 pass the sheet’s count rule · 31 wait for a check 7 of 34 are in Mueang Ubon Ratchathani, Ubon Ratchathani”.
- Every view was looked at as an image — the four required views (Thai desktop light, English desktop dark, Thai 393 px
  light, English 393 px dark) at full size, the others at full size or on contact sheets: the headline gives both numbers,
  every listing carries its status, a position the sheet has not verified is the hollow mark with its label in the legend
  and in the listing, and the area's context (people in the civil register) shows for the
  country, a province and a district.
- Names that stay in Thai on the English page: road names, as the research sheet writes them (1 seen in these views).

## 5. Not verified

- The live page: nothing is published. `npm run handoff:manifest` and `npm run verify:live` were not run.
- The basemap, the 3D city, terrain and the join of a pin to an OpenStreetMap building: the tile hosts are not reachable
  in the build container (section 4).
- A real phone, touch gestures, Safari and Firefox; a keyboard-only walk and a screen-reader pass of this release.
- The area's context on the live site: here it was read from a local copy of CityMETER · Administrative Area.
- The listings themselves: no listing page and no street image was opened for this build; statuses, amounts and points are
  the research sheet's, as read on 2026-12-24.
- The right to publish from each source: the research sheet has not checked it (section 1).
- The family menu and the hub: this demo is not in the list of demos of citymeter-shell 0.7.7 (`js/shell/datasets.js`), so no other
  demo's menu leads here yet; the hub page was not opened.

## 6. Live release

Not published.
