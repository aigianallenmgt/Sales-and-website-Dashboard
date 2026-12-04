"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ContactRow } from "@/lib/types";
import type { Filter, FilterField } from "@/lib/filters";
import { isSelected } from "@/lib/filters";
import { UnaffectedNote } from "./charts/Panel";

type ColType = "text" | "num" | "money" | "date" | "days";

interface Col {
  key: keyof ContactRow;
  label: string;
  type: ColType;
  /** If set, the cell value is clickable and toggles this filter. */
  filter?: { field: FilterField; valueKey: keyof ContactRow };
}

const COLUMNS: Col[] = [
  { key: "name", label: "Contact name", type: "text" },
  { key: "company", label: "Company (primary)", type: "text", filter: { field: "company", valueKey: "companyId" } },
  { key: "industry", label: "Industry", type: "text", filter: { field: "industry", valueKey: "industryValue" } },
  { key: "leadStatus", label: "Lead Status", type: "text", filter: { field: "leadStatus", valueKey: "leadStatusValue" } },
  { key: "owner", label: "Contact owner", type: "text", filter: { field: "owner", valueKey: "ownerId" } },
  { key: "lifecycle", label: "Lifecycle stage", type: "text", filter: { field: "lifecycle", valueKey: "lifecycleValue" } },
  { key: "emailsSent", label: "Emails sent", type: "num" },
  { key: "emailsOpened", label: "Emails opened", type: "num" },
  { key: "emailsReplied", label: "Emails replied", type: "num" },
  { key: "connectedCalls", label: "Connected calls", type: "num" },
  { key: "unconnectedCalls", label: "Unconnected calls", type: "num" },
  { key: "lastContacted", label: "Last contacted", type: "date" },
  { key: "lastReply", label: "Last reply", type: "date" },
  { key: "daysSinceActivity", label: "Days since last activity", type: "days" },
  { key: "openDeals", label: "Open deals", type: "num" },
  { key: "openDealsAmount", label: "Open deals amount", type: "money" },
  { key: "currentDealStage", label: "Current deal stage", type: "text", filter: { field: "dealStage", valueKey: "currentDealStageId" } },
  { key: "accountStatus", label: "Account status", type: "text", filter: { field: "accountStatus", valueKey: "accountStatus" } },
  { key: "createdate", label: "Create date", type: "date" },
];

const SEARCH_KEYS: (keyof ContactRow)[] = ["name", "email", "company", "industry", "leadStatus", "owner", "lifecycle"];
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const OVERSCAN = 12;

function formatCell(row: ContactRow, col: Col): React.ReactNode {
  const v = row[col.key];
  if (v === null || v === undefined || v === "") return <span className="na">N/A</span>;
  switch (col.type) {
    case "num":
    case "days":
      return Number(v).toLocaleString("en-US");
    case "money":
      return money.format(Number(v));
    case "date":
      return new Date(String(v)).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    default:
      return String(v);
  }
}

interface Props {
  rows: ContactRow[];
  unavailableColumns: (keyof ContactRow)[];
  unaffected?: FilterField[];
  filters: Filter[];
  onFilter: (f: Filter) => void;
}

export default function ContactsTable({ rows, unavailableColumns, unaffected = [], filters, onFilter }: Props) {
  const [search, setSearch] = useState("");
  const [sort, setSort] = useState<{ key: keyof ContactRow; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const [selected, setSelected] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportH, setViewportH] = useState(400);
  const [rowH, setRowH] = useState(31);
  const measureRef = useRef<HTMLTableRowElement>(null);

  const columns = useMemo(() => COLUMNS.filter((c) => !unavailableColumns.includes(c.key)), [unavailableColumns]);

  const visibleRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q
      ? rows.filter((r) => SEARCH_KEYS.some((k) => String(r[k] ?? "").toLowerCase().includes(q)))
      : rows;
    const { key, dir } = sort;
    return [...filtered].sort((a, b) => {
      const av = a[key];
      const bv = b[key];
      const an = av === null || av === undefined || av === "";
      const bn = bv === null || bv === undefined || bv === "";
      if (an && bn) return 0;
      if (an) return 1; // N/A always last
      if (bn) return -1;
      if (typeof av === "number" && typeof bv === "number") return (av - bv) * dir;
      return String(av).localeCompare(String(bv), "en", { numeric: true, sensitivity: "base" }) * dir;
    });
  }, [rows, search, sort]);

  // Virtualised rows: only render what is visible in the scroll box.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight));
    ro.observe(el);
    setViewportH(el.clientHeight);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const h = measureRef.current?.getBoundingClientRect().height;
    if (h && Math.abs(h - rowH) > 0.5) setRowH(h);
  });
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: 0 });
  }, [search, sort, rows]);

  const start = Math.max(0, Math.floor(scrollTop / rowH) - OVERSCAN);
  const end = Math.min(visibleRows.length, Math.ceil((scrollTop + viewportH) / rowH) + OVERSCAN);
  const slice = visibleRows.slice(start, end);

  function toggleSort(key: keyof ContactRow) {
    setSort((s) => (s.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 }));
  }

  return (
    <>
      <div className="table-toolbar">
        <input
          type="search"
          placeholder="Search contacts, companies, owners…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search table"
        />
        <span className="count">
          {visibleRows.length.toLocaleString("en-US")} contacts
        </span>
        <UnaffectedNote fields={unaffected} />
      </div>
      <div className="table-scroll" ref={scrollRef} onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}>
        <table className="data">
          <thead>
            <tr>
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={c.type === "text" || c.type === "date" ? "" : "num"}
                  onClick={() => toggleSort(c.key)}
                  aria-sort={sort.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : "none"}
                >
                  {c.label}
                  <span className="sort-ind">{sort.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : ""}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {start > 0 && (
              <tr aria-hidden style={{ height: start * rowH }}>
                <td colSpan={columns.length} style={{ padding: 0, border: "none" }} />
              </tr>
            )}
            {slice.map((r, i) => (
              <tr
                key={r.id}
                ref={i === 0 ? measureRef : undefined}
                className={selected === r.id ? "selected" : undefined}
                onClick={() => setSelected((s) => (s === r.id ? null : r.id))}
              >
                {columns.map((c) => {
                  const content = formatCell(r, c);
                  const cls = c.type === "text" || c.type === "date" ? undefined : "num";
                  if (c.filter && r[c.key] !== null && r[c.key] !== "") {
                    const value = String(r[c.filter.valueKey] ?? "");
                    const sel = isSelected(filters, c.filter.field, value);
                    return (
                      <td key={c.key} className={cls} title={String(r[c.key] ?? "")}>
                        <button
                          className={`cell-link${sel ? " value-selected" : ""}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onFilter({ field: c.filter!.field, value, label: String(r[c.key]) });
                          }}
                        >
                          {content}
                        </button>
                      </td>
                    );
                  }
                  return (
                    <td key={c.key} className={cls} title={typeof content === "string" ? content : undefined}>
                      {content}
                    </td>
                  );
                })}
              </tr>
            ))}
            {end < visibleRows.length && (
              <tr aria-hidden style={{ height: (visibleRows.length - end) * rowH }}>
                <td colSpan={columns.length} style={{ padding: 0, border: "none" }} />
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
