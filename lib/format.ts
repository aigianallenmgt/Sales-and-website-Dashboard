// Number formatting (en-US). Amounts are shown in the HubSpot account currency,
// assumed USD.
const money0 = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const moneyCompact = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  notation: "compact",
  maximumFractionDigits: 1,
});
const int = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });
const pct = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 0 });

export const fmtMoney = (v: number | null) => (v === null ? "—" : money0.format(v));
export const fmtMoneyCompact = (v: number | null) => (v === null ? "—" : Math.abs(v) < 10_000 ? money0.format(v) : moneyCompact.format(v));
export const fmtInt = (v: number | null) => (v === null ? "—" : int.format(v));
export const fmtPct = (v: number | null) => (v === null ? "—" : pct.format(v));
export const fmtDays = (v: number | null) => (v === null ? "—" : `${int.format(v)} days`);
