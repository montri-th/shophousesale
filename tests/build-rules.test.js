/**
 * The builder's own rules (scripts/build-data.py), asked in Python: which text is an amount, how many units a price is for, which
 * evidence dates a row, and what a recorded point is. Skipped where Python or the two libraries of the builder are not installed; the data contract
 * (tests/data.test.js) checks what was built in any case.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {ROOT} from './helpers.js';

const ASK = `
import importlib.util, json, sys
spec = importlib.util.spec_from_file_location('build_data', sys.argv[1]); b = importlib.util.module_from_spec(spec); sys.dont_write_bytecode = True; spec.loader.exec_module(b)
cfg, words = b.CONFIG, {w.lower() for w in b.CONFIG['notStated']}
q = json.loads(sys.stdin.read())
print(json.dumps({
  'amounts': [list(b.amount_of(v, words)) for v in q['amounts']],
  'units': [list(b.price_units(*u, cfg['unitsBasis'], cfg['unitFrontageM'])) for u in q['units']],
  'dates': [list(b.evidence_of(*d)) for d in q['dates']],
  'since': [b.year_before(d, 12) for d in q['since']],
  'points': [list(b.point_rule(*p, cfg['point'])) for p in q['points']],
  'decimals': [b.decimals_of(v) for v in q['decimals']],
}))`;
const ask = q => {
  const r = spawnSync('python3', ['-I', '-c', ASK, join(ROOT, 'scripts/build-data.py')], {input: JSON.stringify({amounts: [], units: [], dates: [], since: [], points: [], decimals: [], ...q}), encoding: 'utf8'});
  if (r.error || /ModuleNotFoundError/.test(r.stderr)) return null;
  assert.equal(r.status, 0, r.stderr);
  return JSON.parse(r.stdout);
};
const here = ask({}) !== null, opts = here ? {} : {skip: 'python3 with openpyxl and shapely is not installed here'};

test('an amount kept as text is read only when the whole cell is one number; a word is never turned into one', opts, () => {
  const cells = [[3590000, 3590000, true], ['3,590,000', 3590000, true], [' 12000 บาท ', 12000, true], ['฿12,000', 12000, true], ['', null, true], [null, null, true], ['unknown', null, true], ['ไม่ระบุ', null, true],
    ['3.59 ล้าน', null, false], ['12000-15000', null, false], ['3,59,000', null, false], ['2 คูหา 7,000,000', null, false]];
  assert.deepEqual(ask({amounts: cells.map(c => c[0])}).amounts, cells.map(c => [c[1], c[2]]));
});

test('units of a price: the sheet’s own number, else the units stated, else the frontage ÷ 4 m; “unknown” and nothing stay unknown', opts, () => {
  const cases = [ // [units_for_price, units_basis, units, frontage] → [units, basis]
    [[2, 'stated', 2, null], [2, 'stated']], [[3, 'photo_count', null, null], [3, 'photo_count']], [[1, 'frontage_4m', 1, 5], [1, 'frontage_4m']],
    [[null, 'unknown', null, 4], [null, '']], [[null, '', 2, 8], [2, 'stated']], [[null, '', null, 8], [2, 'frontage_4m']], [[null, '', null, 10], [3, 'frontage_4m']],
    [[null, '', null, 1.5], [1, 'frontage_4m']], [[null, '', null, null], [null, '']]];
  assert.deepEqual(ask({units: cases.map(c => c[0])}).units, cases.map(c => c[1]));
});

test('the date of a row: its newest dated evidence; without one the page seen open; a sign without an image month, the day it was checked', opts, () => {
  const cases = [ // [listed, updated, image month, checked, listing_status, seen in street imagery] → [date, basis]
    [['2026-09-23', '', '', '2026-12-18', 'available', false], ['2026-09-23', 'listed']],
    [['2024-10-11', '2026-01-06', '', '2026-12-18', 'older', false], ['2026-01-06', 'updated']],
    [['', '', '2026-07', '2026-12-19', 'open_undated', true], ['2026-07', 'sv_image']],
    [['', '', '', '2026-12-18', 'open_undated', false], ['2026-12-18', 'page_live']],
    [['', '', '', '2026-12-19', 'open_undated', true], ['2026-12-19', 'checked']],
    [['', '', '', '2026-12-19', 'older', false], ['2026-12-19', 'checked']],
    [['', '', '', '', 'open_undated', false], ['', '']]];
  assert.deepEqual(ask({dates: cases.map(c => c[0])}).dates, cases.map(c => c[1]));
  assert.deepEqual(ask({since: ['2026-12-25', '2028-02-29']}).since, ['2025-12-25', '2027-02-28']);
});

test('what a recorded point is: the listing’s pin, a point still to be verified — by what it marks — or an area’s reference; a pair without a rule is none of them', opts, () => {
  const cases = [ // [coord_basis, coord_source] → [kind, what]
    [['pin', 'listing_map'], ['pin', 'listing_map']], [['pin', 'desk_check'], ['pin', 'team_check']], [['pin', 'street_view'], ['unverified', 'camera']], [['approx_road', 'street_view'], ['unverified', 'camera']],
    [['approx_road', 'desk_check'], ['unverified', 'road']], [['approx_road', 'listing_text'], ['unverified', 'named_road']], [['approx_landmark', 'listing_text'], ['unverified', 'landmark']], [['approx_landmark', 'listing_map'], ['unverified', 'landmark']],
    [['approx_area', 'listing_text'], ['reference', '']], [['pin', 'listing_text'], ['', '']], [['', ''], ['', '']]];
  assert.deepEqual(ask({points: cases.map(c => c[0])}).points, cases.map(c => c[1]));
});

test('a coordinate written with three decimals or fewer is good to about 100 m: the build calls such a point approximate', opts, () => {
  assert.deepEqual(ask({decimals: [13.746, 13.7466, 100.5, 15, 104.8564, 16.432201]}).decimals, [3, 4, 1, 0, 4, 6]);
});
