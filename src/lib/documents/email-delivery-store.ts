import fs from "fs";
import path from "path";
import { resolveDataFilePath } from "../data/storage-path";
import { createAdminClient } from "../supabase/admin";

export type EmailDeliveryStatus = "DELIVERED" | "SENT" | "FAILED" | "MISSING_EMAIL" | "INVALID_EMAIL";

export interface EmailDeliveryRecord {
  id: string;
  batchId: string;
  candidateId?: string;
  candidateName: string;
  recipientEmail: string;
  documentNumber?: string;
  documentTitle: string;
  templateType: string;
  emailSubject: string;
  emailMessage: string;
  pdfFilename?: string;
  status: EmailDeliveryStatus;
  provider: "SMTP" | "RESEND" | "EMAILJS" | "NONE";
  providerMessageId?: string;
  errorMessage?: string;
  sentBy: string;
  sentAt: string;
}

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const HISTORY_FILE = resolveDataFilePath(
  isTestEnv ? "email-delivery-history.test.json" : "email-delivery-history.json"
);

function ensureDir() {
  const dir = path.dirname(HISTORY_FILE);
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Non-fatal
    }
  }
}

let memoryCache: EmailDeliveryRecord[] | null = null;

function loadFromDisk(): EmailDeliveryRecord[] {
  try {
    ensureDir();
    if (!fs.existsSync(HISTORY_FILE)) {
      return memoryCache || [];
    }
    const raw = fs.readFileSync(HISTORY_FILE, "utf-8");
    if (!raw.trim()) return memoryCache || [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryCache = parsed;
      return parsed;
    }
  } catch {
    // Fallback to memoryCache
  }
  return memoryCache || [];
}

function saveToDisk(records: EmailDeliveryRecord[]) {
  memoryCache = records;
  try {
    ensureDir();
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(records, null, 2), "utf-8");
  } catch {
    // Non-fatal on read-only FS
  }
}

class EmailDeliveryStore {
  public record(entry: Omit<EmailDeliveryRecord, "id" | "sentAt"> & { id?: string; sentAt?: string }): EmailDeliveryRecord {
    const records = loadFromDisk();
    const saved: EmailDeliveryRecord = {
      ...entry,
      id: entry.id || `mail_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      sentAt: entry.sentAt || new Date().toISOString(),
    };
    const next = [saved, ...records.filter((r) => r.id !== saved.id)].slice(0, 500);
    saveToDisk(next);
    return saved;
  }

  public getAll(): EmailDeliveryRecord[] {
    return loadFromDisk().sort(
      (a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime()
    );
  }

  public getStats() {
    const all = this.getAll();
    const delivered = all.filter((r) => r.status === "DELIVERED" || r.status === "SENT").length;
    const failed = all.filter((r) => r.status === "FAILED").length;
    const missingOrInvalid = all.filter(
      (r) => r.status === "MISSING_EMAIL" || r.status === "INVALID_EMAIL"
    ).length;
    return {
      total: all.length,
      delivered,
      failed,
      missingOrInvalid,
    };
  }

  public clearForTesting() {
    if (isTestEnv) {
      saveToDisk([]);
    }
  }
}

export const emailDeliveryStore = new EmailDeliveryStore();

let emailSyncLastAt = 0;
let emailSyncInFlight: Promise<EmailDeliveryRecord[]> | null = null;
const EMAIL_SYNC_TTL_MS = 10_000;

export async function syncEmailRecordToSupabase(record: EmailDeliveryRecord): Promise<void> {
  emailSyncLastAt = 0;
  if (isTestEnv) return;
  try {
    const adminClient = createAdminClient();
    await adminClient.from("audit_logs").insert({
      actor_role: "ADMIN",
      action: "EMAIL_DISPATCH",
      entity_type: "EMAIL_DISPATCH",
      entity_id: record.id,
      new_status: record.status,
      metadata: { record },
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncEmailHistoryWithSupabase(
  forceRefresh: boolean = false
): Promise<EmailDeliveryRecord[]> {
  const local = emailDeliveryStore.getAll();
  if (isTestEnv) return local;
  if (!forceRefresh && Date.now() - emailSyncLastAt < EMAIL_SYNC_TTL_MS) {
    return local;
  }
  if (!forceRefresh && emailSyncInFlight) {
    return emailSyncInFlight;
  }

  const run = async (): Promise<EmailDeliveryRecord[]> => {
    try {
      const adminClient = createAdminClient();
      const { data, error } = await adminClient
        .from("audit_logs")
        .select("entity_id, metadata, created_at")
        .eq("entity_type", "EMAIL_DISPATCH")
        .order("created_at", { ascending: false })
        .limit(300);

      emailSyncLastAt = Date.now();
      if (!error && Array.isArray(data) && data.length > 0) {
        const mergedMap = new Map<string, EmailDeliveryRecord>();
        for (const r of local) {
          mergedMap.set(r.id, r);
        }
        for (const row of data) {
          const rec = row.metadata?.record as EmailDeliveryRecord | undefined;
          if (rec && rec.id && !mergedMap.has(rec.id)) {
            mergedMap.set(rec.id, rec);
          }
        }
        const merged = Array.from(mergedMap.values())
          .sort((a, b) => new Date(b.sentAt).getTime() - new Date(a.sentAt).getTime())
          .slice(0, 500);
        saveToDisk(merged);
        return merged;
      }
    } catch {
      // Non-blocking fallback
    }
    return local;
  };

  emailSyncInFlight = run().finally(() => {
    emailSyncInFlight = null;
  });
  return emailSyncInFlight;
}
