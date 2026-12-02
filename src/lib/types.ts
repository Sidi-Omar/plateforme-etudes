import type { Pace } from "@/modules/quran/evaluation";
import type { LearnerLevel } from "@/modules/quran/levels";

export type Role = "super_admin" | "center_admin" | "teacher" | "guardian" | "learner";
export type LearnerKind = "child" | "adult";
export type Gender = "male" | "female";
export type LearnerStatus = "active" | "paused" | "withdrawn";
export type BillingMode = "individual" | "household";
export type GroupGender = "male" | "female" | "mixed";
export type AttendanceStatus = "present" | "absent" | "late" | "excused";
export type MemoKind = "new" | "revision";
export type Appreciation = "excellent" | "good" | "acceptable" | "weak";

export type Profile = {
  id: string;
  establishmentId: string | null;
  role: Role;
  fullName: string;
  fullNameAr: string | null;
  phone: string | null;
  active: boolean;
};

export type Riwayah = "warsh" | "hafs";

export type Establishment = {
  id: string;
  name: string;
  nameAr: string | null;
  city: string | null;
  timezone: string;
  currency: string;
  riwayah: Riwayah;
  active: boolean;
  logoPath: string | null;
  motto: string | null;
};

export type Learner = {
  id: string;
  establishmentId: string;
  establishmentName: string;
  establishmentNameAr: string | null;
  kind: LearnerKind;
  guardianId: string | null;
  guardianName: string | null;
  guardianNameAr: string | null;
  householdFeeMad: number | null;
  fullName: string;
  fullNameAr: string;
  gender: Gender;
  birthDate: string | null;
  phone: string | null;
  startingLevel: string | null;
  acquiredHizbs: number | null;
  acquiredDirection: "asc" | "desc";
  paceDenominator: Pace;
  enrollmentDate: string;
  leftOn: string | null;
  status: LearnerStatus;
  billingMode: BillingMode;
  monthlyFeeMad: number;
  /** Named fee of the centre (EX-06), null = free amount. */
  feeTierId?: string | null;
  feeTierFr?: string | null;
  feeTierAr?: string | null;
  guardianConsent: boolean;
  guardianConsentAt: string | null;
  notes: string | null;
  groups: { id: string; name: string; nameAr: string | null }[];
  level: LearnerLevel;
};

export type Guardian = {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  phone: string;
  email: string | null;
  monthlyFeeMad: number | null;
  active: boolean;
  children: number;
  payments: number;
  profileId: string | null;
};

export type GroupSlot = { weekday: number; start: string; end: string };

export type GroupSummary = {
  id: string;
  name: string;
  nameAr: string | null;
  level: string | null;
  teacherId: string | null;
  teacherName: string | null;
  teacherNameAr: string | null;
  genderRestriction: GroupGender;
  active: boolean;
  memberCount: number;
  slots: GroupSlot[];
};

export type Teacher = {
  id: string;
  fullName: string;
  fullNameAr: string | null;
  phone: string | null;
  email: string | null;
  active: boolean;
  /** False when the person has no login (center_staff). */
  login?: boolean;
  /** Free-text function: professor, supervisor, apprentice, or anything else. */
  duty?: string | null;
};

export type MemoRow = {
  id: string;
  learnerId: string;
  loggedOn: string;
  kind: MemoKind;
  unit: "ayah" | "hizb";
  surahStart: number | null;
  ayahStart: number | null;
  surahEnd: number | null;
  ayahEnd: number | null;
  hizbNumber: number | null;
  thumnStart: number | null;
  thumnEnd: number | null;
  appreciation: Appreciation | null;
  notes: string | null;
  learnerName: string;
  learnerNameAr: string;
};

export type PaymentRow = {
  id: string;
  receiptNumber: string;
  amountMad: number;
  method: "cash" | "transfer";
  paidOn: string;
  payerName: string;
  cancelled: boolean;
  cancelReason: string | null;
};
