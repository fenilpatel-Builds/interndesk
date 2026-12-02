import fs from "fs";
import path from "path";
import crypto from "crypto";
import { createAdminClient } from "../supabase/admin";
import { resolveDataFilePath } from "../data/storage-path";

interface StoredOtp {
  code: string;
  expiresAt: number;
  attempts: number;
  createdAt: number;
}

const OTP_EXPIRY_MS = 10 * 60 * 1000; // 10 minutes
const MAX_ATTEMPTS = 5;

// In-memory cache
const memoryCache: Map<string, StoredOtp> = new Map();

const isTestEnv = process.env.NODE_ENV === "test" || Boolean(process.env.VITEST);

// File persistence path for development hot-reloads and serverless runs
const OTP_FILE = resolveDataFilePath(isTestEnv ? "active-otps.test.json" : "active-otps.json");

function ensureDataDir(): void {
  try {
    const dir = path.dirname(OTP_FILE);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  } catch {
    // Non-fatal
  }
}

function loadPersistedOtps(): Record<string, StoredOtp> {
  try {
    ensureDataDir();
    if (fs.existsSync(OTP_FILE)) {
      const content = fs.readFileSync(OTP_FILE, "utf-8");
      return JSON.parse(content);
    }
  } catch {
    // Fall back to memory
  }
  return {};
}

