import { describe, it, expect, afterEach } from "vitest";
import { credentialsStore } from "../src/lib/auth/credentials-store";
import { otpStore } from "../src/lib/auth/otp-store";

describe("Legacy Account Authentication, Profile Sync & OTP Flows", () => {
  const testEmail = `legacy-regression-${Date.now()}@akashtechnolabs.com`;

  afterEach(() => {
    credentialsStore.delete(testEmail);
    otpStore.clear(testEmail);
  });

  it("authenticates existing legacy accounts cleanly", () => {
    expect(credentialsStore.authenticate("akash@akashtechnolabs.com", "password123")?.email).toBe(
      "akash@akashtechnolabs.com"
    );
    expect(credentialsStore.authenticate("fenil.patel@akashtechnolabs.com", "student123")?.email).toBe(
      "fenil.patel@akashtechnolabs.com"
    );
    expect(credentialsStore.authenticate("hellyleuva.29@gmail.com", "student123")?.email).toBe(
      "hellyleuva.29@gmail.com"
    );
  });

  it("ensureProfile never overwrites an existing account password hash", () => {
    const initial = credentialsStore.register({
      email: testEmail,
      password: "OriginalUserPass!99",
      name: "Original User",
      role: "STUDENT",
    });

    // Simulate roster sync or OTP login profile ensure
    const ensured = credentialsStore.ensureProfile({
      email: testEmail,
      name: "Original User Updated",
      role: "STUDENT",
      organizationId: "org-akash-01",
    });

    expect(ensured.passwordHash).toBe(initial.passwordHash);
    expect(ensured.salt).toBe(initial.salt);
    expect(credentialsStore.authenticate(testEmail, "OriginalUserPass!99")?.name).toBe(
      "Original User Updated"
    );
  });

  it("register updates password cleanly when performing password reset", () => {
    credentialsStore.register({
      email: testEmail,
      password: "OldPassword!1",
      name: "Reset Target",
      role: "STUDENT",
    });

    credentialsStore.register({
      email: testEmail,
      password: "NewResetPassword!2",
      name: "Reset Target",
      role: "STUDENT",
    });

    expect(credentialsStore.authenticate(testEmail, "OldPassword!1")).toBeNull();
    expect(credentialsStore.authenticate(testEmail, "NewResetPassword!2")?.email).toBe(testEmail);
  });

  it("otpStore.verify returns explicit { valid: false } on invalid code and consumes on valid code", () => {
    const code = otpStore.generate(testEmail);
    const invalidRes = otpStore.verify(testEmail, "000000");
    if (code !== "000000") {
      expect(invalidRes.valid).toBe(false);
    }

    const validRes = otpStore.verify(testEmail, code);
    expect(validRes.valid).toBe(true);

    // Code must be consumed after valid verification
    const replayRes = otpStore.verify(testEmail, code);
    expect(replayRes.valid).toBe(false);
  });

  it("applyRemoteEvents synchronizes newer remote registrations and password updates", () => {
    const remoteAccount = {
      id: "usr-remote-1",
      email: testEmail,
      passwordHash: "deadbeef",
      salt: "cafebabe",
      name: "Remote Lambda User",
      role: "STUDENT" as const,
      createdAt: new Date(Date.now() + 5000).toISOString(),
    };

    credentialsStore.applyRemoteEvents([
      {
        action: "ACCOUNT_UPSERT",
        entity_id: testEmail,
        created_at: remoteAccount.createdAt,
        metadata: { account: remoteAccount },
      },
    ]);

    const found = credentialsStore.findByEmail(testEmail);
    expect(found?.name).toBe("Remote Lambda User");
    expect(found?.passwordHash).toBe("deadbeef");
  });
});
