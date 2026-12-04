// Shapes shared by the API routes and the client.
import type { FilterField } from "./filters";

/** One row of the Pipeline-view contacts table. Only data belonging to the row. */
export interface ContactRow {
  id: string;
  name: string;
  email: string | null;
  companyId: string | null;
  /** Primary company name, or "No primary company recorded". */
  company: string;
  industry: string | null; // dropdown label
  industryValue: string | null; // internal value
  leadStatus: string | null;
  leadStatusValue: string | null;
  owner: string | null;
  ownerId: string | null;
  lifecycle: string | null;
  lifecycleValue: string | null;
  // Activity in the selected date range
  emailsSent: number;
  emailsOpened: number | null; // null = not available (column omitted)
  emailsReplied: number;
  connectedCalls: number;
  unconnectedCalls: number;
  lastContacted: string | null; // ISO; null => "N/A"
  lastReply: string | null;
  daysSinceActivity: number | null;
  // Current state (not range dependent)
  openDeals: number;
  openDealsAmount: number;
  currentDealStage: string | null;
  currentDealStageId: string | null;
  accountStatus: "Active" | "Inactive" | null;
  createdate: string | null;
}

export interface ContactsResponse {
  company: string;
  fetchedAt: string;
  rangeFromMs: number;
  rangeToMs: number;
  /** Compact wire format (Vercel caps responses at 4.5 MB): row i = data[i][j] for key columns[j]. */
  columns: (keyof ContactRow)[];
  data: unknown[][];
  /** Columns the server could not compute reliably (omitted in the UI). */
  unavailableColumns: (keyof ContactRow)[];
  /** Active filters the table cannot honour. */
  unaffected: FilterField[];
}

export interface VolumeResponse {
  company: string;
  measuredAt: string;
  counts: Record<string, number | null>;
  errors: Record<string, string>;
}

export function encodeRows(rows: ContactRow[]): { columns: (keyof ContactRow)[]; data: unknown[][] } {
  const columns = (rows[0] ? Object.keys(rows[0]) : []) as (keyof ContactRow)[];
  return { columns, data: rows.map((r) => columns.map((c) => r[c])) };
}

export function decodeRows(columns: (keyof ContactRow)[], data: unknown[][]): ContactRow[] {
  return data.map((arr) => Object.fromEntries(columns.map((c, j) => [c, arr[j]])) as unknown as ContactRow);
}

// ---------- Pipeline view (top area) ----------

export interface BarItem {
  value: string; // filter value ("" = none)
  label: string;
  count: number;
  /** Optional secondary text, e.g. HubSpot list size. */
  extra?: string;
}

export interface Block<T> {
  data: T;
  /** Active filter fields this block cannot honour → "Not affected by this filter". */
  unaffected: FilterField[];
}

export interface Kpi {
  value: number | null;
  sub?: string;
  unaffected: FilterField[];
}

export interface FunnelStage {
  id: string;
  label: string;
  reached: number;
  /** reached / reached of previous stage; null for the first stage. */
  conversion: number | null;
}

export interface FunnelPipeline {
  id: string;
  label: string;
  cohort: number; // deals created in range in this pipeline
  stages: FunnelStage[];
}

export interface IndustryPerformance {
  value: string;
  label: string;
  won: number;
  lost: number;
  winRate: number | null;
  wonRevenue: number;
}

export interface ActivityRow {
  ownerId: string;
  label: string;
  emailsSent: number;
  connected: number;
  unconnected: number;
  unknown: number;
}

export interface PipelineResponse {
  fetchedAt: string;
  rangeFromMs: number;
  rangeToMs: number;
  kpis: {
    weightedPipeline: Kpi;
    openDealsValue: Kpi;
    closedWonRevenue: Kpi;
    companiesInPipeline: Kpi;
    winRate: Kpi;
    salesVelocityDays: Kpi;
    avgDealNew: Kpi;
    avgDealExisting: Kpi;
  };
  funnel: Block<FunnelPipeline[]>;
  companiesByIndustry: Block<BarItem[]>;
  contactsByLeadStatus: Block<BarItem[]>;
  contactsByOwner: Block<BarItem[]>;
  industryPerformance: Block<IndustryPerformance[]>;
  lists: Block<BarItem[]>;
  /** Per salesperson (Sales seat), activity in the date range. */
  activity: Block<ActivityRow[]> & { emailsAvailable: boolean; salesSeatsAvailable: boolean };
  /** Companies Active / Inactive — last 90 days from today, independent of the date range. */
  accounts: Block<{ active: number; inactive: number }> & { emailsAvailable: boolean };
  warnings: string[];
}
