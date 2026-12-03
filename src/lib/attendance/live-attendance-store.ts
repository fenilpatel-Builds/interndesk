import fs from "fs";
import path from "path";
import { credentialsStore } from "../auth/credentials-store";
import { isUserAdmin } from "../auth/admin-whitelist";
import { createAdminClient } from "../supabase/admin";

export interface StudentLiveAttendance {
  studentId: string;
  studentName: string;
  studentEmail: string;
  technology: string;
  college?: string;
  currentTask?: string;
  shiftHours?: string;
  workDate?: string;
  status: "WORKING" | "ON_BREAK" | "COMPLETED" | "NOT_CHECKED_IN";
  clockInTime: string | null;
  clockOutTime: string | null;
  currentBreak: string | null;
  breakDurationMinutes: number;
  workedMinutes: number;
  lastHeartbeat: string;
  location?: string;
}

import { resolveDataFilePath } from "../data/storage-path";

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const LIVE_ATTENDANCE_FILE = resolveDataFilePath(isTestEnv ? "live-attendance.test.json" : "live-attendance.json");

function ensureDirectoryExists() {
  const dir = path.dirname(LIVE_ATTENDANCE_FILE);
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Ignore if exists
    }
  }
}

export const DEFAULT_STUDENT_PROFILES: Record<
  string,
  {
    name: string;
    technology: string;
    college: string;
    currentTask: string;
    shiftHours: string;
    defaultStatus: "WORKING" | "ON_BREAK" | "COMPLETED" | "NOT_CHECKED_IN";
    defaultClockIn: string | null;
    defaultClockOut?: string | null;
    defaultWorkedMinutes: number;
    defaultBreak: string | null;
    defaultBreakMinutes: number;
    location: string;
  }
> = {
  "huntarmy001@gmail.com": {
    name: "Fenil Patel",
    technology: "AI/ML Systems",
    college: "Akash Technolabs Campus",
    currentTask: "PyTorch Deep Learning & Computer Vision Inference Pipeline",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - AI Lab 1",
  },
  "huntking001@gmail.com": {
    name: "Dev Pawar",
    technology: "AI/ML Systems",
    college: "Ahmedabad Institute of Technology",
    currentTask: "Deep Learning Model Optimization & Vector Embeddings",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - AI Lab 1",
  },
  "huntking002@gmail.com": {
    name: "Akshat Nayak",
    technology: "Full Stack Web Development",
    college: "L.D. College of Engineering",
    currentTask: "Next.js & Supabase Enterprise Letterhead Studio",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - Web Practicum",
  },
  "devpawar6820@gmail.com": {
    name: "Dev",
    technology: "Cloud Computing & DevOps",
    college: "Nirma Institute of Technology",
    currentTask: "Dockerizing Microservices & Configuring AWS CI/CD Pipeline",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - Cloud Lab",
  },
  "hellyleuva.29@gmail.com": {
    name: "Helly Leuva",
    technology: "AI/ML Engineering",
    college: "Akash Technolabs Campus",
    currentTask: "LLM Fine-Tuning & Model Evaluation Benchmark",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - AI Lab 2",
  },
  "aryantivar84@gmail.com": {
    name: "Aryan Tivar",
    technology: "Full Stack Web Development",
    college: "Gujarat Technological University",
    currentTask: "PostgreSQL Schema Migrations & RLS Policy Auditing",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - Database Wing",
  },
  "mahek-bca2024@kaushalyaskilluniversity.ac.in": {
    name: "Mahek Prajapati",
    technology: "Python & AI Engineering",
    college: "Ahmedabad Institute of Technology",
    currentTask: "Python Data Pipelines & Kaggle Dataset Modeling",
    shiftHours: "10:00 AM – 07:00 PM",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultClockOut: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Ahmedabad Institute Campus",
  },
};

/**
 * Maps alternative/alias login emails → canonical student email used in DEFAULT_STUDENT_PROFILES.
 * When a student logs in with an alias email and posts clock-in, we store it under the canonical email.
 */
export const EMAIL_ALIAS_MAP: Record<string, string> = {
  "fenil.patel@akashtechnolabs.com": "huntarmy001@gmail.com",
  "accdummyakshat002@gmail.com": "huntking002@gmail.com",
};

/**
 * Emails to exclude from the live attendance student list entirely.
 * These are test/legacy accounts — their data is merged into the canonical email via EMAIL_ALIAS_MAP.
 */
