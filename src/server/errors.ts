export function dbError(error: unknown): string {
  if (!(error instanceof Error)) return "invalid";
  if (error.message === "outdated" || error.message === "setup") return error.message;
  const text = error.message.toLowerCase();
  if (text.includes("gender_mismatch")) return "gender_mismatch";
  if (text.includes("invalid_teacher")) return "invalid_teacher";
  if (text.includes("learner_minor_consent")) return "consent_required";
  if (text.includes("learner_guardian")) return "guardian_required";
  if (text.includes("row-level security") || text.includes("permission denied") || text === "forbidden") {
    return "forbidden";
  }
  if (text.includes("amount_exceeds_due")) return "amount_exceeds_due";
  if (
    text.includes("invalid_amount") ||
    text.includes("invalid_ayah") ||
    text.includes("invalid_range") ||
    text.includes("invalid_hizb") ||
    text.includes("invalid_portion")
  ) {
    return "invalid";
  }
  if (text.includes("one_active") || text.includes("group_members_one_active")) return "already_in_group";
  if (text.includes("email") && (text.includes("unique") || text.includes("duplicate"))) return "email_taken";
  if (text.includes("foreign key") || text.includes("restrict") || text.includes("violates foreign")) return "in_use";
  if (text.includes("home_review_locked")) return "forbidden";
  if (text.includes("has_history") || text.includes("no_delete")) return "has_history";
  if (text.includes("reason_required")) return "reason_required";
  if (text.includes("self_deactivate")) return "self_deactivate";
  if (text.includes("last_admin")) return "last_admin";
  if (text.includes("session_cancelled")) return "session_cancelled";
  if (text.includes("learner not in group")) return "not_in_group";
  if (
    ["consent_required", "confirm_name", "hard_delete_blocked", "guardian_required", "email_taken", "already_open", "missing_service_role", "auth_failed", "home_off", "has_history", "reason_required", "self_deactivate", "last_admin", "session_cancelled", "logo_type", "logo_size"].includes(
      error.message,
    )
  ) {
    return error.message;
  }
  return "invalid";
}
