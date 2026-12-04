"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useJson } from "@/lib/useJson";
import Header, { type Logos, type ViewKey } from "./Header";
import ContactsTable from "./ContactsTable";
import FilterBar from "./FilterBar";
import PipelineTop from "./PipelineTop";
import WebsiteTop from "./WebsiteTop";
import MarketingSection from "./MarketingSection";
import type { MarketingResponse } from "@/lib/hubspot/marketingShared";
import WebsiteTrend from "./WebsiteTrend";
import type { WebsiteResponse } from "@/lib/ga4/shared";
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
  // Pipeline and Website filters are different concepts: switching view clears them.
  const changeView = useCallback((v: ViewKey) => {
    setView(v);
    setFilters([]);
  }, []);
  const onFilter = useCallback((f: Filter) => setFilters((fs) => toggleFilter(fs, f)), []);

  const query = useMemo(() => {
    if (!hydrated) return null;
    if (range.preset === "custom" && (!range.from || !range.to)) return null;
    const p = new URLSearchParams(rangeToQuery(range));
    p.set("company", company);
    filtersToParams(filters, p);
    return p.toString();
  }, [hydrated, view, company, range, filters]);

  const isPipeline = view === "pipeline";
  const pipeline = useJson<PipelineResponse>(query && isPipeline ? `/api/hubspot/pipeline?${query}` : null, company);
  const contactsRaw = useJson<ContactsResponse>(query && isPipeline ? `/api/hubspot/contacts?${query}` : null, company);
  const marketing = useJson<MarketingResponse>(query && isPipeline ? `/api/hubspot/marketing?${query}` : null, company);
  const website = useJson<WebsiteResponse>(query && !isPipeline ? `/api/ga4/website?${query}` : null, company);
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
        lastUpdated={isPipeline ? (pipeline.data?.fetchedAt ?? null) : (website.data?.fetchedAt ?? null)}
        onCompany={changeCompany}
        onView={changeView}
        onRange={setRange}
      />
      <main className="main">
        <section
          className={`top-area${(isPipeline ? pipeline.loading && pipeline.data : website.loading && website.data) ? " is-reloading" : ""}`}
          aria-label="KPIs and charts"
        >
          <FilterBar filters={filters} onRemove={onFilter} onClear={() => setFilters([])} />
          {view === "pipeline" ? (
            <>
              {pipeline.error && <div className="error-box">Could not load HubSpot data: {pipeline.error}</div>}
              {firstLoad && (
                <p className="placeholder">Downloading HubSpot data… the first load after a refresh can take up to a minute.</p>
              )}
              {pipeline.data && <PipelineTop data={pipeline.data} filters={filters} onFilter={onFilter} />}
              {pipeline.data && (
                <MarketingSection
                  data={marketing.data}
                  error={marketing.error}
                  loading={marketing.loading}
                  filters={filters}
                  onFilter={onFilter}
                />
              )}
            </>
          ) : (
            <>
              {website.error && <div className="error-box">Could not load Google Analytics data: {website.error}</div>}
              {!website.data && website.loading && <p className="placeholder">Loading Google Analytics…</p>}
              {website.data && <WebsiteTop data={website.data} filters={filters} onFilter={onFilter} />}
            </>
          )}
        </section>
        <div className="divider" role="separator" />
        <section className={`bottom-area${contactsRaw.loading && contacts ? " is-reloading" : ""}`} aria-label="Table">
          {view === "pipeline" ? (
            contacts ? (
              <ContactsTable
                rows={contacts.rows}
                unavailableColumns={contacts.unavailableColumns}
                unaffected={contacts.unaffected}
                filters={filters}
                onFilter={onFilter}
              />
            ) : (
              <p className="placeholder">{contactsRaw.loading ? "Loading contacts…" : contactsRaw.error ? "No data." : ""}</p>
            )
          ) : (
            <WebsiteTrend company={company} filters={filters} onFilter={onFilter} />
          )}
        </section>
      </main>
    </div>
  );
}