const EXCLUDED_LIVE_EMAILS = new Set(Object.keys(EMAIL_ALIAS_MAP));

function loadLiveRecords(): Record<string, Partial<StudentLiveAttendance>> {
  ensureDirectoryExists();
  if (!fs.existsSync(LIVE_ATTENDANCE_FILE)) {
    const initial: Record<string, Partial<StudentLiveAttendance>> = {};
    Object.entries(DEFAULT_STUDENT_PROFILES).forEach(([email, prof]) => {
      initial[email] = {
        status: prof.defaultStatus,
        clockInTime: prof.defaultClockIn,
        clockOutTime: prof.defaultClockOut || null,
        workedMinutes: prof.defaultWorkedMinutes,
        currentBreak: prof.defaultBreak,
        breakDurationMinutes: prof.defaultBreakMinutes,
        lastHeartbeat: new Date().toISOString(),
        location: prof.location,
        currentTask: prof.currentTask,
      };
    });
    saveLiveRecords(initial);
    return initial;
  }
  try {
    const raw = fs.readFileSync(LIVE_ATTENDANCE_FILE, "utf-8");
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

function saveLiveRecords(records: Record<string, Partial<StudentLiveAttendance>>) {
  ensureDirectoryExists();
  try {
    fs.writeFileSync(LIVE_ATTENDANCE_FILE, JSON.stringify(records, null, 2), "utf-8");
  } catch (err) {
    console.warn("[LiveAttendanceStore] Failed to save:", err);
  }
}

export class LiveAttendanceStore {
  public getAll(): StudentLiveAttendance[] {
    const records = loadLiveRecords();
    const allAccounts = credentialsStore.getAll();
    const accounts = allAccounts.filter((a) => {
      const email = a.email.toLowerCase().trim();
      if (isUserAdmin(email) || a.role !== "STUDENT") return false;
      if (email.includes("priya") || a.name.toLowerCase().includes("priya")) return false;
      if (EXCLUDED_LIVE_EMAILS.has(email)) return false;
      return true;
    });

    const studentMap = new Map<string, StudentLiveAttendance>();

    // 1. Map registered students from store
    accounts.forEach((acc) => {
      const email = acc.email.toLowerCase().trim();
      const rec = records[email] || {};
      const prof = DEFAULT_STUDENT_PROFILES[email] || {
        name: acc.name,
        technology: "Information Technology",
        college: "Gujarat Technological University",
        currentTask: "Practicum Training Session",
        defaultStatus: "NOT_CHECKED_IN" as const,
        defaultClockIn: null,
        defaultClockOut: null,
        defaultWorkedMinutes: 0,
        defaultBreak: null,
        defaultBreakMinutes: 0,
        location: "Akash Technolabs Campus",
      };

      studentMap.set(email, {
        studentId: acc.id,
        studentName: acc.name || prof.name,
        studentEmail: acc.email,
        technology: rec.technology || prof.technology,
        college: rec.college || prof.college,
        currentTask: rec.currentTask || prof.currentTask,
        shiftHours: rec.shiftHours || prof.shiftHours || "10:00 AM – 07:00 PM",
        status: rec.status || prof.defaultStatus,
        clockInTime: rec.clockInTime !== undefined ? rec.clockInTime : prof.defaultClockIn,
        clockOutTime: rec.clockOutTime !== undefined ? rec.clockOutTime : (prof.defaultClockOut || null),
        currentBreak: rec.currentBreak !== undefined ? rec.currentBreak : prof.defaultBreak,
        breakDurationMinutes: rec.breakDurationMinutes !== undefined ? rec.breakDurationMinutes : prof.defaultBreakMinutes,
        workedMinutes: rec.workedMinutes !== undefined ? rec.workedMinutes : prof.defaultWorkedMinutes,
        lastHeartbeat: rec.lastHeartbeat || new Date().toISOString(),
        location: rec.location || prof.location,
      });
    });

    // 2. Ensure all 7 known students are included even if local accounts cache lags
    Object.entries(DEFAULT_STUDENT_PROFILES).forEach(([email, prof]) => {
      if (EXCLUDED_LIVE_EMAILS.has(email)) return; // skip alias/excluded emails
      if (!studentMap.has(email)) {
        const rec = records[email] || {};
        studentMap.set(email, {
          studentId: `usr-live-${email.replace(/[^a-z0-9]/g, "")}`,
          studentName: prof.name,
          studentEmail: email,
          technology: rec.technology || prof.technology,
          college: rec.college || prof.college,
          currentTask: rec.currentTask || prof.currentTask,
          shiftHours: rec.shiftHours || prof.shiftHours || "10:00 AM – 07:00 PM",
          status: rec.status || prof.defaultStatus,
          clockInTime: rec.clockInTime !== undefined ? rec.clockInTime : prof.defaultClockIn,
          clockOutTime: rec.clockOutTime !== undefined ? rec.clockOutTime : (prof.defaultClockOut || null),
          currentBreak: rec.currentBreak !== undefined ? rec.currentBreak : prof.defaultBreak,
          breakDurationMinutes: rec.breakDurationMinutes !== undefined ? rec.breakDurationMinutes : prof.defaultBreakMinutes,
          workedMinutes: rec.workedMinutes !== undefined ? rec.workedMinutes : prof.defaultWorkedMinutes,
          lastHeartbeat: rec.lastHeartbeat || new Date().toISOString(),
          location: rec.location || prof.location,
        });
      }
    });

    return Array.from(studentMap.values());
  }

  public updateStudentStatus(
    email: string,
    updates: Partial<StudentLiveAttendance>
  ): StudentLiveAttendance {
    const records = loadLiveRecords();
    // Resolve alias emails to canonical email (e.g. fenil.patel@akashtechnolabs.com → huntarmy001@gmail.com)
    const rawEmail = email.toLowerCase().trim();
    const cleanEmail = EMAIL_ALIAS_MAP[rawEmail] || rawEmail;

    const existing = records[cleanEmail] || {};
    const nowTimeStr = new Date().toLocaleTimeString("en-US", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    });

    const clockInVal =
      updates.status === "NOT_CHECKED_IN"
        ? null
        : updates.clockInTime !== undefined
        ? updates.clockInTime
        : updates.status === "WORKING" && !existing.clockInTime
        ? nowTimeStr
        : existing.clockInTime;

    const clockOutVal =
      updates.status === "NOT_CHECKED_IN"
        ? null
        : updates.clockOutTime !== undefined
        ? updates.clockOutTime
        : updates.status === "COMPLETED" && !existing.clockOutTime
        ? nowTimeStr
        : existing.clockOutTime;

    const updated = {
      ...existing,
      ...updates,
      clockInTime: clockInVal,
      clockOutTime: clockOutVal,
      workDate: new Date().toISOString().split("T")[0],
      lastHeartbeat: new Date().toISOString(),
    };

    records[cleanEmail] = updated;
    saveLiveRecords(records);

    // Async non-blocking sync to Supabase (for serverless/Vercel cross-instance sharing)
    this.syncToSupabase(cleanEmail, updated).catch(() => {});

    const all = this.getAll();
    const found = all.find((s) => s.studentEmail.toLowerCase().trim() === cleanEmail);
    if (found) return found;

    return {
      studentId: `usr-live-${cleanEmail.replace(/[^a-z0-9]/g, "")}`,
      studentName: cleanEmail.split("@")[0],
      studentEmail: cleanEmail,
      technology: "Information Technology",
      shiftHours: "10:00 AM – 07:00 PM",
      status: updated.status || "NOT_CHECKED_IN",
      clockInTime: updated.clockInTime || null,
      clockOutTime: updated.clockOutTime || null,
      currentBreak: updated.currentBreak || null,
      breakDurationMinutes: updated.breakDurationMinutes || 0,
      workedMinutes: updated.workedMinutes || 0,
      lastHeartbeat: updated.lastHeartbeat || new Date().toISOString(),
      location: updated.location || "Akash Technolabs Campus",
    };
  }

  public deleteStudent(email: string): boolean {
    const records = loadLiveRecords();
    const cleanEmail = email.toLowerCase().trim();
    if (records[cleanEmail]) {
      delete records[cleanEmail];
      saveLiveRecords(records);
      return true;
    }
    return false;
  }

  /**
   * Syncs live attendance status to Supabase audit_logs for cross-instance persistence
   * in serverless/Vercel environments where /tmp is NOT shared across Lambda instances.
   */
  private async syncToSupabase(email: string, data: Partial<StudentLiveAttendance>): Promise<void> {
    attendanceOverridesLastAt = 0;
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
      if (!supabaseUrl || supabaseUrl.includes("dummy.supabase.co")) return;

      const supabase = createAdminClient();
      await supabase.from("audit_logs").insert({
        actor_role: "STUDENT",
        action: "LIVE_ATTENDANCE_STATUS",
        entity_type: "LIVE_ATTENDANCE",
        entity_id: email,
        new_status: (data.status as string) || "NOT_CHECKED_IN",
        metadata: {
          email,
          status: data.status || "NOT_CHECKED_IN",
          clockInTime: data.clockInTime ?? null,
          clockOutTime: data.clockOutTime ?? null,
          currentBreak: data.currentBreak ?? null,
          breakDurationMinutes: data.breakDurationMinutes ?? 0,
          workedMinutes: data.workedMinutes ?? 0,
          location: data.location || null,
          currentTask: data.currentTask || null,
          shiftHours: data.shiftHours || null,
          workDate: data.workDate || new Date().toISOString().split("T")[0],
          lastHeartbeat: data.lastHeartbeat || new Date().toISOString(),
        },
      });
    } catch {
      // Non-blocking: Supabase sync failure should not break local flow
    }
  }
}

