import crypto from "crypto";
import { createAdminClient } from "../supabase/admin";
import type { SmtpSenderOverride } from "../documents/attachment-helpers";

export interface StoredSmtpSettings extends SmtpSenderOverride {
  host: string;
  port: number;
  user: string;
  pass: string;
  fromName: string;
  updatedBy: string;
  updatedAt: string;
}

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const CACHE_TTL_MS = 30_000;

let cachedSettings: StoredSmtpSettings | null = null;
let cachedCleared = false;
let cacheLoadedAt = 0;

function deriveEncryptionKey(): Buffer {
  const secret =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SESSION_SECRET?.trim() ||
    "interndesk_smtp_fallback_secret_2026";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptSmtpPayload(payload: StoredSmtpSettings): string {
  const key = deriveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(payload), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64")}:${tag.toString("base64")}:${encrypted.toString("base64")}`;
}

export function decryptSmtpPayload(token: string): StoredSmtpSettings | null {
  try {
    const parts = String(token || "").split(":");
    if (parts.length !== 3) return null;
    const iv = Buffer.from(parts[0], "base64");
    const tag = Buffer.from(parts[1], "base64");
    const ciphertext = Buffer.from(parts[2], "base64");
    const key = deriveEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plain = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
    const parsed = JSON.parse(plain) as StoredSmtpSettings;
    if (parsed && parsed.user && parsed.pass) {
      return parsed;
    }
  } catch {
    return null;
  }
  return null;
}

export function getCachedStoredSmtpConfigSync(): StoredSmtpSettings | null {
  if (cachedCleared) return null;
  return cachedSettings;
}

export function clearSmtpStoreForTesting(): void {
  cachedSettings = null;
  cachedCleared = false;
  cacheLoadedAt = 0;
}

export async function getStoredSmtpConfig(forceRefresh: boolean = false): Promise<StoredSmtpSettings | null> {
  const now = Date.now();
  if (!forceRefresh && cacheLoadedAt > 0 && now - cacheLoadedAt < CACHE_TTL_MS) {
    return cachedCleared ? null : cachedSettings;
  }

  if (isTestEnv) {
    return cachedCleared ? null : cachedSettings;
  }

  try {
    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from("audit_logs")
      .select("new_status, metadata, created_at")
      .eq("entity_type", "SMTP_SETTINGS_CONFIG")
      .order("created_at", { ascending: false })
      .limit(1);

    if (!error && Array.isArray(data) && data.length > 0) {
      const latest = data[0] as {
        new_status?: string;
        metadata?: { encryptedPayload?: string };
      };
      if (latest.new_status === "CLEARED") {
        cachedSettings = null;
        cachedCleared = true;
        cacheLoadedAt = now;
        return null;
      }

      if (latest.metadata?.encryptedPayload) {
        const decrypted = decryptSmtpPayload(latest.metadata.encryptedPayload);
        if (decrypted) {
          cachedSettings = decrypted;
          cachedCleared = false;
          cacheLoadedAt = now;
          return decrypted;
        }
      }
    }
  } catch {
    // Fall back to in-memory cache if Supabase query fails
  }

  cacheLoadedAt = now;
  return cachedCleared ? null : cachedSettings;
}

export async function saveStoredSmtpConfig(
  input: SmtpSenderOverride,
  updatedBy: string
): Promise<{ saved: StoredSmtpSettings; persistedToSupabase: boolean }> {
  const host = (input.host || "smtp.gmail.com").trim();
  const port = Number(input.port) || 465;
  const user = (input.user || "").trim();
  const rawPass = (input.pass || "").trim();
  const pass = host.toLowerCase().includes("gmail")
    ? rawPass.replace(/\s+/g, "")
    : rawPass;
  const fromName = (input.fromName || "Akash Technolabs").trim();

  const saved: StoredSmtpSettings = {
    host,
    port,
    user,
    pass,
    fromName,
    updatedBy,
    updatedAt: new Date().toISOString(),
  };

  cachedSettings = saved;
  cachedCleared = false;
  cacheLoadedAt = Date.now();

  if (isTestEnv) {
    return { saved, persistedToSupabase: false };
  }

  let persistedToSupabase = false;
  try {
    const adminClient = createAdminClient();
    const encryptedPayload = encryptSmtpPayload(saved);
    const { error } = await adminClient.from("audit_logs").insert({
      actor_role: "ADMIN",
      action: "SMTP_SETTINGS_UPDATE",
      entity_type: "SMTP_SETTINGS_CONFIG",
      entity_id: "default_institute_smtp",
      new_status: "ACTIVE",
      metadata: {
        encryptedPayload,
        host,
        port,
        fromName,
        updatedBy,
        updatedAt: saved.updatedAt,
      },
    });
    if (!error) {
      persistedToSupabase = true;
    }
  } catch {
    persistedToSupabase = false;
  }

  return { saved, persistedToSupabase };
}

export async function clearStoredSmtpConfig(clearedBy: string): Promise<void> {
  cachedSettings = null;
  cachedCleared = true;
  cacheLoadedAt = Date.now();

  if (isTestEnv) return;

  try {
    const adminClient = createAdminClient();
    await adminClient.from("audit_logs").insert({
      actor_role: "ADMIN",
      action: "SMTP_SETTINGS_CLEAR",
      entity_type: "SMTP_SETTINGS_CONFIG",
      entity_id: "default_institute_smtp",
      new_status: "CLEARED",
      metadata: {
        clearedBy,
        clearedAt: new Date().toISOString(),
      },
    });
  } catch {
    // Non-fatal
  }
}
