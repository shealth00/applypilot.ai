/** Mirrors `ApplicationStatus` in `src/applypilot/domain.py` (subset used in UI). */

export type ApplicationStatus =
  | "draft"
  | "applied"
  | "screening"
  | "interview"
  | "offer"
  | "rejected"
  | "withdrawn"
  | "accepted";

export type ApplicationRow = {
  id: string;
  company: string;
  role: string;
  source: string;
  appliedOn: string;
  status: ApplicationStatus;
};

export const sampleApplications: ApplicationRow[] = [
  {
    id: "1",
    company: "Example Labs",
    role: "Senior Engineer",
    source: "Company site",
    appliedOn: "2026-04-01",
    status: "interview",
  },
  {
    id: "2",
    company: "Northwind",
    role: "Product Designer",
    source: "Referral",
    appliedOn: "2026-04-03",
    status: "applied",
  },
  {
    id: "3",
    company: "Contoso",
    role: "ML Engineer",
    source: "LinkedIn",
    appliedOn: "2026-03-20",
    status: "offer",
  },
];
