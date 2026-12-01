export function isDemoMode(): boolean {
  if (process.env.DEMO_MODE === "true") return true;
  if (process.env.DEMO_MODE === "false") return false;
  if (process.env.NODE_ENV === "production") return false;
  return !process.env.DATABASE_URL;
}

export function siteUrl(): string {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/$/, "");
  if (configured) return configured;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://127.0.0.1:3457";
}

export const DEMO_PASSWORD = "Demo-Access-2026";

export const DEMO_ACCOUNTS = [
  {
    id: "20000000-0000-4000-8000-000000000001",
    email: "super@demo.local",
    role: "super_admin" as const,
  },
  {
    id: "20000000-0000-4000-8000-000000000002",
    email: "admin@demo.local",
    role: "center_admin" as const,
  },
  {
    id: "20000000-0000-4000-8000-000000000003",
    email: "teacher@demo.local",
    role: "teacher" as const,
  },
  {
    id: "20000000-0000-4000-8000-000000000004",
    email: "teacher2@demo.local",
    role: "teacher" as const,
  },
];
