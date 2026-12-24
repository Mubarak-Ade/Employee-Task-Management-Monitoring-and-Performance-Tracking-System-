export type AccountStatusValue = "active" | "pending_activation" | "inactive";

export function accountStatus(user: {
  isActive: boolean;
  hasPassword: boolean;
}): AccountStatusValue {
  if (!user.isActive) return "inactive";
  if (!user.hasPassword) return "pending_activation";
  return "active";
}
