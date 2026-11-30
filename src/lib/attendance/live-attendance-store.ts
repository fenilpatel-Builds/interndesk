import fs from "fs";
import path from "path";
import { credentialsStore } from "../auth/credentials-store";

export interface StudentLiveAttendance {
  studentId: string;
  studentName: string;
  studentEmail: string;
  technology: string;
  college?: string;
  currentTask?: string;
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

const DEFAULT_STUDENT_PROFILES: Record<
  string,
  {
    technology: string;
    college: string;
    currentTask: string;
    defaultStatus: "WORKING" | "ON_BREAK" | "COMPLETED" | "NOT_CHECKED_IN";
    defaultClockIn: string | null;
    defaultWorkedMinutes: number;
    defaultBreak: string | null;
    defaultBreakMinutes: number;
    location: string;
  }
> = {
  "fenil.patel@akashtechnolabs.com": {
    technology: "AI & Machine Learning",
    college: "Gujarat Technological University (GTU)",
    currentTask: "PyTorch Deep Learning & Computer Vision Inference Pipeline",
    defaultStatus: "WORKING",
    defaultClockIn: "09:15 AM",
    defaultWorkedMinutes: 195,
    defaultBreak: null,
    defaultBreakMinutes: 10,
    location: "Akash Technolabs - AI Lab 1",
  },
  "priya.sharma@akashtechnolabs.com": {
    technology: "Full Stack Web Development",
    college: "Silver Oak University",
    currentTask: "Implementing Responsive UI Components & Letterhead Studio",
    defaultStatus: "ON_BREAK",
    defaultClockIn: "10:00 AM",
    defaultWorkedMinutes: 135,
    defaultBreak: "Lunch Break",
    defaultBreakMinutes: 25,
    location: "Akash Technolabs - Web Practicum",
  },
  "huntking001@gmail.com": {
    technology: "Cloud Computing & DevOps",
    college: "Nirma University",
    currentTask: "Dockerizing Microservices & Configuring AWS CI/CD Pipeline",
    defaultStatus: "WORKING",
    defaultClockIn: "09:30 AM",
    defaultWorkedMinutes: 180,
    defaultBreak: null,
    defaultBreakMinutes: 15,
    location: "Akash Technolabs - Cloud Lab",
  },
  "huntking002@gmail.com": {
    technology: "Cybersecurity & Ethical Hacking",
    college: "Parul University",
    currentTask: "Security Vulnerability Auditing & Cryptographic Verification",
    defaultStatus: "WORKING",
    defaultClockIn: "09:45 AM",
    defaultWorkedMinutes: 165,
    defaultBreak: null,
    defaultBreakMinutes: 10,
    location: "Akash Technolabs - Security Wing",
  },
  "huntarmy001@gmail.com": {
    technology: "Python & Cloud DevOps",
    college: "Gujarat Technological University (GTU)",
    currentTask: "Awaiting Shift Punch-In (General Shift Window)",
    defaultStatus: "NOT_CHECKED_IN",
    defaultClockIn: null,
    defaultWorkedMinutes: 0,
    defaultBreak: null,
    defaultBreakMinutes: 0,
    location: "Akash Technolabs - Ahmedabad HQ",
  },
};

function loadLiveRecords(): Record<string, Partial<StudentLiveAttendance>> {
  ensureDirectoryExists();
  if (!fs.existsSync(LIVE_ATTENDANCE_FILE)) {
    const initial: Record<string, Partial<StudentLiveAttendance>> = {};
    Object.entries(DEFAULT_STUDENT_PROFILES).forEach(([email, prof]) => {
      initial[email] = {
        status: prof.defaultStatus,
        clockInTime: prof.defaultClockIn,
        clockOutTime: null,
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
    const accounts = credentialsStore.getAll().filter((a) => a.role === "STUDENT");

    return accounts.map((acc, idx) => {
      const email = acc.email.toLowerCase().trim();
      const rec = records[email] || {};
      const prof = DEFAULT_STUDENT_PROFILES[email] || {
        technology: "Information Technology",
        college: "Gujarat Technological University",
        currentTask: "Practicum Training Session",
        defaultStatus: "NOT_CHECKED_IN" as const,
        defaultClockIn: null,
        defaultWorkedMinutes: 0,
        defaultBreak: null,
        defaultBreakMinutes: 0,
        location: "Akash Technolabs Campus",
      };

      return {
        studentId: acc.id,
        studentName: acc.name,
        studentEmail: acc.email,
        technology: rec.technology || prof.technology,
        college: rec.college || prof.college,
        currentTask: rec.currentTask || prof.currentTask,
        status: rec.status || prof.defaultStatus,
        clockInTime: rec.clockInTime !== undefined ? rec.clockInTime : prof.defaultClockIn,
        clockOutTime: rec.clockOutTime || null,
        currentBreak: rec.currentBreak !== undefined ? rec.currentBreak : prof.defaultBreak,
        breakDurationMinutes: rec.breakDurationMinutes !== undefined ? rec.breakDurationMinutes : prof.defaultBreakMinutes,
        workedMinutes: rec.workedMinutes !== undefined ? rec.workedMinutes : prof.defaultWorkedMinutes,
        lastHeartbeat: rec.lastHeartbeat || new Date().toISOString(),
        location: rec.location || prof.location,
      };
    });
  }

  public updateStudentStatus(
    email: string,
    updates: Partial<StudentLiveAttendance>
  ): StudentLiveAttendance {
    const records = loadLiveRecords();
    const cleanEmail = email.toLowerCase().trim();

    const existing = records[cleanEmail] || {};
    const updated = {
      ...existing,
      ...updates,
      lastHeartbeat: new Date().toISOString(),
    };

    records[cleanEmail] = updated;
    saveLiveRecords(records);

    const all = this.getAll();
    const found = all.find((s) => s.studentEmail.toLowerCase().trim() === cleanEmail);
    if (found) return found;

    return {
      studentId: `usr-live-${cleanEmail.replace(/[^a-z0-9]/g, "")}`,
      studentName: cleanEmail.split("@")[0],
      studentEmail: cleanEmail,
      technology: "Information Technology",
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
}

export const liveAttendanceStore = new LiveAttendanceStore();
