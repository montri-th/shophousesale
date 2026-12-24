/**
 * Breadcrumb — ประเทศไทย › จังหวัด › เขต/อำเภอ — the CityMETER production hierarchy, through the shared shell
 * (js/shell/breadcrumb.js, citymeter-shell). Every administrative crumb carries the production deep link of its place
 * (`/v3/citymeter/{province}[/D/{district}]`); a listing or a building is the panel heading, never a crumb.
 */
import {provinceByCode} from './model.js';
import {areaWord} from './areas.js';
import {buildBreadcrumb as shellBreadcrumb, renderBreadcrumb, breadcrumbText, deepestHref} from './shell/breadcrumb.js';

/** Production carries no dataset of this kind yet: crumbs link the place alone (no `?d=`). */
export const PRODUCTION_DATASET = '';

/** Pure model. province = production code or ''; area = index record or null. */
export const buildBreadcrumb = (sel = {}) => shellBreadcrumb(sel, {dataset: PRODUCTION_DATASET, provinceByCode, areaWord});
export {renderBreadcrumb, breadcrumbText};

/** Production deep link of the deepest administrative crumb (for “ดูใน CityMETER”). */
export const productionHref = crumbs => deepestHref(crumbs, PRODUCTION_DATASET);
