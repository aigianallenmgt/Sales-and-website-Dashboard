// Click-to-filter model shared by client and server.
// Values within the same field are OR-ed; different fields are AND-ed.

export type FilterField =
  | "company" // primary company id
  | "industry" // company industry (internal value)
  | "leadStatus" // contact hs_lead_status (internal value)
  | "owner" // contact owner id
  | "lifecycle" // contact lifecyclestage (internal value)
  | "dealStage" // deal stage id
  | "dealType" // deal dealtype (internal value)
  | "list" // contact list id
  | "accountStatus" // "Active" | "Inactive"
  | "campaign" // HubSpot marketing campaign id (marketing email section only)
  // Website view (GA4 dimensions)
  | "page" // pagePath
  | "device" // deviceCategory
  | "browser" // browser
  | "source" // sessionSource
  | "country"; // country

export const FILTER_FIELD_LABELS: Record<FilterField, string> = {
  company: "Company",
  industry: "Industry",
  leadStatus: "Lead Status",
  owner: "Owner",
  lifecycle: "Lifecycle stage",
  dealStage: "Deal stage",
  dealType: "Deal type",
  list: "List",
  accountStatus: "Account status",
  campaign: "Campaign",
  page: "Page",
  device: "Device",
  browser: "Browser",
  source: "Source",
  country: "Country",
};

/** Filter fields of the Website view, mapped to GA4 dimension API names. */
export const WEBSITE_FIELDS = {
  page: "pagePath",
  device: "deviceCategory",
  browser: "browser",
  source: "sessionSource",
  country: "country",
} as const;
export type WebsiteField = keyof typeof WEBSITE_FIELDS;
export const isWebsiteField = (f: FilterField): f is WebsiteField => f in WEBSITE_FIELDS;

export interface Filter {
  field: FilterField;
  value: string; // internal value used for matching ("" means "empty / none")
  label: string; // what the user saw
}

export function filtersToParams(filters: Filter[], p = new URLSearchParams()): URLSearchParams {
  for (const f of filters) p.append("f", `${f.field}:${f.value}`);
  return p;
}

export function filtersFromParams(p: URLSearchParams): Pick<Filter, "field" | "value">[] {
  const out: Pick<Filter, "field" | "value">[] = [];
  for (const raw of p.getAll("f")) {
    const i = raw.indexOf(":");
    if (i <= 0) continue;
    const field = raw.slice(0, i) as FilterField;
    if (!(field in FILTER_FIELD_LABELS)) continue;
    out.push({ field, value: raw.slice(i + 1) });
  }
  return out;
}

/** Group filter values by field for matching. */
export function groupFilters(filters: Pick<Filter, "field" | "value">[]): Map<FilterField, Set<string>> {
  const m = new Map<FilterField, Set<string>>();
  for (const f of filters) {
    if (!m.has(f.field)) m.set(f.field, new Set());
    m.get(f.field)!.add(f.value);
  }
  return m;
}

export function isSelected(filters: Filter[], field: FilterField, value: string): boolean {
  return filters.some((f) => f.field === field && f.value === value);
}

/** Toggle: clicking a selected value again removes it. */
export function toggleFilter(filters: Filter[], f: Filter): Filter[] {
  return isSelected(filters, f.field, f.value)
    ? filters.filter((x) => !(x.field === f.field && x.value === f.value))
    : [...filters, f];
}
