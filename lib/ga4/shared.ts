// GA4 constants and response types shared by server and client (no secrets, no fetch).
import type { WebsiteField } from "@/lib/filters";
import type { BarItem } from "@/lib/types";

export const WEBSITE_METRICS = {
  sessions: "Visits",
  totalUsers: "Unique visitors",
  screenPageViews: "Pageviews",
  bounceRate: "Bounce rate",
} as const;
export type WebsiteMetric = keyof typeof WEBSITE_METRICS;
export const isWebsiteMetric = (m: string): m is WebsiteMetric => m in WEBSITE_METRICS;
export const PERCENT_METRICS: WebsiteMetric[] = ["bounceRate"];

export interface WebsiteResponse {
  fetchedAt: string;
  rangeFromMs: number;
  rangeToMs: number;
  kpis: Record<WebsiteMetric, number | null>;
  pages: BarItem[]; // pageviews per page, top 10
  devices: BarItem[]; // visits
  browsers: BarItem[];
  sources: BarItem[];
  countries: BarItem[];
}

export interface TrendSeries {
  key: string;
  label: string;
  metric: WebsiteMetric;
  /** Filter field/value this series represents (breakdown), for click-to-filter. */
  field?: WebsiteField;
  value?: string;
  values: (number | null)[];
}

export interface TrendResponse {
  fetchedAt: string;
  /** Monday (yyyy-mm-dd) of each ISO week, oldest first. */
  weeks: string[];
  metrics: WebsiteMetric[];
  breakdown: WebsiteField | null;
  series: TrendSeries[];
}

