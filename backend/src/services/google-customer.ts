import bcrypt from "bcryptjs";
import { randomBytes } from "node:crypto";
import type { GoogleIdentity } from "./google-identity.js";

export interface GoogleCustomerAccount {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: string;
  isActive: boolean;
  isDeleted: boolean;
}

export interface GoogleCustomerStore {
  findByEmail: (email: string) => Promise<GoogleCustomerAccount | undefined>;
  create: (account: {
    email: string;
    passwordHash: string;
    firstName: string;
    lastName: string;
    emailVerifiedAt: Date;
  }) => Promise<GoogleCustomerAccount>;
}

export const resolveGoogleCustomer = async (
  identity: Pick<GoogleIdentity, "email" | "firstName" | "lastName">,
  store: GoogleCustomerStore,
) => {
  const existing = await store.findByEmail(identity.email);
  if (existing) return existing;

  const passwordHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);
  try {
    return await store.create({
      email: identity.email,
      passwordHash,
      firstName: identity.firstName,
      lastName: identity.lastName,
      emailVerifiedAt: new Date(),
    });
  } catch (error) {
    // A concurrent registration may win the unique-email race. Reuse that
    // account only after looking it up; do not overwrite its credentials.
    const concurrentAccount = await store.findByEmail(identity.email);
    if (!concurrentAccount) throw error;
    return concurrentAccount;
  }
};
