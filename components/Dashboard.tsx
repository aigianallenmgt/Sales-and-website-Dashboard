"use client";

import { useCallback, useEffect, useState } from "react";
import Header, { type Logos, type ViewKey } from "./Header";
import ContactsTable from "./ContactsTable";
import FilterBar from "./FilterBar";
import { DEFAULT_COMPANY, isCompanyKey, type CompanyKey } from "@/lib/companies";
import { rangeFromQuery, rangeToQuery, type RangeState } from "@/lib/range";
import { filtersToParams, toggleFilter, type Filter } from "@/lib/filters";
import { decodeRows, type ContactRow, type ContactsResponse } from "@/lib/types";

type ContactsData = Omit<ContactsResponse, "columns" | "data"> & { rows: ContactRow[] };

interface UrlState {
  company: CompanyKey;
  view: ViewKey;
  range: RangeState;
}

function readUrl(): UrlState {
  if (typeof window === "undefined") return { company: DEFAULT_COMPANY, view: "pipeline", range: { preset: "30d" } };
  const p = new URLSearchParams(window.location.search);
  const c = p.get("company");
  const v = p.get("view");
  return {
    company: isCompanyKey(c) ? c : DEFAULT_COMPANY,
    view: v === "website" ? "website" : "pipeline",
    range: rangeFromQuery(p),
  };
}

export default function Dashboard({ logos }: { logos: Logos }) {
  const [company, setCompany] = useState<CompanyKey>(DEFAULT_COMPANY);
  const [view, setView] = useState<ViewKey>("pipeline");
  const [range, setRange] = useState<RangeState>({ preset: "30d" });
  const [filters, setFilters] = useState<Filter[]>([]);
  const [hydrated, setHydrated] = useState(false);

  const [data, setData] = useState<ContactsData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore state from the URL once on mount (bookmarkable views).
  useEffect(() => {
    const s = readUrl();
    setCompany(s.company);
    setView(s.view);
    setRange(s.range);
    setHydrated(true);
  }, []);

  // Keep the URL in sync (company / view / range; filters stay in memory).
  useEffect(() => {
    if (!hydrated) return;
    const p = new URLSearchParams(rangeToQuery(range));
    p.set("company", company);
    p.set("view", view);
    window.history.replaceState(null, "", `?${p.toString()}`);
  }, [hydrated, company, view, range]);

  // Filters belong to one company's data: switching company clears them.
  const changeCompany = useCallback((c: CompanyKey) => {
    setCompany(c);
    setFilters([]);
    setData(null);
  }, []);

  const onFilter = useCallback((f: Filter) => setFilters((fs) => toggleFilter(fs, f)), []);

  useEffect(() => {
    if (!hydrated || view !== "pipeline") return;
    if (range.preset === "custom" && (!range.from || !range.to)) return;
    const ctrl = new AbortController();
    const p = new URLSearchParams(rangeToQuery(range));
    p.set("company", company);
    filtersToParams(filters, p);
    setLoading(true);
    setError(null);
    fetch(`/api/hubspot/contacts?${p.toString()}`, { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        const { columns, data: d, ...rest } = body as ContactsResponse;
        setData({ ...rest, rows: decodeRows(columns, d) });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setError(e.message);
      })
      .finally(() => {
        if (!ctrl.signal.aborted) setLoading(false);
      });
    return () => ctrl.abort();
  }, [hydrated, view, company, range, filters]);

  return (
    <div className="app">
      <Header
        logos={logos}
        company={company}
        view={view}
        range={range}
        lastUpdated={view === "pipeline" ? data?.fetchedAt ?? null : null}
        onCompany={changeCompany}
        onView={setView}
        onRange={setRange}
      />
      <main className="main">
        <section className="top-area" aria-label="KPIs and charts">
          <FilterBar filters={filters} onRemove={onFilter} onClear={() => setFilters([])} />
          {view === "pipeline" ? (
            <>
              {error && <div className="error-box">Could not load HubSpot data: {error}</div>}
              {!data && loading && (
                <p className="placeholder">Downloading HubSpot data… the first load after a refresh can take up to a minute.</p>
              )}
              {data && <p className="placeholder">Pipeline KPIs and charts are built in Phase 2.</p>}
            </>
          ) : (
            <p className="placeholder">Website view (GA4) is built in Phase 4.</p>
          )}
        </section>
        <div className="divider" role="separator" />
        <section className="bottom-area" aria-label="Table">
          {view === "pipeline" ? (
            data ? (
              <ContactsTable
                rows={data.rows}
                unavailableColumns={data.unavailableColumns}
                filters={filters}
                onFilter={onFilter}
              />
            ) : (
              <p className="placeholder">{loading ? "Loading contacts…" : error ? "No data." : ""}</p>
            )
          ) : (
            <p className="placeholder">The 12-month trend chart is built in Phase 4.</p>
          )}
        </section>
      </main>
    </div>
  );
}
