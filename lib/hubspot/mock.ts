// Synthetic snapshot for local UI testing without HubSpot tokens.
// Enabled only when HUBSPOT_MOCK=1 and NODE_ENV !== "production".
import type { Snapshot, HsContact, HsCompany, HsDeal, HsEmail, HsCall } from "./model";

function rng(seed: number) {
  return () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
}

export function mockSnapshot(company: string): Snapshot {
  const r = rng(company === "gvl" ? 7 : 11);
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  const now = Date.now();
  const DAY = 86_400_000;
  const owners = ["Ana Ruiz", "Ben Carter", "Chloe Diaz", "Dan Evans"].map((name, i) => ({
    id: String(100 + i),
    userId: String(900 + i),
    name,
    email: null,
    archived: false,
  }));
  const pipelines = [
    {
      id: "default",
      label: "Sales Pipeline",
      stages: [
        { id: "appointmentscheduled", label: "Appointment Scheduled", displayOrder: 0, probability: 0.2, isClosed: false, isWon: false },
        { id: "qualifiedtobuy", label: "Qualified To Buy", displayOrder: 1, probability: 0.4, isClosed: false, isWon: false },
        { id: "presentationscheduled", label: "Presentation Scheduled", displayOrder: 2, probability: 0.6, isClosed: false, isWon: false },
        { id: "contractsent", label: "Contract Sent", displayOrder: 3, probability: 0.9, isClosed: false, isWon: false },
        { id: "closedwon", label: "Closed Won", displayOrder: 4, probability: 1, isClosed: true, isWon: true },
        { id: "closedlost", label: "Closed Lost", displayOrder: 5, probability: 0, isClosed: true, isWon: false },
      ],
    },
  ];
  const industries = { MEDICAL_DEVICES: "Medical Devices", HOSPITAL_HEALTH_CARE: "Hospital & Health Care", PLASTICS: "Plastics", AUTOMOTIVE: "Automotive" };
  const leadStatus = { TARGET: "Target", CONTACTED: "Contacted", ENGAGED: "Engaged", WON: "Won", LOST_PRICE: "Lost - Price", LOST_TIMING: "Lost - Timing" };
  const lifecycle = { lead: "Lead", marketingqualifiedlead: "Marketing Qualified Lead", opportunity: "Opportunity", customer: "Customer" };

  const companies: HsCompany[] = Array.from({ length: 300 }, (_, i) => ({
    id: String(5000 + i),
    name: `Company ${i + 1}`,
    industry: r() < 0.1 ? null : pick(Object.keys(industries)),
    ownerId: pick(owners).id,
  }));
  const contacts: HsContact[] = Array.from({ length: 3900 }, (_, i) => {
    const primary = r() < 0.85 ? pick(companies).id : null;
    return {
      id: String(i + 1),
      firstname: pick(["Alex", "Sam", "Jordan", "Taylor", "Morgan", "Casey", "Riley"]),
      lastname: pick(["Smith", "Lee", "Brown", "Garcia", "Nguyen", "Patel", "Kim"]) + ` ${i + 1}`,
      email: `contact${i + 1}@example.com`,
      ownerId: r() < 0.9 ? pick(owners).id : null,
      leadStatus: r() < 0.15 ? null : pick(Object.keys(leadStatus)),
      lifecycle: pick(Object.keys(lifecycle)),
      createdate: new Date(now - r() * 900 * DAY).toISOString(),
      primaryCompanyId: primary,
      companyIds: primary ? [primary] : [],
    };
  });
  const stageIds = pipelines[0].stages.map((s) => s.id);
  const deals: HsDeal[] = Array.from({ length: 400 }, (_, i) => {
    const c = pick(contacts);
    const created = now - r() * 400 * DAY;
    const stageId = pick(stageIds);
    return {
      id: String(80000 + i),
      name: `Deal ${i + 1}`,
      amount: Math.round(r() * 90_000 + 5_000),
      pipelineId: "default",
      stageId,
      dealtype: r() < 0.6 ? "newbusiness" : "existingbusiness",
      createdate: new Date(created).toISOString(),
      closedate: new Date(created + r() * 120 * DAY).toISOString(),
      ownerId: c.ownerId,
      contactIds: [c.id],
      companyIds: c.primaryCompanyId ? [c.primaryCompanyId] : [],
      enteredStage: { [stageId]: new Date(created).toISOString() },
    };
  });
  const emails: HsEmail[] = Array.from({ length: 12000 }, (_, i) => ({
    id: String(i),
    ts: now - r() * 400 * DAY,
    direction: r() < 0.8 ? "EMAIL" : "INCOMING_EMAIL",
    ownerId: pick(owners).id,
    contactIds: [pick(contacts).id],
    opened: null,
  }));
  const calls: HsCall[] = Array.from({ length: 5000 }, (_, i) => {
    const label = pick(["Connected", "No answer", "Busy", "Left voicemail", "Left live message", null]);
    return {
      id: String(i),
      ts: now - r() * 400 * DAY,
      direction: r() < 0.85 ? "OUTBOUND" : "INBOUND",
      outcome: label === "Connected" ? "connected" : label === null || label === "Left live message" ? "unknown" : "unconnected",
      dispositionLabel: label,
      ownerId: pick(owners).id,
      contactIds: [pick(contacts).id],
    };
  });
  return {
    company,
    fetchedAt: new Date().toISOString(),
    durationMs: 0,
    requestCount: 0,
    owners,
    pipelines,
    labels: { leadStatus, industry: industries, lifecycle, dealtype: { newbusiness: "New Business", existingbusiness: "Existing Business" } },
    contacts,
    companies,
    deals,
    emails,
    calls,
    lists: [
      { id: "1", name: "Mock list A", size: 900, processingType: "DYNAMIC", memberIds: contacts.slice(0, 900).map((c) => c.id) },
      { id: "2", name: "Mock list B", size: 300, processingType: "MANUAL", memberIds: contacts.slice(500, 800).map((c) => c.id) },
    ],
    salesOwnerIds: owners.slice(0, 3).map((o) => o.id),
    emailsAvailable: true,
    warnings: ["MOCK DATA — HUBSPOT_MOCK=1"],
  };
}