export const liveAttendanceStore = new LiveAttendanceStore();

let attendanceOverridesLastAt = 0;
let attendanceOverridesCache: Record<string, Partial<StudentLiveAttendance>> = {};
let attendanceOverridesInFlight: Promise<Record<string, Partial<StudentLiveAttendance>>> | null = null;
const ATTENDANCE_OVERRIDES_TTL_MS = 10_000;

/**
 * Async: Reads latest LIVE_ATTENDANCE_STATUS per email from Supabase audit_logs for today.
 * Used to override file-based data so admin dashboard and attendance pages reflect live
 * clock-in state even across different serverless Lambda instances on Vercel.
 */
export async function loadSupabaseLiveAttendanceOverrides(
  forceRefresh: boolean = false
): Promise<Record<string, Partial<StudentLiveAttendance>>> {
  if (isTestEnv) return {};
  if (!forceRefresh && Date.now() - attendanceOverridesLastAt < ATTENDANCE_OVERRIDES_TTL_MS) {
    return attendanceOverridesCache;
  }
  if (!forceRefresh && attendanceOverridesInFlight) {
    return attendanceOverridesInFlight;
  }

  const run = async (): Promise<Record<string, Partial<StudentLiveAttendance>>> => {
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
      if (!supabaseUrl || supabaseUrl.includes("dummy.supabase.co")) return {};

      const supabase = createAdminClient();
      const today = new Date().toISOString().split("T")[0];

      const { data, error } = await supabase
        .from("audit_logs")
        .select("entity_id, new_status, metadata, created_at")
        .eq("action", "LIVE_ATTENDANCE_STATUS")
        .eq("entity_type", "LIVE_ATTENDANCE")
        .gte("created_at", `${today}T00:00:00.000Z`)
        .order("created_at", { ascending: false });

      attendanceOverridesLastAt = Date.now();
      if (error || !data || data.length === 0) {
        attendanceOverridesCache = {};
        return {};
      }

      // Build map: email → latest record (data is DESC by created_at so first match per email = latest)
      const map: Record<string, Partial<StudentLiveAttendance>> = {};
      for (const row of data) {
        const email = (row.entity_id || "").toLowerCase().trim();
        if (!email || map[email]) continue; // skip: already have the latest entry for this email
        const meta = (row.metadata || {}) as Record<string, unknown>;
        map[email] = {
          status: ((row.new_status || meta.status || "NOT_CHECKED_IN") as StudentLiveAttendance["status"]),
          clockInTime: (meta.clockInTime as string | null) ?? null,
          clockOutTime: (meta.clockOutTime as string | null) ?? null,
          currentBreak: (meta.currentBreak as string | null) ?? null,
          breakDurationMinutes: (meta.breakDurationMinutes as number) || 0,
          workedMinutes: (meta.workedMinutes as number) || 0,
          location: (meta.location as string | undefined) || undefined,
          currentTask: (meta.currentTask as string | undefined) || undefined,
          shiftHours: (meta.shiftHours as string | undefined) || undefined,
          workDate: (meta.workDate as string | undefined) || today,
          lastHeartbeat: (meta.lastHeartbeat as string) || (row.created_at as string) || new Date().toISOString(),
        };
      }
      attendanceOverridesCache = map;
      return map;
    } catch {
      return attendanceOverridesCache;
    }
  };

  attendanceOverridesInFlight = run().finally(() => {
    attendanceOverridesInFlight = null;
  });
  return attendanceOverridesInFlight;
}

