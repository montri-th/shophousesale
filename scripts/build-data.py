#!/usr/bin/env python3
"""CityMETER · Shophouse for Sale — the demo's data, built from the research master and the family's area frames.

    python3 -I scripts/build-data.py --master <xlsx export of the research master> --master-sha256 <sha256> \
        --read-on YYYY-MM-DD --family <checkout of montri-th/office> --family-commit <its commit> [--out data] \
        [--facts-for yes,unclear] [--street-view-links] [--slug-links] [--interim]

The master (CityMETER Shophouse for Sale Thailand — Research Master 2026-12-19, registry research.TH.shophouse_for_sale) stays outside the repository; the build stops when the export's
SHA-256 is not the one given. What the builder reads from the master is declared in scripts/dataset.json, never in code.

ONE ROW = one listing of the tab 01_LISTINGS: an advertisement seen on a listing site, or a sign seen on a building in
street imagery, on the day the research team checked it. Never a building, a unit, a vacancy or a transaction. Rows of
other tabs (review queue, staging tabs) are not listings of the dataset and are not read. Of the tab 17_SV_VIEW only the
camera's point and heading are read (see CAMERA).

PRICE PER UNIT (`unitAsk`): the asking amount ÷ the number of units (คูหา) it is asked for, so that listings and areas can
be compared. `priceUnits` and `unitsBasis` say how many and how known:
  stated       the sheet's units_for_price, or the units the listing states;
  photo_count  the research team counted the bays in a photograph of the building (the sheet's units_for_price only);
  frontage_4m  the listing states no units: its frontage ÷ 4 m, rounded to a whole number, at least 1 (the sheet's rule);
  (none)       neither is recorded: the row keeps its whole amount and carries no price per unit — one unit is never assumed.
The number may be a fraction when the listing states one (a unit and a half): it is kept as stated, never rounded.
The sheet's own columns win when the export has them (units_for_price, units_basis, price_per_unit_thb); a missing column or
an empty cell is derived by the same rule. The build stops when its price per unit and the sheet's differ by more than 1 baht,
or when the sheet has a price per unit and no amount to check it with; it names every such row.

AN AMOUNT KEPT AS TEXT is read only when the whole cell is one number (“3,590,000”, “12000 บาท”); the sheet's words for “not
stated” (config `notStated`) are no amount; any other text stops the build — a number is never guessed out of words. Every
row whose amount cell holds a word is listed in the build report (checks.amountNotANumber…).

EVIDENCE DATE (`date`, `dateBasis`): the newest dated evidence of the row — `listed` · `updated` · `sv_image` (the month of
the street image that shows the sign) — else `page_live` (no date on the page; it was open on the day it was checked), else
`checked` (the day the team saw it: a sign whose image month is not recorded, or a row the sheet calls older without a date).
`group` reads it: `fresh` within 12 months of the day the sheet was read · `live` no dated evidence · `older` beyond 12
months, or older in the sheet. The sheet's own listing_status stays in `status`.

CAMERA (`cam`, `hd`): where the street camera stood and the compass heading it was turned to, for a row whose view shows the
sign or the building. The page casts a ray from it to find the building (js/listing-building.js). `signNotFound` marks a row
whose sign the team looked for again and did not find (sign_seen = no): it is tied to no building. Nothing else of that tab
is published: no image id, no link, no note.

WHAT THE PAGE SHOWS (at the owner's request, 2026-12-24): every listing of the register that has a province and whose
source may be shown — the listings that pass the master's count rule and the listings that still wait for a check —
each with its status as the master states it. Nothing is hidden only because the sheet has not finished checking it.

THE MASTER'S COUNT RULE: `dataset_status = verified` — the listing passed the dataset gates of the master's README on
the evidence (property type, page still showing, position at street level or better, asking amount, its own page).
A row carries `cohort`:
  listed   it passes the count rule (and is the one its duplicate group counts);
  review   it waits, with one reason read from the master's own columns, first match: `duplicate` (the master's
           dup_group names another row of this file as the same building) · `older` (listing_status older) ·
           `street_sign` (found_via street_view_sign) · `needs_check`.
A `duplicate` row carries `dupOf`, the id of the row that stands for its group (the first row of the group that passes
the count rule, else the first by id): it is shown under that row and is never added to a total — a building would be
counted twice.

PUBLICATION TIERS (the master's rights gate, 02_SOURCES.permission_status of the row's source, joined by source_id):
  facts     the facts the master records for the listing — type, floors, units, sizes, road, asking price or rent, the
            dates on the page, the recorded point — and its source link. The master's gate gives this tier to `yes`
            (rights.facts). `--facts-for` widens it to the statuses it names: an owner's decision, written to
            meta.rights.override — the master still records those sources as not checked, and the page says so.
  pointer   rights.pointer (`unclear`) when the facts tier is not widened: where the listing is counted (province,
            district), its status in the master, the day it was checked, the site and the link. Nothing the page says.
  withheld  rights.withheld (`no`: the terms of the site ask for permission first, or forbid collecting): the row is NOT
            WRITTEN — no id, no place, no date. Only the number of such rows is stated (meta.counts.withheld). The same holds,
            whatever the row's own source says, for a row whose link stands on the host of such a source, and for a row of a
            site whose terms nobody has read (rights.readColumn carries no day) or could open (rights.unreadableMark).
            `meta.refer` names those of the withheld sites that the sheet holds listings of and the config lists, with
            their front pages: the page sends its readers there and uses nothing of theirs.
Every row also carries `right`: what the master records for its source today (`yes` or `unclear`), whatever tier the
build gives it — so the page can say for each listing whether the sheet has checked its source. The sentence about
rights (meta.rights.th/en) and the limits follow the same record: `gate` (no widening), `override` (widened, and the
master records no source as publishable) or `overrideSome` (widened, and some sources are recorded publishable).

A ROW'S SOURCE is the one its source_id names. A row whose source_id is empty takes the source whose base_url has exactly the
host of the row's link, when every source of that host carries the same right; else its right is not recorded and the build
stops. `--interim` is for a test build while the sheet is still being filled: rows whose right is not recorded are left out
(only their number is stated) and a price per unit that has no amount to check it with is not used; meta.interim says so.

A LISTING WHOSE PAGE IS GONE (listing_status = the config's `removedStatus`) is not written: it is in no list, no price and no
count. Only the number of such rows is stated (meta.counts.removed).

A ROW WITHOUT A PROVINCE, or with a value the config has no rule for, stops the build: nothing is dropped silently.
`meta.asOf` is the day the master was read (`--read-on`); the build takes no date from the clock, so the same export
gives the same bytes.

NEVER PUBLISHED, whatever the tier: titles, descriptions, addresses and house numbers, notes, reasons, photographs,
names of people, agents or owners, telephone numbers, LINE ids, e-mail addresses. Every site whose listing is written is
named and linked (config `sites`: its name, host and front page); a site the config does not name stops the build. The link
of a listing's own page is published only when it is https, on the host the master gives for the source, with nothing in
its path that reads as a telephone number, a person, a social account or a house number — and, because a listing's own
words are never published, only when the address of the page carries none of them: a portal that writes the listing's
title into the address (Thai words, or a run of four words or more) gets its name without the link, unless
`--slug-links` is given (an owner's decision). A link into street imagery is left out unless `--street-view-links` is
given (the image shows the sign, and a sign carries a telephone number).

AREA = the province and district the master names for the listing, matched to the production codes by the exact
official Thai name inside the province (never a near spelling); a row whose district the master leaves empty or whose
name is not a district of its province is counted at its province only.

POINT = every point the master records for a facts-tier listing that lies in the row's province (2 km of tolerance at
a border), with what it is (config `point`):
  pin         the master records it at pin level from the listing's own map or from the research team's check;
  unverified  a point the master records but that is not the listing's pin: `road` (a point at road level from a map or the
              team's check), `camera` (the position of the street image that shows the sign — on the road, never the
              building; the camera of 17_SV_VIEW when that tab has one, since it is the view the sign was checked in),
              `named_road` (estimated from the road, lane or junction the listing names), `landmark` (estimated from a
              nearby place the listing names) or `coarse` (a pin or a camera written with three decimals or fewer, about
              100 m: config point.coarse). The camera is drawn with the “position not verified” cue until the page finds the
              building it faces. The others are approximate positions (“ตำแหน่งโดยประมาณ”): they say where to look and are
              tied to no building (meta.point.noBuilding).
A point at area level is the reference of an area, never the listing's own position: not drawn. A point outside the
row's province is not drawn and is reported. A row without a drawn point stays in its district's counts and lists.

Frames come from the family, never drawn here: the province outlines, the district index and the district outlines of
CityMETER · Office at the commit given; the copies written here carry no service address and no internal id.
"""
import argparse, fnmatch, hashlib, json, math, re, sys, urllib.parse
from collections import Counter, defaultdict
from datetime import date, datetime
from pathlib import Path

