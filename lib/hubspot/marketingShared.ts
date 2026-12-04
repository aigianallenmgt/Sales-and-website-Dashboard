// Marketing email shapes shared by server and client.
import type { FilterField } from "@/lib/filters";

/**
 * Attribution model used for campaign revenue (HubSpot campaigns revenue report).
 * Change here to use another of HubSpot's models (e.g. FIRST_INTERACTION, U_SHAPED).
 */
export const ATTRIBUTION_MODEL = "LINEAR";
export const ATTRIBUTION_LABELS: Record<string, string> = {
  LINEAR: "Linear (HubSpot default)",
  FIRST_INTERACTION: "First interaction",
  LAST_INTERACTION: "Last interaction",
  FULL_PATH: "Full path",
  U_SHAPED: "U-shaped",
  W_SHAPED: "W-shaped",
  TIME_DECAY: "Time decay",
  J_SHAPED: "J-shaped",
  INVERSE_J_SHAPED: "Inverse J-shaped",
};

export interface MarketingEmailRow {
  id: string;
  name: string;
  publishDate: string | null;
  campaignId: string; // "" = none
  campaignName: string;
  sent: number;
  delivered: number;
  opens: number;
  clicks: number;
  unsubscribed: number;
  /** clicks ÷ opens */
  ctor: number | null;
  /** unsubscribed ÷ delivered */
  unsubscribeRate: number | null;
}

export interface CampaignRevenueRow {
  id: string;
  name: string;
  revenue: number;
  deals: number;
  contacts: number;
  currency: string;
}

export interface MarketingResponse {
  attributionModel: string;
  kpis: {
    ctor: number | null;
    unsubscribeRate: number | null;
    attributedRevenue: number;
    emailsSent: number;
    campaigns: number;
  };
  emails: MarketingEmailRow[];
  campaigns: CampaignRevenueRow[];
  /** Active filters this section cannot honour (everything except campaign). */
  unaffected: FilterField[];
}
