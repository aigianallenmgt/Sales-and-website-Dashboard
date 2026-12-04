// Normalised, compact snapshot of one HubSpot account. Everything the
// dashboard shows is computed server-side from this object.

export type CallOutcome = "connected" | "unconnected" | "unknown";

export interface HsOwner {
  id: string;
  userId: string | null;
  name: string;
  email: string | null;
  archived: boolean;
}

export interface HsStage {
  id: string;
  label: string;
  displayOrder: number;
  probability: number | null; // 0..1
  isClosed: boolean;
  isWon: boolean; // closed with probability 1
}

export interface HsPipeline {
  id: string;
  label: string;
  stages: HsStage[];
}

export interface HsContact {
  id: string;
  firstname: string | null;
  lastname: string | null;
  email: string | null;
  ownerId: string | null;
  leadStatus: string | null;
  lifecycle: string | null;
  createdate: string | null;
  primaryCompanyId: string | null;
  companyIds: string[]; // all associated companies (used for Active accounts)
}

export interface HsCompany {
  id: string;
  name: string | null;
  industry: string | null;
  ownerId: string | null;
}

export interface HsDeal {
  id: string;
  name: string | null;
  amount: number | null;
  pipelineId: string | null;
  stageId: string | null;
  dealtype: string | null;
  createdate: string | null;
  closedate: string | null;
  ownerId: string | null;
  contactIds: string[];
  companyIds: string[];
  /** stageId -> ISO date the deal entered that stage (from date-entered properties). */
  enteredStage: Record<string, string>;
}

export interface HsEmail {
  id: string;
  ts: number; // hs_timestamp epoch ms
  direction: string | null; // EMAIL | INCOMING_EMAIL | FORWARDED_EMAIL ...
  ownerId: string | null;
  contactIds: string[];
  opened: boolean | null; // null = not reliable / unknown
}

export interface HsCall {
  id: string;
  ts: number;
  direction: string | null; // INBOUND | OUTBOUND
  outcome: CallOutcome;
  dispositionLabel: string | null;
  ownerId: string | null;
  contactIds: string[];
}

export interface HsList {
  id: string;
  name: string;
  /** hs_list_size as reported by HubSpot. */
  size: number | null;
  processingType: string; // MANUAL | DYNAMIC | SNAPSHOT
  memberIds: string[]; // contact ids
}

export interface Snapshot {
  company: string;
  fetchedAt: string;
  durationMs: number;
  requestCount: number;
  owners: HsOwner[];
  pipelines: HsPipeline[];
  /** property -> internal value -> label */
  labels: {
    leadStatus: Record<string, string>;
    industry: Record<string, string>;
    lifecycle: Record<string, string>;
    dealtype: Record<string, string>;
  };
  contacts: HsContact[];
  companies: HsCompany[];
  deals: HsDeal[];
  emails: HsEmail[];
  calls: HsCall[];
  /** Contact lists (segments) with memberships. */
  lists: HsList[];
  /** Owner ids of users holding a Sales seat (seatNames "sales-*"); null = Users API unavailable. */
  salesOwnerIds: string[] | null;
  /** False when logged emails could not be read (e.g. missing scope). */
  emailsAvailable: boolean;
  /** Notes about data that could not be loaded (missing scopes etc.). */
  warnings: string[];
}