import openpyxl
from shapely.geometry import Point, shape

HERE = Path(__file__).resolve().parent
CONFIG = json.loads((HERE / 'dataset.json').read_text(encoding='utf-8'))
TH_BOX = (97.0, 5.3, 106.0, 20.8)
BORDER_TOLERANCE_DEG = 0.02

# What a published link must not carry in its path (decoded): a telephone number, a person, a social account.
PHONE = re.compile(r'(?<!\d)(?:\+?66[\s\-.]?|0)[689]\d[\s\-.]?\d{3}[\s\-.]?\d{4}(?!\d)|(?<!\d)0[2-7]\d?[\s\-.]\d{3}[\s\-.]?\d{3,4}(?!\d)')
PERSON = re.compile(r'(?:คุณ|นางสาว|น\.ส\.)\s?[ก-๙]{2,}|(?:^|[\s/_-])(?:นาย|นาง)\s[ก-๙]{2,}|\b(?:Khun|Mr|Mrs|Ms|Miss)\.?\s+[A-Z][a-z]+')
SOCIAL = re.compile(r'(?i)facebook|fb\.com|fb\.me|instagram|tiktok|line\.me|lin\.ee|wa\.me|messenger|t\.me/|@[a-z0-9._]{3,}')
EMAIL = re.compile(r'[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+\.[A-Za-z]{2,}')
SOCIAL_PAGE_ID = re.compile(r'/\d{12,}(?:/|$)')
# A house number inside one part of a path (a slash that was encoded), or the words that introduce one.
HOUSE = re.compile(r'(?<!\d)\d{1,4}/\d{1,4}(?!\d)|เลขที่|บ้านเลขที่')
PRIVATE_HOSTS = re.compile(r'(^|\.)(docs|drive|sheets)\.google\.com$|(^|\.)googleusercontent\.com$')


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''):
            h.update(chunk)
    return h.hexdigest()


def text(v):
    if v is None:
        return ''
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip()


def day(v):
    """A date cell as YYYY-MM-DD ('' when absent or unreadable)."""
    if isinstance(v, (datetime, date)):
        return v.strftime('%Y-%m-%d')
    m = re.match(r'^(\d{4})-(\d{2})-(\d{2})', text(v))
    return f'{m[1]}-{m[2]}-{m[3]}' if m else ''


def month(v):
    m = re.match(r'^(\d{4})-(\d{2})$', text(v))
    return f'{m[1]}-{m[2]}' if m else ''


def num(v):
    try:
        x = float(v)
    except (TypeError, ValueError):
        return None
    return x if math.isfinite(x) else None


def amount_of(v, not_stated):
    """(an asking amount or None, readable?) — a number, or a cell whose whole text is one number; never one picked out of words."""
    if v is None or isinstance(v, (int, float)):
        return positive(v, 0), True
    s = re.sub(r'\s+', ' ', text(v).replace('\u00a0', ' ')).strip()
    if not s or s.lower() in not_stated:
        return None, True
    m = re.fullmatch(r'(?:฿ ?)?(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(?: ?(?:บาท|baht|thb))?', s, re.I)
    x = positive((m[1].replace(',', '') + (m[2] or '')), 0) if m else None
    return x, x is not None


def positive(v, digits=2):
    x = num(v)
    if x is None or x <= 0:
        return None
    x = round(x, digits)
    return int(x) if float(x).is_integer() else x


def half_up(x):
    return int(math.floor(x + 0.5))


def year_before(iso, months):
    """The same day `months` earlier (the last day of the month when it has no such day)."""
    y, m, d = (int(v) for v in iso.split('-'))
    k = y * 12 + m - 1 - months
    y, m = divmod(k, 12)
    last = [31, 29 if y % 4 == 0 and (y % 100 or y % 400 == 0) else 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m]
    return f'{y:04d}-{m + 1:02d}-{min(d, last):02d}'


def evidence_of(listed, updated, image, checked, status, street):
    """(date, basis) of the newest evidence of a row; a month counts as its last day, a full date wins inside its month."""
    dated = [(x, b) for x, b in ((listed, 'listed'), (updated, 'updated'), (image, 'sv_image')) if x]
    if dated:
        order = {'listed': 2, 'updated': 1, 'sv_image': 0}
        return max(dated, key=lambda t: (t[0][:7], t[0] if len(t[0]) == 10 else t[0] + '-00', order[t[1]]))
    if not checked:
        return '', ''
    return checked, 'page_live' if not street and status != 'older' else 'checked'


