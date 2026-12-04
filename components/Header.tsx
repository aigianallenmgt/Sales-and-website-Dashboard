"use client";

import { COMPANIES, COMPANY_KEYS, type CompanyKey } from "@/lib/companies";
import { RANGE_LABELS, toISODate, type RangePreset, type RangeState } from "@/lib/range";

export type ViewKey = "pipeline" | "website";

export interface Logos {
  allen: string | null;
  gvl: string | null;
  northstar: string | null;
}

interface Props {
  logos: Logos;
  company: CompanyKey;
  view: ViewKey;
  range: RangeState;
  lastUpdated: string | null;
  onCompany: (c: CompanyKey) => void;
  onView: (v: ViewKey) => void;
  onRange: (r: RangeState) => void;
}

const PRESETS: { key: RangePreset; label: string }[] = [
  { key: "7d", label: "7d" },
  { key: "30d", label: "30d" },
  { key: "90d", label: "90d" },
  { key: "year", label: "Year" },
  { key: "custom", label: "Custom" },
];

function Logo({ src, text }: { src: string | null; text: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img className="logo-img" src={src} alt={text} /> : <span className="logo-text">{text}</span>;
}

export default function Header(p: Props) {
  const today = toISODate(new Date());
  function pickPreset(key: RangePreset) {
    if (key === "custom") {
      const from = p.range.from ?? toISODate(new Date(Date.now() - 29 * 86_400_000));
      const to = p.range.to ?? today;
      p.onRange({ preset: "custom", from, to });
    } else {
      p.onRange({ preset: key });
    }
  }

  return (
    <header className="header">
      <div className="header-left">
        <Logo src={p.logos.allen} text="Allen MGT" />
        <span className="logo-sep" aria-hidden />
        <Logo src={p.logos[p.company]} text={COMPANIES[p.company].name} />
        {p.lastUpdated && (
          <span className="last-updated" title="Time of the HubSpot data snapshot">
            Last updated {new Date(p.lastUpdated).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short" })}
          </span>
        )}
      </div>

      <div className="header-right">
        <div className="seg" role="group" aria-label="Date range" title={RANGE_LABELS[p.range.preset]}>
          {PRESETS.map((x) => (
            <button key={x.key} aria-pressed={p.range.preset === x.key} onClick={() => pickPreset(x.key)}>
              {x.label}
            </button>
          ))}
        </div>
        {p.range.preset === "custom" && (
          <>
            <input
              className="date-input"
              type="date"
              value={p.range.from ?? ""}
              max={today}
              onChange={(e) => p.onRange({ ...p.range, from: e.target.value })}
              aria-label="From date"
            />
            <input
              className="date-input"
              type="date"
              value={p.range.to ?? ""}
              max={today}
              onChange={(e) => p.onRange({ ...p.range, to: e.target.value })}
              aria-label="To date"
            />
          </>
        )}

        <div className="seg" role="group" aria-label="Company">
          {COMPANY_KEYS.map((k) => (
            <button key={k} aria-pressed={p.company === k} onClick={() => p.onCompany(k)}>
              {COMPANIES[k].name}
            </button>
          ))}
        </div>

        <div className="seg" role="group" aria-label="View">
          <button aria-pressed={p.view === "pipeline"} onClick={() => p.onView("pipeline")}>
            Pipeline
          </button>
          <button aria-pressed={p.view === "website"} onClick={() => p.onView("website")}>
            Website
          </button>
        </div>

        <button
          className="logout"
          onClick={async () => {
            await fetch("/api/auth/logout", { method: "POST" });
            window.location.href = "/login";
          }}
        >
          Sign out
        </button>
      </div>
    </header>
  );
}
