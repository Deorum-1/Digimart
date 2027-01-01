import assert from "node:assert/strict";
import { test } from "node:test";
import {
  verifyGoogleIdentityToken,
  type GoogleTokenVerifier,
} from "../src/services/google-identity.js";
import {
  resolveGoogleCustomer,
  type GoogleCustomerAccount,
  type GoogleCustomerStore,
} from "../src/services/google-customer.js";

test("Google identity verification binds the configured audience and normalizes verified claims", async () => {
  let received: [string, string] | undefined;
  const verifyToken: GoogleTokenVerifier = async (token, audience) => {
    received = [token, audience];
    return {
      sub: "google-subject",
      email: "Customer@Example.Test",
      email_verified: true,
      given_name: "Customer",
      family_name: "Example",
    };
  };

  const identity = await verifyGoogleIdentityToken(
    "signed-id-token",
    "configured-client-id",
    verifyToken,
  );

  assert.deepEqual(received, ["signed-id-token", "configured-client-id"]);
  assert.deepEqual(identity, {
    subject: "google-subject",
    email: "customer@example.test",
    firstName: "Customer",
    lastName: "Example",
  });
});

test("Google identity verification rejects missing or unverified email claims", async () => {
  for (const claims of [
    { sub: "google-subject", email: "customer@example.test", email_verified: false },
    { sub: "google-subject", email_verified: true },
    { email: "customer@example.test", email_verified: true },
  ]) {
    await assert.rejects(
      verifyGoogleIdentityToken(
        "signed-id-token",
        "configured-client-id",
        async () => claims,
      ),
      /verified claims/,
    );
  }
});

test("Google identity verification refuses an empty configured client ID", async () => {
  await assert.rejects(
    verifyGoogleIdentityToken("signed-id-token", "", async () => undefined),
    /not configured/,
  );
});

test("Google sign-in reuses an existing account without changing its credentials or role", async () => {
  const existing: GoogleCustomerAccount & { passwordHash: string } = {
    id: "customer-1",
    email: "customer@example.test",
    firstName: "Existing",
    lastName: "Customer",
    passwordHash: "existing-password-hash",
    role: "CUSTOMER",
    isActive: true,
    isDeleted: false,
  };
  let createCalled = false;
  const store: GoogleCustomerStore = {
    findByEmail: async () => existing,
    create: async () => {
      createCalled = true;
      throw new Error("should not create");
    },
  };

  const account = await resolveGoogleCustomer(
    {
      email: existing.email,
      firstName: "Google",
      lastName: "Profile",
    },
    store,
  );

  assert.equal(account, existing);
  assert.equal((account as typeof existing).passwordHash, existing.passwordHash);
  assert.equal(account.role, existing.role);
  assert.equal(createCalled, false);
});

test("Google sign-in creates a customer with a random local credential hash", async () => {
  let created: Parameters<GoogleCustomerStore["create"]>[0] | undefined;
  const account: GoogleCustomerAccount = {
    id: "new-customer",
    email: "new@example.test",
    firstName: "New",
    lastName: "Customer",
    role: "CUSTOMER",
    isActive: true,
    isDeleted: false,
  };
  const store: GoogleCustomerStore = {
    findByEmail: async () => undefined,
    create: async (input) => {
      created = input;
      return account;
    },
  };

  const result = await resolveGoogleCustomer(
    {
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
    },
    store,
  );

  assert.equal(result, account);
  assert.equal(created?.email, account.email);
  assert.equal(created?.firstName, account.firstName);
  assert.equal(created?.lastName, account.lastName);
  assert.equal(created?.emailVerifiedAt instanceof Date, true);
  assert.ok(created?.passwordHash);
  assert.match(created?.passwordHash ?? "", /^\$2[aby]\$/);
});

test("Google sign-in safely reuses an account created during a unique-email race", async () => {
  const account: GoogleCustomerAccount = {
    id: "raced-customer",
    email: "race@example.test",
    firstName: "Race",
    lastName: "Customer",
    role: "CUSTOMER",
    isActive: true,
    isDeleted: false,
  };
  let lookups = 0;
  const store: GoogleCustomerStore = {
    findByEmail: async () => (++lookups === 1 ? undefined : account),
    create: async () => {
      throw new Error("unique email conflict");
    },
  };

  const result = await resolveGoogleCustomer(
    {
      email: account.email,
      firstName: account.firstName,
      lastName: account.lastName,
    },
    store,
  );

  assert.equal(result, account);
  assert.equal(lookups, 2);
});