def price_units(sheet_units, sheet_basis, units, frontage, bases, metre):
    """(units the amount is asked for, how known) — the sheet's own columns first, else the same rule; (None, '') when unknown."""
    if sheet_basis and not bases[sheet_basis]:
        return None, ''                                    # the sheet says the number is not known
    by_frontage = max(1, half_up(frontage / metre)) if frontage else None
    if sheet_units:
        return sheet_units, bases.get(sheet_basis) or ('frontage_4m' if not units and by_frontage == sheet_units else 'stated')
    if units:
        return units, 'stated'
    return (by_frontage, 'frontage_4m') if by_frontage else (None, '')


def like(value, patterns):
    return any(fnmatch.fnmatchcase(value, pat) for pat in patterns)


def point_rule(basis, source, cfg):
    """What a recorded point is: ('pin', where it comes from) · ('unverified', what it marks) · ('reference', '') for a point at
    area level, never drawn · ('', '') when the config has no rule for the pair."""
    if basis in cfg['reference']['basis']:
        return 'reference', ''
    if basis in cfg['pin']['basis'] and like(source, cfg['pin']['sources']):
        return 'pin', next(w for pat, w in cfg['pin']['words'].items() if fnmatch.fnmatchcase(source, pat))
    for rule in cfg['unverified']:
        if basis in rule['basis'] and like(source, rule['sources']):
            return 'unverified', rule['what']
    return '', ''


def decimals_of(x):
    """Decimals a coordinate is written with, in its shortest form: 13.746 → 3."""
    s = repr(float(x))
    return 0 if 'e' in s or '.' not in s else len(s.split('.')[1].rstrip('0'))


def metres(a, b):
    """Metres between two [lon, lat] points (a few km: local plane)."""
    k = 111320 * math.cos(math.radians((a[1] + b[1]) / 2))
    return math.hypot((a[0] - b[0]) * k, (a[1] - b[1]) * 110574)


def table(wb, tab):
    rows = list(wb[tab].iter_rows(values_only=True))
    while rows and all(v in (None, '') for v in rows[-1]):
        rows.pop()
    head = [text(h) for h in rows[0]]
    return head, [dict(zip(head, r + (None,) * (len(head) - len(r)))) for r in rows[1:] if any(v not in (None, '') for v in r)]      # a short row ends in empty cells


def host_of(url):
    m = re.match(r'^https://([^/?#]+)', text(url))
    return m[1].lower() if m else ''


def site_host(url):
    """The host of an address, http or https."""
    m = re.match(r'^https?://([^/?#]+)', text(url))
    return m[1].lower() if m else ''


def same_site(host, base_host):
    strip = lambda h: h[4:] if h.startswith('www.') else h
    a, b = strip(host), strip(base_host)
    return bool(a) and bool(b) and (a == b or a.endswith('.' + b))


def listing_words(path):
    """Whether the address of a page carries words of the listing itself: Thai text, or four words or more in one part."""
    for part in path.split('/'):
        text_part = urllib.parse.unquote(part)
        if re.search(r'[\u0E01-\u0E3A\u0E40-\u0E4E]', text_part):
            return True
        if len([w for w in re.split(r'[^A-Za-z]+', text_part) if len(w) >= 3]) >= 4:
            return True
    return False


def portal_link(url, base_url, slug_links=False):
    """The link of a portal page the page may show, or ('', why). ASCII only: other characters are percent-encoded."""
    s = text(url).split()[0] if text(url) else ''
    if not s.startswith('https://'):
        return '', 'not_https'
    host = host_of(s)
    if PRIVATE_HOSTS.search(host):
        return '', 'workspace_link'
    if not same_site(host, host_of(base_url)):
        return '', 'other_host'
    if '%EF%BF%BD' in s.upper() or '�' in s:
        return '', 'unreadable'
    decoded = urllib.parse.unquote(s)
    for name, pattern in (('phone', PHONE), ('person', PERSON), ('social', SOCIAL), ('email', EMAIL), ('page_id', SOCIAL_PAGE_ID)):
        if pattern.search(decoded.split('://', 1)[1]):
            return '', name
    parts = urllib.parse.urlsplit(s)
    # each part of the path on its own: the slashes of the address are not a house number, an encoded one inside a part is
    if any(HOUSE.search(urllib.parse.unquote(part)) for part in parts.path.split('/')):
        return '', 'house_number'
    if not slug_links and listing_words(parts.path):
        return '', 'listing_words'
    path = urllib.parse.quote(urllib.parse.unquote(parts.path), safe="/-._~!$&'()*+,;=:@")
    return urllib.parse.urlunsplit(('https', parts.netloc, path, '', '')), ''


