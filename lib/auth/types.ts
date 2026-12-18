import type { UserTypeTagId } from "@/data/user-type-tags";

export type AccountType = "fan" | "athlete" | "coach" | "gym_owner" | "partner";
export type UserRole = "user" | "admin";

export type StoredUser = {
  id: string;
  email: string;
  password: string;
  fullName: string;
  username: string;
  accountType: AccountType;
  role: UserRole;
  gender: string;
  dateOfBirth: string;
  gym: string;
  city: string;
  bio: string;
  /** Admin-assigned portal tags (fighter, coach, staff, …). */
  assignedTags: UserTypeTagId[];
  /** When true, the member must set a new password before using the site. */
  mustChangePassword?: boolean;
  createdAt: string;
};

export type UserProfile = Omit<StoredUser, "password">;

export type RegisterInput = {
  firstName: string;
  middleName?: string;
  lastName: string;
  gender: string;
  dateOfBirth: string;
  username: string;
  email: string;
  password: string;
  accountType: AccountType;
  phone?: string;
  country?: string;
  city?: string;
  bio?: string;
  /** Client + server: required registration acknowledgments */
  accuracyConfirmed?: boolean;
  privacyAcknowledged?: boolean;
  termsAccepted?: boolean;
  /** Optional marketing preference — must never block registration */
  marketingOptIn?: boolean;
};

export type ProfileUpdateInput = {
  fullName: string;
  /** Leave out on self-service saves: only administrators may change account type. */
  accountType?: AccountType;
  gym: string;
  city: string;
  bio: string;
};

export type AdminUserUpdateInput = {
  fullName: string;
  username: string;
  email: string;
  accountType: AccountType;
  role: UserRole;
  gym: string;
  city: string;
  bio: string;
  phone?: string;
  country?: string;
};

export type AdminCreateMemberInput = {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  password: string;
  dateOfBirth: string;
  username?: string;
  gender?: string;
  accountType?: AccountType;
  role?: UserRole;
  assignedTags?: UserTypeTagId[];
  mustChangePassword?: boolean;
  city?: string;
  country?: string;
};

export const accountTypeLabels: Record<AccountType, string> = {
  fan: "Fan",
  athlete: "Athlete",
  coach: "Coach",
  gym_owner: "Gym Owner",
  partner: "Partner",
};

export function migrateAccountType(value: string): AccountType {
  switch (value) {
    case "fighter":
      return "athlete";
    case "gym":
      return "gym_owner";
    case "official":
      return "coach";
    case "media":
      return "partner";
    default:
      return value as AccountType;
  }
}