function persistOtps(store: Record<string, StoredOtp>): void {
  try {
    ensureDataDir();
    fs.writeFileSync(OTP_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch {
    // Non-fatal
  }
}

export class OtpStore {
  /**
   * Generates a secure 6-digit numeric OTP and stores it for the email
   */
  public generate(email: string): string {
    const cleanEmail = email.toLowerCase().trim();
    // Cryptographically secure 6-digit code
    const code = crypto.randomInt(100000, 999999).toString();
    const entry: StoredOtp = {
      code,
      expiresAt: Date.now() + OTP_EXPIRY_MS,
      attempts: 0,
      createdAt: Date.now(),
    };

    memoryCache.set(cleanEmail, entry);

    const persisted = loadPersistedOtps();
    persisted[cleanEmail] = entry;
    // Clean up expired entries in file
    const now = Date.now();
    for (const [k, v] of Object.entries(persisted)) {
      if (v.expiresAt < now) {
        delete persisted[k];
      }
    }
    persistOtps(persisted);

    return code;
  }

  /**
   * Validates a provided OTP for the given email
   */
  public verify(
    email: string,
    inputCode: string
  ): { valid: boolean; error?: string } {
    const cleanEmail = email.toLowerCase().trim();
    const cleanCode = inputCode.trim();

    // Check memory first, then disk
    let entry = memoryCache.get(cleanEmail);
    if (!entry) {
      const persisted = loadPersistedOtps();
      entry = persisted[cleanEmail];
      if (entry) {
        memoryCache.set(cleanEmail, entry);
      }
    }

    if (!entry) {
      return {
        valid: false,
        error: "No active verification code found for this email. Please request a new code.",
      };
    }

    if (Date.now() > entry.expiresAt) {
      this.clear(cleanEmail);
      return {
        valid: false,
        error: "Verification code has expired (valid for 10 minutes). Please request a fresh code.",
      };
    }

    if (entry.attempts >= MAX_ATTEMPTS) {
      this.clear(cleanEmail);
      return {
        valid: false,
        error: "Too many failed attempts. For your security, this code was invalidated. Please request a new code.",
      };
    }

    entry.attempts += 1;

    if (entry.code !== cleanCode) {
      // Update attempts
      memoryCache.set(cleanEmail, entry);
      const persisted = loadPersistedOtps();
      persisted[cleanEmail] = entry;
      persistOtps(persisted);

      return {
        valid: false,
        error: `Incorrect verification code. Please check your inbox and try again (${MAX_ATTEMPTS - entry.attempts} attempts remaining).`,
      };
    }

    // Success - consume OTP so it cannot be re-used
    this.clear(cleanEmail);
    return { valid: true };
  }

  /**
   * Retrieves active code for testing assistance / development logs
   */
  public getActiveCode(email: string): string | null {
    const cleanEmail = email.toLowerCase().trim();
    let entry = memoryCache.get(cleanEmail);
    if (!entry) {
      const persisted = loadPersistedOtps();
      entry = persisted[cleanEmail];
    }
    if (entry && Date.now() <= entry.expiresAt) {
      return entry.code;
    }
    return null;
  }

  public hydrateEntry(email: string, entry: StoredOtp): void {
    const cleanEmail = email.toLowerCase().trim();
    memoryCache.set(cleanEmail, entry);
    const persisted = loadPersistedOtps();
    persisted[cleanEmail] = entry;
    persistOtps(persisted);
  }

  public getRawEntry(email: string): StoredOtp | null {
    const cleanEmail = email.toLowerCase().trim();
    let entry = memoryCache.get(cleanEmail) || null;
    if (!entry) {
      const persisted = loadPersistedOtps();
      entry = persisted[cleanEmail] || null;
      if (entry) memoryCache.set(cleanEmail, entry);
    }
    return entry;
  }

  public clear(email: string): void {
    const cleanEmail = email.toLowerCase().trim();
    memoryCache.delete(cleanEmail);
    try {
      const persisted = loadPersistedOtps();
      delete persisted[cleanEmail];
      persistOtps(persisted);
    } catch {
      // Ignored
    }
  }
}

export const otpStore = new OtpStore();

/**
 * Generates an OTP and persists it to Supabase audit_logs so cross-instance serverless
 * invocations can verify codes generated on another instance.
 */
export async function generateOtpCrossInstance(email: string): Promise<string> {
  const cleanEmail = email.toLowerCase().trim();
  const code = otpStore.generate(cleanEmail);
  const entry = otpStore.getRawEntry(cleanEmail);

  if (!isTestEnv && entry) {
    try {
      const adminClient = createAdminClient();
      await adminClient.from("audit_logs").insert({
        actor_role: "SYSTEM",
        action: "OTP_ISSUE",
        entity_type: "AUTH_OTP",
        entity_id: cleanEmail,
        new_status: "ACTIVE",
        metadata: { entry },
      });
    } catch {
      // Non-blocking fallback
    }
  }

  return code;
}

/**
 * Verifies an OTP by syncing the latest OTP state from Supabase audit_logs when available.
 */
export async function verifyOtpCrossInstance(
  email: string,
  inputCode: string
): Promise<{ valid: boolean; error?: string }> {
  const cleanEmail = email.toLowerCase().trim();
  const cleanCode = inputCode.trim();

  if (!isTestEnv) {
    try {
      const adminClient = createAdminClient();
      const { data } = await adminClient
        .from("audit_logs")
        .select("action, created_at, metadata")
        .eq("entity_type", "AUTH_OTP")
        .eq("entity_id", cleanEmail)
        .order("created_at", { ascending: false })
        .limit(1);

      const latest = data?.[0];
      if (latest) {
        const local = otpStore.getRawEntry(cleanEmail);
        const remoteCreatedAt = Date.parse(latest.created_at || "0") || 0;
        const localCreatedAt = local?.createdAt || 0;

        if (latest.action === "OTP_CONSUMED" && remoteCreatedAt >= localCreatedAt) {
          otpStore.clear(cleanEmail);
        } else if (latest.action === "OTP_ISSUE" && latest.metadata?.entry) {
          const remoteEntry = latest.metadata.entry as StoredOtp;
          if (!local || (remoteEntry.createdAt || remoteCreatedAt) > localCreatedAt) {
            otpStore.hydrateEntry(cleanEmail, remoteEntry);
          }
        }
      }
    } catch {
      // Non-blocking fallback to local memory/disk store
    }
  }

  const result = otpStore.verify(cleanEmail, cleanCode);

  if (result.valid && !isTestEnv) {
    try {
      const adminClient = createAdminClient();
      await adminClient.from("audit_logs").insert({
        actor_role: "SYSTEM",
        action: "OTP_CONSUMED",
        entity_type: "AUTH_OTP",
        entity_id: cleanEmail,
        new_status: "CONSUMED",
        metadata: { consumedAt: Date.now() },
      });
    } catch {
      // Non-blocking
    }
  }

  return result;
}