def clean_road(v):
    """A road's name as the master writes it, without a house number, a telephone number or a note in brackets."""
    s = re.sub(r'\s*\([^)]*\)\s*', ' ', text(v)).strip()
    if not s or PHONE.search(s) or PERSON.search(s) or re.search(r'\d+/\d+|เลขที่|\d{4,}', s) or len(s) > 48:
        return ''
    return s


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--master', required=True)
    ap.add_argument('--master-sha256', required=True, help='the SHA-256 of the export in the receipt: the build stops when it differs')
    ap.add_argument('--read-on', required=True, help='the day the master was exported (YYYY-MM-DD)')
    ap.add_argument('--family', required=True, help='a checkout of montri-th/office: data/area-index.json, data/provinces.geojson, data/frames')
    ap.add_argument('--family-commit', required=True)
    ap.add_argument('--out', default='data')
    ap.add_argument('--facts-for', default='', help='statuses of 02_SOURCES.permission_status that take the facts tier, in place of the config (an owner decision)')
    ap.add_argument('--street-view-links', action='store_true', help='publish the link of a sign seen in street imagery')
    ap.add_argument('--slug-links', action='store_true', help='publish a portal link whose address carries words of the listing’s title (an owner decision)')
    ap.add_argument('--interim', action='store_true', help='a test build of a sheet that is still being filled: leave out rows without a recorded right, do not use a price per unit without its amount')
    args = ap.parse_args()

    cfg = CONFIG
    got = sha256_file(args.master)
    if got != args.master_sha256:
        sys.exit(f'the export is not the one in the receipt: {got}')
    if not re.match(r'^\d{4}-\d{2}-\d{2}$', args.read_on):
        sys.exit('--read-on is YYYY-MM-DD')
    family = Path(args.family)
    out = Path(args.out)
    (out / 'frames').mkdir(parents=True, exist_ok=True)

    # ---- frames of the family ------------------------------------------------------------------------------------
    index_path, prov_path = family / 'data/area-index.json', family / 'data/provinces.geojson'
    index_json = json.loads(index_path.read_text(encoding='utf-8'))
    prov_json = json.loads(prov_path.read_text(encoding='utf-8'))
    provinces = index_json['provinces']
    code_by_th = {p['name']: p['id'] for p in provinces}
    name_by_code = {p['id']: p['name'] for p in provinces}
    a = index_json['areas']
    districts = defaultdict(dict)      # province code → {district Thai name: id}
    for i, did in enumerate(a['id']):
        districts[a['province'][i]][a['name'][i]] = did
    shapes = {str(f.get('id') or f['properties']['id']): shape(f['geometry']) for f in prov_json['features']}

    # ---- the master ------------------------------------------------------------------------------------------------
    wb = openpyxl.load_workbook(args.master, read_only=True, data_only=True)
    tabs = cfg['tabs']
    head, listings = table(wb, tabs['listings'])
    _, sources = table(wb, tabs['sources'])
    for col in cfg['columns']:
        if col not in head:
            sys.exit(f"{tabs['listings']}: the master has no column {col!r}")
    optional = {c: c in head for c in cfg['optionalColumns']}      # the sheet is filling these: derived where one is missing or empty
    cell = lambda r, col: r[col] if optional[col] else None
    source_by_id = {text(s['source_id']): s for s in sources}
    source_by_host = defaultdict(list)                              # for a row whose source_id is empty: the exact host, never a near one
    bare = lambda h: h[4:] if h.startswith('www.') else h
    for s in sources:
        if host_of(s['base_url']) and not PRIVATE_HOSTS.search(host_of(s['base_url'])) and bare(host_of(s['base_url'])) != 'google.com':
            source_by_host[bare(host_of(s['base_url']))].append(s)
    not_stated = {w.lower() for w in cfg['notStated']}
    portal_of = lambda site: cfg['siteNames'].get(site) or site_by_host.get(bare(site.lower()), site)      # the sheet writes a site by name or by host
    stops = defaultdict(list)                                       # what stops the build, by reason: every row is named at once
    since = year_before(args.read_on, cfg['freshMonths'])           # evidence dated before this day is older
    # 17_SV_VIEW: where the street camera stood and which way it was turned, one row per listing it was opened for.
    view_cfg, view_rows = cfg['views'], {}
    views_read = 0
    if tabs['views'] in wb.sheetnames:
        view_head, listed_views = table(wb, tabs['views'])
        for col in cfg['viewColumns']:
            if col not in view_head:
                sys.exit(f"{tabs['views']}: the master has no column {col!r}")
        for v in listed_views:
            vid, kind = text(v['listing_id']), text(v['view_kind'])
            if not vid:
                continue
            if kind not in view_cfg['kinds']:
                sys.exit(f"{tabs['views']} {vid}: view_kind {kind!r} has no rule")
            views_read += 1
            seen_kind = view_rows.get(vid)
            # several views of one listing: the one turned to the sign or the building, the first by the sheet's order
            if seen_kind and not (kind in view_cfg['camera'] and text(seen_kind['view_kind']) not in view_cfg['camera']):
                continue
            view_rows[vid] = v
    rights = cfg['rights']
    facts_statuses = set(x for x in args.facts_for.split(',') if x) or set(rights['facts'])
    pointer_statuses = set(rights['pointer']) - facts_statuses
    withheld_statuses = set(rights['withheld']) - facts_statuses
    known_statuses = facts_statuses | pointer_statuses | withheld_statuses
    if set(args.facts_for.split(',')) - {''} - set(rights['facts']) - set(rights['pointer']):
        sys.exit('--facts-for may widen the facts tier to the statuses of rights.pointer only: a withheld source stays withheld')
    portals = {x['name']: x for x in cfg['sites']}
    site_by_host = {x['host']: x['name'] for x in cfg['sites']}
    point_cfg = cfg['point']
    coarse = lambda la, lo: min(decimals_of(la), decimals_of(lo)) <= point_cfg['coarse']['maxDecimals']
    kinds = cfg['kinds']

    ids = [text(r['listing_id']) for r in listings]
    if len(set(ids)) != len(ids) or not all(i.startswith(cfg['idPrefix']) for i in ids):
        sys.exit('listing_id: empty, repeated or of another dataset')

    listed_col, listed_val = cfg['listed']['column'], cfg['listed']['value']
    is_listed = lambda r: text(r[listed_col]) == listed_val
    is_removed = lambda r: text(r['listing_status']) == cfg['removedStatus']      # the page of the listing is gone

    def source_of(r):
        sid = text(r['source_id'])
        if sid:
            return source_by_id.get(sid)
        same_host = source_by_host.get(bare(host_of(r['source_url'])), [])
        return same_host[0] if len({text(s['permission_status']) for s in same_host}) == 1 else None

    # A site whose terms ask for permission first is not used through another source's row either; nor is one nobody has read.
    withheld_hosts = {bare(site_host(s['base_url'])) for s in sources if text(s['permission_status']) in withheld_statuses} - {''}
    on_withheld_host = lambda url: any(h == w or h.endswith('.' + w) for h in [bare(site_host(url))] if h for w in withheld_hosts)
    read_mark, unreadable = re.compile(rights['readMark']), rights['unreadableMark']
    def terms_read(src):
        """The day the terms of a source's site were read ('' = never, or its pages could not be opened)."""
        m = read_mark.match(text(src.get(rights['readColumn'])))
        return m[1] if m and unreadable not in text(src.get(rights['noteColumn'])) else ''
    unread = Counter()

    def tier_of(r):
        lid = text(r['listing_id'])
        src = source_of(r)
        perm = text(src['permission_status'])
        if perm not in known_statuses:
            sys.exit(f'{lid}: permission_status {perm!r} has no rule')
        if text(r['found_via']) != 'street_view_sign' and perm not in withheld_statuses:
            if on_withheld_host(r['source_url']):
                return 'withheld', src
            if perm in rights['pointer'] and not terms_read(src):
                unread[bare(site_host(src['base_url'])) or text(src['source_id'])] += 1
                return 'withheld', src
        return ('facts' if perm in facts_statuses else 'withheld' if perm in withheld_statuses else 'pointer'), src

    # The rows a withheld source gave are not written at all: they are counted here and nowhere else.
    no_right = [r for r in listings if not source_of(r) and not is_removed(r)]
    if no_right and not args.interim:
        sys.exit(f"{len(no_right)} listing(s) whose source is not in {tabs['sources']} (no source_id, and no source of the link's host): "
                 + ', '.join(text(r['listing_id']) for r in no_right))
    shown, withheld, removed = [], [], []
    for r in listings:
        if source_of(r) and tier_of(r)[0] == 'withheld':
            withheld.append(r)
        elif is_removed(r):
            removed.append(r)
        elif source_of(r):
            shown.append(r)
    held_unread = sum(1 for r in withheld if text(source_of(r)['permission_status']) not in withheld_statuses and not on_withheld_host(r['source_url']))
    # the withheld sites the sheet holds listings of: those the page sends its readers to
    refer_hosts = {h for r in withheld for h in (bare(site_host(r['source_url'])), bare(site_host(source_of(r)['base_url']))) if h in withheld_hosts}
    withheld_sites = len({bare(host_of(source_of(r)['base_url'])) or text(source_of(r)['source_id']) for r in withheld})      # by the source's own address: the sheet writes one site by name in one row and by host in another

    # The master's duplicate groups among the rows that are shown: the first row of a group that passes the count rule
    # stands for it, else the first by id; every other row of the group is its duplicate.
    members = defaultdict(list)
    for r in sorted(shown, key=lambda r: text(r['listing_id'])):
        g = text(r['dup_group'])
        if g:
            members[g].append(r)
    group_head = {g: text(next((r for r in rs if is_listed(r)), rs[0])['listing_id']) for g, rs in members.items()}

    measure = 'rent' if cfg['offer'] == 'rent' else 'price'
    rows, issues = [], defaultdict(list)
    site_names, site_index, site_read = [], {}, {}
    report = Counter()
    for r in shown:
        lid = text(r['listing_id'])
        status = text(r['listing_status'])
        if status not in cfg['listingStatus']:
            sys.exit(f'{lid}: listing_status {status!r} has no rule')
        via = text(r['found_via'])
        if via not in cfg['foundVia']:
            sys.exit(f'{lid}: found_via {via!r} has no rule')
        offer = text(r['offer_type'])
        if offer not in cfg['offers']:
            sys.exit(f'{lid}: offer_type {offer!r} has no rule')
        ds = text(r[listed_col])
        if ds not in (listed_val, cfg['held']['value']):
            sys.exit(f'{lid}: {listed_col} {ds!r} has no rule')

        # status in the master, and the reason of a row that waits
        g = text(r['dup_group'])
        head = group_head.get(g, '') if g else ''
        if head and head != lid:
            cohort, review = 'review', 'duplicate'
        elif is_listed(r):
            cohort, review = 'listed', ''
        elif status == 'older':
            cohort, review = 'review', 'older'
        elif via == 'street_view_sign':
            cohort, review = 'review', 'street_sign'
        else:
            cohort, review = 'review', 'needs_check'
        if is_listed(r) and status == 'older':
            issues['listedButOlder'].append(lid)

        tier, src = tier_of(r)
        right = text(src[rights['column']])          # what the sheet records for the row's source, whatever tier the build gives it
        site = portal_of(text(r['source_site']))
        if not text(r['source_id']):
            issues['sourceIdMissing'].append(lid)               # joined by the host of its link
        street = via == 'street_view_sign'
        kind_of_site = 'street' if street else 'portal'
        if not street and site not in portals:
            stops['a site the config does not name (config sites): every listing on the page credits its source'].append(f'{lid} ({site})')
            continue

        # area: the master's own province and district names, exact
        prov = code_by_th.get(text(r['province_th']), '')
        if not prov:
            sys.exit(f"{lid}: province {text(r['province_th'])!r} is not a province name of the index")
        dname = text(r['district_th'])
        district = districts[prov].get(dname, '')
        admin = 'name' if district else 'province'
        if dname and not district:
            issues['districtNotInProvince'].append(lid)
        if not dname:
            issues['noDistrict'].append(lid)

        # the evidence date: the sheet's own columns when it has filled them, else the same rule
        checked_on, image = day(r['checked_on']), month(r['sv_image_month']) if street else ''
        listed_on, updated_on = day(r['listed_on']), day(r['updated_on'])
        ev_date, ev_basis = evidence_of(listed_on, updated_on, image, checked_on, status, street)
        sheet_date = day(cell(r, 'evidence_date')) or month(cell(r, 'evidence_date'))
        sheet_date_basis = text(cell(r, 'evidence_date_basis'))
        if sheet_date_basis not in cfg['evidenceBasis']:
            sys.exit(f'{lid}: evidence_date_basis {sheet_date_basis!r} has no rule')
        if sheet_date and cfg['evidenceBasis'][sheet_date_basis]:
            if (sheet_date, cfg['evidenceBasis'][sheet_date_basis]) != (ev_date, ev_basis):
                issues['evidenceDateDiffersFromSheet'].append(lid)
            ev_date, ev_basis = sheet_date, cfg['evidenceBasis'][sheet_date_basis]
        elif text(cell(r, 'evidence_date')) and not sheet_date:
            issues['evidenceDateUnreadable'].append(lid)
        if not ev_date:
            issues['noEvidenceDate'].append(lid)
        elif ev_basis == 'checked':
            issues['evidenceIsCheckDayOnly'].append(lid)
        dated = ev_basis in ('listed', 'updated', 'sv_image')
        group = 'older' if status == 'older' or (dated and ev_date[:len(since)] < since[:len(ev_date)]) else 'fresh' if dated else 'live'

        # `status` is the sheet's own listing_status, kept for the record; `group` is what the page shows and filters by
        row = {'id': lid, 'cohort': cohort, 'tier': tier, 'right': right, 'province': prov, 'district': district, 'admin': admin,
               'status': status, 'group': group, 'via': via, 'checked': checked_on, 'offer': offer, 'siteKind': kind_of_site}
        if ev_date and (tier == 'facts' or ev_basis in ('page_live', 'checked', 'sv_image')):
            row['date'], row['dateBasis'] = ev_date, ev_basis      # a day written on the listing's page is a fact of the listing
        if review:
            row['review'] = review
        if review == 'duplicate':
            row['dupOf'] = head
        elif g:
            row['dup'] = True      # the master groups this listing with another listing of the same building
        if not row['checked']:
            issues['noCheckedDate'].append(lid)
        report[f'cohort.{cohort}'] += 1
        report[f'tier.{tier}'] += 1
        if review:
            report[f'review.{review}'] += 1
        report[f'site.{kind_of_site}'] += 1

        if street:
            row['sv'] = image
            if not image:
                issues['imageMonthMissing'].append(lid)
            if args.street_view_links:
                url = text(r['source_url'])
                if url.startswith('https://www.google.com/maps/'):
                    row['url'] = url
        elif kind_of_site == 'portal':
            if site not in site_index:
                site_index[site] = len(site_names)
                site_names.append(site)
            row['site'] = site_index[site]
            link, why = portal_link(r['source_url'], src['base_url'], slug_links=args.slug_links)
            if link:
                row['url'] = link
            else:
                issues[f'link.{why}'].append(lid)
        if kind_of_site == 'portal':
            site_read[site] = max(site_read.get(site, ''), terms_read(src))

        # the point the master records, and what it is
        point_basis, point_source = text(r['coord_basis']), text(r['coord_source'])
        lat, lon = num(r['lat']), num(r['lon'])
        has_coordinate = lat is not None and lon is not None
        if point_basis and point_basis not in point_cfg['basis']:
            sys.exit(f'{lid}: coord_basis {point_basis!r} has no rule')
        if point_source and not like(point_source, point_cfg['sources']):
            sys.exit(f'{lid}: coord_source {point_source!r} has no rule')
        point_kind = point_what = ''
        if has_coordinate:
            point_kind, point_what = point_rule(point_basis, point_source, point_cfg)
            if point_kind == 'reference':
                point_kind = ''
                issues['areaReferenceNotDrawn'].append(lid)
            elif not point_kind:
                issues['pointWithoutRule'].append(lid)
        # the street camera that saw the sign or the building: its point and heading
        cam = heading = None
        sign_lost = False
        view = view_rows.get(lid)
        if view:
            c_lat, c_lon, c_head = num(view['cam_lat']), num(view['cam_lon']), num(view['heading'])
            usable = text(view['view_kind']) in view_cfg['camera'] or (text(view['view_kind']) in view_cfg['fallback'] and not has_coordinate)
            sign_lost = text(view['sign_seen']) == 'no'
            if sign_lost:
                issues['signNotFoundAgain'].append(lid)
            if usable and None not in (c_lat, c_lon, c_head):
                if coarse(c_lat, c_lon):
                    issues['cameraPointCoarse'].append(lid)         # good to about 100 m: no ray is cast from it
                elif shapes[prov].distance(Point(c_lon, c_lat)) > BORDER_TOLERANCE_DEG:
                    issues['cameraInOtherProvince'].append(lid)
                else:
                    cam, heading = [round(c_lon, 6), round(c_lat, 6)], round(c_head % 360, 1)
                    if has_coordinate and metres([lon, lat], cam) > view_cfg['farM']:
                        issues['cameraFarFromPoint'].append(lid)
                    if not point_kind or point_what == 'camera':
                        lon, lat = cam                      # the point of a street image is where its camera stood
                        point_kind, point_what = 'unverified', 'camera'
        # A point written with few decimals is good to about 100 m, whatever the sheet calls it: an approximate position.
        if (point_kind == 'pin' or point_what == 'camera') and coarse(lat, lon):
            point_kind, point_what = 'unverified', point_cfg['coarse']['what']
            issues['pointCoarse'].append(lid)
        if point_kind:
            if not (TH_BOX[0] <= lon <= TH_BOX[2] and TH_BOX[1] <= lat <= TH_BOX[3]):
                point_kind = ''
                issues['pointOutsideCountry'].append(lid)
            elif shapes[prov].distance(Point(lon, lat)) > BORDER_TOLERANCE_DEG:
                point_kind = ''
                issues['pointInOtherProvince'].append(lid)
        report[f'point.recorded.{point_kind or "none"}{"." + point_what if point_kind == "unverified" else ""}'] += 1
        if is_listed(r) and not has_coordinate:
            issues['listedWithoutCoordinate'].append(lid)

        if tier == 'facts':
            kind = kinds.get(text(r['property_type']))
            if not kind:
                sys.exit(f"{lid}: property_type {text(r['property_type'])!r} has no rule")
            row['kind'] = kind
            for key, col, digits in (('floors', 'floors', 1), ('units', 'units', 0), ('frontage', 'frontage_m', 1), ('depth', 'depth_m', 1),
                                     ('ground', 'ground_floor_sqm', 1), ('space', 'total_sqm', 1), ('land', 'land_sqwa', 2)):
                v = positive(r[col], digits)
                if v is not None:
                    row[key] = v
            road = clean_road(r['main_road'])
            if road:
                row['road'] = road
            elif text(r['main_road']):
                issues['roadNotPublished'].append(lid)
            for key, col in (('corner', 'corner'), ('onRoad', 'on_main_road')):
                v = text(r[col])
                if v in ('yes', 'no'):
                    row[key] = v
            (rent, rent_ok), (price, price_ok) = amount_of(r['rent_thb_month'], not_stated), amount_of(r['sale_price_thb'], not_stated)
            for col, ok in (('rent_thb_month', rent_ok), ('sale_price_thb', price_ok)):
                if not ok or (isinstance(r[col], str) and text(r[col]).lower() in not_stated):
                    issues[f'amountNotANumber.{col}'].append(lid)       # a word stands in the amount cell (“unknown”, or any other text)
                    if not ok and not args.interim:
                        stops[f'{col} is a text that is not one number'].append(lid)
                elif isinstance(r[col], str) and text(r[col]):
                    issues[f'numberKeptAsText.{col}'].append(lid)
            if rent is not None:
                row['rent'] = rent
            if price is not None:
                row['price'] = price
            for col, v in (('units', row.get('units')), ('frontage_m', row.get('frontage'))):
                if text(r[col]) and text(r[col]).lower() not in not_stated and v is None:
                    issues[f'unreadable.{col}'].append(lid)
            # the price per unit: the amount this dataset measures ÷ the units it is asked for
            amount = rent if measure == 'rent' else price
            sheet_basis = text(cell(r, 'units_basis'))
            if sheet_basis not in cfg['unitsBasis']:
                sys.exit(f'{lid}: units_basis {sheet_basis!r} has no rule')
            for_price, basis = price_units(positive(cell(r, 'units_for_price'), 2), sheet_basis, row.get('units'), row.get('frontage'), cfg['unitsBasis'], cfg['unitFrontageM'])
            sheet_unit_price = positive(cell(r, 'price_per_unit_thb'), 2)
            if amount is not None and for_price:
                row['priceUnits'], row['unitsBasis'], row['unitAsk'] = for_price, basis, half_up(amount / for_price)
                if sheet_unit_price is not None and abs(amount / for_price - sheet_unit_price) > 1:
                    stops['the price per unit differs from the sheet’s by more than 1 baht'].append(f'{lid} ({amount / for_price:.2f} / {sheet_unit_price})')
                if sheet_unit_price is None and optional['price_per_unit_thb']:
                    issues['unitPriceNotInSheet'].append(lid)
            elif sheet_unit_price is not None:
                issues['unitPriceWithoutAmount'].append(lid)        # nothing to check it with: never used, never multiplied back into an amount
                if not args.interim:
                    stops['the sheet has a price per unit and no amount (or no number of units) to check it with'].append(lid)
            elif amount is not None:
                issues['amountWithoutUnits'].append(lid)
                if row.get('units') or row.get('frontage'):
                    issues['unitsUnknownInSheetOnly'].append(lid)   # the sheet says unknown though units or a frontage are recorded: its word stands
            for key, v in (('listed', listed_on), ('updated', updated_on)):
                if v:
                    row[key] = v
            if cam:
                row['cam'], row['hd'] = cam, heading
            if sign_lost:
                row['signNotFound'] = True
            if point_kind:
                row['lat'], row['lon'] = round(lat, 5), round(lon, 5)
                row['pointKind'], row['pointFrom'] = point_kind, point_what
                report[f'point.published.{point_kind}'] += 1
        rows.append(row)

    if stops:
        sys.exit('\n'.join(f'{why}: {len(who)} row(s): ' + ', '.join(who) for why, who in stops.items()))

    # a point is one listing's: two rows on one coordinate are reported
    seen = defaultdict(list)
    for row in rows:
        if 'lat' in row:
            seen[(row['lat'], row['lon'])].append(row['id'])
    issues['sharedPoint'] = [v for v in seen.values() if len(v) > 1]

    counted = [r for r in rows if 'dupOf' not in r]            # every total of the page: a duplicate is never added
    listed = [r for r in counted if r['cohort'] == 'listed']
    waiting = [r for r in counted if r['cohort'] == 'review']
    duplicates = [r for r in rows if 'dupOf' in r]
    per_unit = [r for r in counted if 'unitAsk' in r]
    frame_codes = sorted({r['province'] for r in rows})
    checked = sorted(r['checked'] for r in rows if r['checked'])

    # sources of the page: portals by name with their rows; the others as groups without a name
    by_site = defaultdict(lambda: Counter())
    for r in counted:
        key = site_names[r['site']] if r['siteKind'] == 'portal' else f"__{r['siteKind']}__"
        by_site[key][r['cohort']] += 1
    source_rows = []
    for name in site_names:
        c = by_site[name]
        source_rows.append({'name': name, 'kind': 'portal', 'listed': c['listed'], 'review': c['review'], 'url': portals[name]['url'], 'read': site_read[name]})
    for key, kind in (('__street__', 'street'),):
        c = by_site.get(key)
        if c:
            source_rows.append({'name': '', 'kind': kind, 'listed': c['listed'], 'review': c['review']})

    counts = {
        'masterRows': len(listings), 'masterPassing': sum(1 for r in listings if is_listed(r)),
        'withheld': len(withheld), 'withheldPassing': sum(1 for r in withheld if is_listed(r)), 'withheldSites': withheld_sites, 'withheldUnread': held_unread,
        'removed': len(removed), 'removedPassing': sum(1 for r in removed if is_listed(r)),
        'rows': len(rows), 'duplicates': len(duplicates),
        'listings': len(counted), 'listed': len(listed), 'review': len(waiting),
        'reviewBy': {k: sum(1 for r in waiting if r.get('review') == k) for k in cfg['reviewReasons'] if k != 'duplicate'},
        'tiers': {t: sum(1 for r in rows if r['tier'] == t) for t in ('facts', 'pointer')},
        'byRight': {s: sum(1 for r in rows if r['right'] == s) for s in sorted({r['right'] for r in rows})},
        'provinces': len({r['province'] for r in counted}), 'districts': len({r['district'] for r in counted if r['district']}),
        'listedProvinces': len({r['province'] for r in listed}), 'listedDistricts': len({r['district'] for r in listed if r['district']}),
        'provinceOnly': sum(1 for r in counted if not r['district']),
        'points': {k: sum(1 for r in rows if r.get('pointKind') == k) for k in ('pin', 'unverified')},
        'pointsBy': {k: sum(1 for r in rows if r.get('pointFrom') == k) for k in sorted({r['pointFrom'] for r in rows if 'pointFrom' in r})},
        'noPoint': sum(1 for r in rows if 'lat' not in r),
        'priced': sum(1 for r in counted if measure in r), 'listedPriced': sum(1 for r in listed if measure in r),
        'unitPriced': len(per_unit), 'amountOnly': sum(1 for r in counted if measure in r and 'unitAsk' not in r),
        'unitsBasis': {b: sum(1 for r in per_unit if r['unitsBasis'] == b) for b in ('stated', 'photo_count', 'frontage_4m')},
        'pricedProvinces': len({r['province'] for r in per_unit}), 'pricedDistricts': len({r['district'] for r in per_unit if r['district']}),
        'groups': {g['id']: sum(1 for r in counted if r['group'] == g['id']) for g in cfg['groups']},
        'dateBasis': {b: sum(1 for r in counted if r.get('dateBasis') == b) for b in cfg['dateBases']},
        'cameras': sum(1 for r in rows if 'cam' in r),
        'links': sum(1 for r in rows if r.get('url')),
        'status': {s: sum(1 for r in counted if r['status'] == s) for s in cfg['listingStatus']},
    }
    override = bool(args.facts_for) and facts_statuses != set(rights['facts'])
    # The words follow what the sheet records today: `gate` (the sheet's gate as it stands), `override` (facts shown for
    # unchecked sources and the sheet records no source as publishable), `overrideSome` (some sources are recorded publishable).
    granted = sum(1 for r in rows if r['right'] in rights['facts'])
    wording = 'gate' if not override else 'overrideSome' if granted else 'override'
    said = lambda s: s.replace('{yes}', str(granted)).replace('{unclear}', str(len(rows) - granted))
    rights_words = {'gate': ('rightsRuleTh', 'rightsRuleEn'), 'override': ('rightsOverrideTh', 'rightsOverrideEn'),
                    'overrideSome': ('rightsOverrideSomeTh', 'rightsOverrideSomeEn')}[wording]
    limits = [said(x if isinstance(x, str) else x[wording]) for x in cfg['limits']]
    meta = {
        'dataset': cfg['dataset'], 'datasetTh': cfg['datasetTh'], 'registryId': cfg['registryId'], 'group': cfg['group'], 'offer': cfg['offer'],
        'master': {'title': cfg['masterTitle'], 'tab': tabs['listings'], 'sourcesTab': tabs['sources'], 'rows': len(listings),
                   'exportSha256': got, 'exportBytes': Path(args.master).stat().st_size, 'exportedOn': args.read_on},
        'asOf': args.read_on, 'checkedOn': checked[-1] if checked else '', 'checkedRange': [checked[0], checked[-1]] if checked else [],
        'unit': {'row': cfg['unitRow'], 'price': cfg['unitPrice']},
        'countRule': {'column': listed_col, 'value': listed_val, 'th': cfg['countRuleTh'], 'en': cfg['countRuleEn']},
        'show': {'rule': 'every_listing', 'th': cfg['showRuleTh'], 'en': cfg['showRuleEn']},
        'rights': {'column': f"{tabs['sources']}.{rights['column']}", 'gate': {'facts': rights['facts'], 'pointer': rights['pointer'], 'withheld': rights['withheld']},
                   'facts': sorted(facts_statuses), 'pointer': sorted(pointer_statuses), 'withheld': sorted(withheld_statuses),
                   'override': override, 'streetViewLinks': bool(args.street_view_links), 'slugLinks': bool(args.slug_links),
                   'wording': wording, 'th': said(cfg[rights_words[0]]), 'en': said(cfg[rights_words[1]]), 'readOn': max(site_read.values(), default='')},
        'refer': [{k: x[k] for k in ('name', 'nameEn', 'url') if k in x} for x in cfg['refer'] if x['host'] in refer_hosts],
        'point': {'pin': point_cfg['pin']['words'], 'unverified': [x['what'] for x in point_cfg['unverified']] + [point_cfg['coarse']['what']],
                  'noBuilding': [x['what'] for x in point_cfg['unverified'] if x.get('building') is False] + [point_cfg['coarse']['what']],
                  'coarseDecimals': point_cfg['coarse']['maxDecimals'], 'reference': point_cfg['reference']['basis'],
                  'toleranceKm': 2, 'th': cfg['pointRuleTh'], 'en': cfg['pointRuleEn']},
        'measure': measure, 'priceFewN': cfg['priceFewN'],
        'unitPrice': {'th': cfg['unitPriceRuleTh'], 'en': cfg['unitPriceRuleEn'], 'frontageM': cfg['unitFrontageM'],
                      'fromSheet': [c for c in cfg['optionalColumns'] if optional[c]]},
        'evidence': {'th': cfg['evidenceRuleTh'], 'en': cfg['evidenceRuleEn'], 'months': cfg['freshMonths'], 'since': since},
        'counts': counts,
        'frames': frame_codes,
        'areas': {'source': 'CityMETER production province and district outlines, codes and names, as CityMETER · Office publishes them',
                  'repository': 'https://github.com/montri-th/office', 'commit': args.family_commit,
                  'indexSha256': sha256_file(index_path), 'provincesSha256': sha256_file(prov_path),
                  'match': 'the master’s province and district names, exact, inside the province'},
        'excludedFields': cfg['excludedFields'],
        'limits': limits,
    }
    if args.interim:
        meta['interim'] = {'rowsWithoutRecordedRight': len(no_right), 'unitPricesWithoutAmount': len(issues['unitPriceWithoutAmount'])}
    data = {'meta': meta, 'groups': cfg['groups'], 'reviewReasons': cfg['reviewReasonWords'], 'kinds': cfg['kindWords'], 'sources': source_rows, 'rows': rows}
    dump(out / 'listings.json', data)

    # ---- frames: the family's bytes without service addresses or internal ids -----------------------------------------
    src_note = f"CityMETER production outlines as CityMETER · Office publishes them (montri-th/office @{args.family_commit[:7]}); coordinates unchanged"
    clean_index = {
        'metadata': {'source': src_note, 'retrievedOn': index_json['metadata'].get('retrievedOn', ''),
                     'englishNames': index_json['metadata'].get('englishNames', ''),
                     'areaSqm': 'the production value; never recomputed from the simplified outline',
                     'limits': 'Outlines for navigation and for counting this dataset by district; not an official boundary certificate.'},
        'provinces': [{k: p[k] for k in ('id', 'code', 'name', 'nameEn', 'areaSqm', 'districts', 'label', 'bbox') if k in p} for p in provinces],
        'areas': {k: a[k] for k in ('id', 'name', 'nameEn', 'province', 'areaSqm', 'label', 'bbox')},
    }
    dump(out / 'area-index.json', clean_index)
    clean_prov = {'type': 'FeatureCollection',
                  'metadata': {'source': src_note, 'limits': 'Province outlines for navigation; simplified for display; not an official boundary certificate.'},
                  'features': [{'type': 'Feature', 'id': str(f.get('id') or f['properties']['id']),
                                'properties': {k: f['properties'][k] for k in ('id', 'code', 'name', 'nameEn', 'label', 'bbox') if k in f['properties']},
                                'geometry': f['geometry']} for f in prov_json['features']]}
    dump(out / 'provinces.geojson', clean_prov)
    for old in (out / 'frames').glob('*.json'):
        old.unlink()
    pin_outside_district = []
    for code in frame_codes:
        frame = json.loads((family / 'data/frames' / f'{code}.json').read_text(encoding='utf-8'))
        feats = [{'type': 'Feature', 'id': str(f.get('id') or f['properties']['id']),
                  'properties': {'id': str(f.get('id') or f['properties']['id']), 'name': f['properties'].get('name', ''), 'province': code},
                  'geometry': f['geometry']} for f in frame['areas']['features']]
        dump(out / 'frames' / f'{code}.json', {'metadata': {'source': src_note, 'limits': 'District outlines for navigation and for counting this dataset; not an official boundary certificate.'},
                                               'areas': {'type': 'FeatureCollection', 'features': feats}})
        polys = {f['id']: shape(f['geometry']) for f in feats}
        for r in rows:
            if r['province'] == code and 'lat' in r and r['district'] and polys[r['district']].distance(Point(r['lon'], r['lat'])) > 0.005:
                pin_outside_district.append(r['id'])
    issues['pinOutsideNamedDistrict'] = pin_outside_district

    dump(out / 'build-report.json', {
        'asOf': args.read_on, 'master': meta['master'], 'counts': counts, 'tally': dict(sorted(report.items())),
        'views': {'tab': tabs['views'], 'rows': views_read, 'camerasUsed': counts['cameras'],
                  'ofNoListingInTheRegister': len(set(view_rows) - set(ids))},
        'termsNotRead': dict(sorted(unread.items())),
        'checks': {k: v for k, v in sorted(issues.items())},
        'notRead': cfg['notRead'],
    })
    print(json.dumps({'masterRows': counts['masterRows'], 'withheld': counts['withheld'], 'rows': len(rows), 'duplicates': counts['duplicates'],
                      'listings': counts['listings'], 'listed': counts['listed'], 'review': counts['reviewBy'], 'tiers': counts['tiers'],
                      'points': counts['points'], 'pointsBy': counts['pointsBy'], 'priced': counts['priced'], 'unitPriced': counts['unitPriced'],
                      'unitsBasis': counts['unitsBasis'], 'groups': counts['groups'], 'dateBasis': counts['dateBasis'], 'cameras': counts['cameras'],
                      'links': counts['links'], 'frames': len(frame_codes), **({'interim': meta['interim']} if args.interim else {}),
                      'checks': {k: len(v) for k, v in issues.items() if v}}, ensure_ascii=False))


def dump(path, obj):
    Path(path).write_text(json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')


if __name__ == '__main__':
    main()
