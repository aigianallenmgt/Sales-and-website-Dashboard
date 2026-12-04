// Shapes shared by the API routes and the client.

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
