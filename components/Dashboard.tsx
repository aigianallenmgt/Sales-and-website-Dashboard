"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Header, { type Logos, type ViewKey } from "./Header";
import ContactsTable from "./ContactsTable";
import FilterBar from "./FilterBar";
import PipelineTop from "./PipelineTop";
import { DEFAULT_COMPANY, isCompanyKey, type CompanyKey } from "@/lib/companies";
import { rangeFromQuery, rangeToQuery, type RangeState } from "@/lib/range";
import { filtersToParams, toggleFilter, type Filter } from "@/lib/filters";
import { decodeRows, type ContactRow, type ContactsResponse, type PipelineResponse } from "@/lib/types";

type ContactsData = Omit<ContactsResponse, "columns" | "data"> & { rows: ContactRow[] };

interface UrlState {
  company: CompanyKey;
  view: ViewKey;
  range: RangeState;
}

function readUrl(): UrlState {
  const p = new URLSearchParams(window.location.search);
  const c = p.get("company");
  const v = p.get("view");
  return {
    company: isCompanyKey(c) ? c : DEFAULT_COMPANY,
    view: v === "website" ? "website" : "pipeline",
    range: rangeFromQuery(p),
  };
}

/**
 * Fetch JSON for a URL (null = don't fetch). Keeps the previous data while reloading,
 * except when `resetKey` (the company) changes: then data is cleared so two companies'
 * numbers are never shown together.
 */
function useJson<T>(url: string | null, resetKey: string): { data: T | null; loading: boolean; error: string | null } {
  const [state, setState] = useState<{ data: T | null; loading: boolean; error: string | null; url: string | null }>({
    data: null,
    loading: false,
    error: null,
    url: null,
  });
  useEffect(() => {
    setState({ data: null, loading: false, error: null, url: null });
  }, [resetKey]);
  useEffect(() => {
    if (!url) return;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true, error: null }));
    fetch(url, { signal: ctrl.signal })
      .then(async (res) => {
        if (res.status === 401) {
          window.location.href = "/login";
          return;
        }
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
        setState({ data: body as T, loading: false, error: null, url });
      })
      .catch((e: Error) => {
        if (e.name !== "AbortError") setState((s) => ({ ...s, loading: false, error: e.message }));
      });
    return () => ctrl.abort();
  }, [url]);
  return state;
}

export default function Dashboard({ logos }: { logos: Logos }) {
  const [company, setCompany] = useState<CompanyKey>(DEFAULT_COMPANY);
  const [view, setView] = useState<ViewKey>("pipeline");
  const [range, setRange] = useState<RangeState>({ preset: "30d" });
  const [filters, setFilters] = useState<Filter[]>([]);
  const [hydrated, setHydrated] = useState(false);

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
  }, []);
  const onFilter = useCallback((f: Filter) => setFilters((fs) => toggleFilter(fs, f)), []);

  const query = useMemo(() => {
    if (!hydrated || view !== "pipeline") return null;
    if (range.preset === "custom" && (!range.from || !range.to)) return null;
    const p = new URLSearchParams(rangeToQuery(range));
    p.set("company", company);
    filtersToParams(filters, p);
    return p.toString();
  }, [hydrated, view, company, range, filters]);

  const pipeline = useJson<PipelineResponse>(query ? `/api/hubspot/pipeline?${query}` : null, company);
  const contactsRaw = useJson<ContactsResponse>(query ? `/api/hubspot/contacts?${query}` : null, company);
  const contacts: ContactsData | null = useMemo(() => {
    if (!contactsRaw.data) return null;
    const { columns, data, ...rest } = contactsRaw.data;
    return { ...rest, rows: decodeRows(columns, data) };
  }, [contactsRaw.data]);

  const firstLoad = !pipeline.data && pipeline.loading;

  return (
    <div className="app">
      <Header
        logos={logos}
        company={company}
        view={view}
        range={range}
        lastUpdated={view === "pipeline" ? (pipeline.data?.fetchedAt ?? null) : null}
        onCompany={changeCompany}
        onView={setView}
        onRange={setRange}
      />
      <main className="main">
        <section className={`top-area${pipeline.loading && pipeline.data ? " is-reloading" : ""}`} aria-label="KPIs and charts">
          <FilterBar filters={filters} onRemove={onFilter} onClear={() => setFilters([])} />
          {view === "pipeline" ? (
            <>
              {pipeline.error && <div className="error-box">Could not load HubSpot data: {pipeline.error}</div>}
              {firstLoad && (
                <p className="placeholder">Downloading HubSpot data… the first load after a refresh can take up to a minute.</p>
              )}
              {pipeline.data && <PipelineTop data={pipeline.data} filters={filters} onFilter={onFilter} />}
            </>
          ) : (
            <p className="placeholder">Website view (GA4) is built in Phase 4.</p>
          )}
        </section>
        <div className="divider" role="separator" />
        <section className={`bottom-area${contactsRaw.loading && contacts ? " is-reloading" : ""}`} aria-label="Table">
          {view === "pipeline" ? (
            contacts ? (
              <ContactsTable rows={contacts.rows} unavailableColumns={contacts.unavailableColumns} filters={filters} onFilter={onFilter} />
            ) : (
              <p className="placeholder">{contactsRaw.loading ? "Loading contacts…" : contactsRaw.error ? "No data." : ""}</p>
            )
          ) : (
            <p className="placeholder">The 12-month trend chart is built in Phase 4.</p>
          )}
        </section>
      </main>
    </div>
  );
}
