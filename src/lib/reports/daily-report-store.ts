import fs from "fs";
import path from "path";
import { resolveDataFilePath } from "../data/storage-path";
import { createAdminClient } from "../supabase/admin";

export type DailyReportStatus = "DRAFT" | "SUBMITTED" | "REVIEWED" | "NEEDS_REVISION";

export interface DailyReportSlot {
  id: string;
  time: string;
  desc: string;
}

export interface DailyWorkReport {
  id: string;
  studentName: string;
  studentEmail: string;
  date: string; // canonical YYYY-MM-DD
  status: DailyReportStatus;
  entries: DailyReportSlot[];
  comment: string;
  reviewedBy?: string;
  reviewedAt?: string;
  submittedAt: string;
  updatedAt: string;
}

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const REPORTS_FILE = resolveDataFilePath(
  isTestEnv ? "daily-reports.test.json" : "daily-reports.json"
);

function ensureDir() {
  const dir = path.dirname(REPORTS_FILE);
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Non-fatal
    }
  }
}

let memoryCache: DailyWorkReport[] | null = null;

function loadFromDisk(): DailyWorkReport[] {
  try {
    ensureDir();
    if (!fs.existsSync(REPORTS_FILE)) {
      return memoryCache || [];
    }
    const raw = fs.readFileSync(REPORTS_FILE, "utf-8");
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

function saveToDisk(reports: DailyWorkReport[]) {
  memoryCache = reports;
  try {
    ensureDir();
    fs.writeFileSync(REPORTS_FILE, JSON.stringify(reports, null, 2), "utf-8");
  } catch {
    // Non-fatal
  }
}

export function normalizeReportDate(input?: string): string {
  const trimmed = (input || "").trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  if (/^\d{2}-\d{2}-\d{4}$/.test(trimmed)) {
    const [d, m, y] = trimmed.split("-");
    return `${y}-${m}-${d}`;
  }
  if (trimmed) {
    const parsed = new Date(trimmed);
    if (!isNaN(parsed.getTime())) {
      return parsed.toISOString().split("T")[0];
    }
  }
  return new Date().toISOString().split("T")[0];
}

class DailyReportStore {
  public submitOrSave(payload: {
    studentName: string;
    studentEmail: string;
    date?: string;
    status: "DRAFT" | "SUBMITTED";
    entries: Array<{ id?: string; time?: string; timeSlot?: string; desc?: string; description?: string }>;
  }): DailyWorkReport {
    const reports = loadFromDisk();
    const cleanEmail = payload.studentEmail.toLowerCase().trim();
    const isoDate = normalizeReportDate(payload.date);
    const id = `dr_${cleanEmail.replace(/[^a-z0-9]/g, "_")}_${isoDate}`;
    const now = new Date().toISOString();

    const normalizedEntries: DailyReportSlot[] = (payload.entries || [])
      .map((ent, idx) => ({
        id: ent.id || `slot_${idx + 1}`,
        time: String(ent.time ?? ent.timeSlot ?? "").trim() || "09:00 - 10:00",
        desc: String(ent.desc ?? ent.description ?? "").trim(),
      }))
      .filter((ent) => ent.desc.length > 0 || payload.status === "DRAFT");

    const existing = reports.find((r) => r.id === id);

    const record: DailyWorkReport = {
      id,
      studentName: payload.studentName.trim() || existing?.studentName || cleanEmail.split("@")[0],
      studentEmail: cleanEmail,
      date: isoDate,
      status: payload.status,
      entries: normalizedEntries,
      comment: payload.status === "SUBMITTED" ? "" : existing?.comment || "",
      reviewedBy: payload.status === "SUBMITTED" ? undefined : existing?.reviewedBy,
      reviewedAt: payload.status === "SUBMITTED" ? undefined : existing?.reviewedAt,
      submittedAt: existing?.submittedAt || now,
      updatedAt: now,
    };

    const next = [record, ...reports.filter((r) => r.id !== id)];
    saveToDisk(next);
    return record;
  }

  public reviewReport(
    id: string,
    review: {
      status: "REVIEWED" | "NEEDS_REVISION";
      comment: string;
      reviewedBy: string;
    }
  ): DailyWorkReport | null {
    const reports = loadFromDisk();
    const idx = reports.findIndex((r) => r.id === id);
    if (idx === -1) return null;

    const now = new Date().toISOString();
    const updated: DailyWorkReport = {
      ...reports[idx],
      status: review.status,
      comment: review.comment.trim(),
      reviewedBy: review.reviewedBy,
      reviewedAt: now,
      updatedAt: now,
    };

    const next = [...reports];
    next[idx] = updated;
    saveToDisk(next);
    return updated;
  }

  public getAllForAdmin(): DailyWorkReport[] {
    return loadFromDisk()
      .filter((r) => r.status !== "DRAFT")
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }

  public getForStudent(email: string): DailyWorkReport[] {
    const clean = email.toLowerCase().trim();
    return loadFromDisk()
      .filter((r) => r.studentEmail.toLowerCase().trim() === clean)
      .sort((a, b) => {
        if (a.date !== b.date) return b.date.localeCompare(a.date);
        return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
      });
  }

  public clearForTesting() {
    if (isTestEnv) {
      saveToDisk([]);
    }
  }
}

export const dailyReportStore = new DailyReportStore();

let reportSyncLastAt = 0;
let reportSyncInFlight: Promise<void> | null = null;
const REPORT_SYNC_TTL_MS = 10_000;

export async function syncDailyReportToSupabase(report: DailyWorkReport): Promise<void> {
  reportSyncLastAt = 0;
  if (isTestEnv) return;
  try {
    const adminClient = createAdminClient();
    await adminClient.from("audit_logs").insert({
      actor_role: "STUDENT",
      action: "DAILY_REPORT_UPSERT",
      entity_type: "DAILY_WORK_REPORT",
      entity_id: report.id,
      new_status: report.status,
      metadata: { report },
    });
  } catch {
    // Non-blocking fallback
  }
}

export async function syncDailyReportsWithSupabase(
  forceRefresh: boolean = false
): Promise<void> {
  if (isTestEnv) return;
  if (!forceRefresh && Date.now() - reportSyncLastAt < REPORT_SYNC_TTL_MS) {
    return;
  }
  if (!forceRefresh && reportSyncInFlight) {
    return reportSyncInFlight;
  }

  const run = async (): Promise<void> => {
    try {
      const adminClient = createAdminClient();
      const { data, error } = await adminClient
        .from("audit_logs")
        .select("entity_id, metadata, created_at")
        .eq("entity_type", "DAILY_WORK_REPORT")
        .order("created_at", { ascending: true })
        .limit(1000);

      reportSyncLastAt = Date.now();
      if (!error && Array.isArray(data) && data.length > 0) {
        const local = loadFromDisk();
        const map = new Map<string, DailyWorkReport>();
        for (const r of local) {
          map.set(r.id, r);
        }

        for (const row of data) {
          const remote = row.metadata?.report as DailyWorkReport | undefined;
          if (remote && remote.id) {
            const cur = map.get(remote.id);
            const remoteTs = Date.parse(remote.updatedAt || row.created_at || "0") || 0;
            const localTs = cur ? Date.parse(cur.updatedAt || "0") || 0 : -1;
            if (!cur || remoteTs >= localTs) {
              map.set(remote.id, remote);
            }
          }
        }

        saveToDisk(Array.from(map.values()));
      }
    } catch {
      // Non-blocking fallback
    }
  };

  reportSyncInFlight = run().finally(() => {
    reportSyncInFlight = null;
  });
  return reportSyncInFlight;
}
