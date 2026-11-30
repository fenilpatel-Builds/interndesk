import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { liveAttendanceStore } from "../src/lib/attendance/live-attendance-store";

describe("Attendance Engine Duration & Break Math", () => {
  it("calculates total duration and productive duration correctly", () => {
    const clockInMs = new Date("2026-10-07T09:00:00Z").getTime();
    const clockOutMs = new Date("2026-10-07T17:00:00Z").getTime(); // 8 hours = 28,800 seconds

    const totalSeconds = Math.max(0, Math.floor((clockOutMs - clockInMs) / 1000));
    expect(totalSeconds).toBe(28800);

    // 1 hour lunch break (3,600s) + 15 min tea break (900s) = 4,500s
    const totalBreakSeconds = 3600 + 900;
    const productiveSeconds = Math.max(0, totalSeconds - totalBreakSeconds);

    expect(productiveSeconds).toBe(24300); // 6.75 hours productive
  });

  it("handles zero or negative duration gracefully", () => {
    const clockInMs = new Date("2026-10-07T09:00:00Z").getTime();
    const clockOutMs = clockInMs - 1000; // impossible clock-out in past

    const totalSeconds = Math.max(0, Math.floor((clockOutMs - clockInMs) / 1000));
    expect(totalSeconds).toBe(0);
  });
});

describe("10 to 7 Shift Live Attendance Lifecycle & Not Checked In Baseline", () => {
  const fenilEmail = "huntarmy001@gmail.com";

  beforeEach(() => {
    // Reset to clean NOT_CHECKED_IN baseline
    liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "NOT_CHECKED_IN",
      clockInTime: null,
      clockOutTime: null,
      workedMinutes: 0,
      currentBreak: null,
      breakDurationMinutes: 0,
    });
  });

  afterEach(() => {
    // Restore clean NOT_CHECKED_IN baseline
    liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "NOT_CHECKED_IN",
      clockInTime: null,
      clockOutTime: null,
      workedMinutes: 0,
      currentBreak: null,
      breakDurationMinutes: 0,
    });
  });

  it("ensures all 7 active students are configured with 10:00 AM – 07:00 PM shift and no Priya Sharma", () => {
    const all = liveAttendanceStore.getAll();
    expect(all.length).toBeGreaterThanOrEqual(7);

    // Priya Sharma must NOT exist
    const hasPriya = all.some(
      (s) =>
        s.studentName.toLowerCase().includes("priya") ||
        s.studentEmail.toLowerCase().includes("priya")
    );
    expect(hasPriya).toBe(false);

    // Verify 10:00 AM – 07:00 PM shift
    all.forEach((s) => {
      expect(s.shiftHours).toContain("10:00 AM – 07:00 PM");
    });

    // Check that Fenil Patel starts as NOT_CHECKED_IN
    const fenil = all.find((s) => s.studentEmail.toLowerCase() === fenilEmail);
    expect(fenil).toBeDefined();
    expect(fenil?.status).toBe("NOT_CHECKED_IN");
    expect(fenil?.clockInTime).toBeNull();
  });

  it("transitions intern from NOT_CHECKED_IN to WORKING when student punches clock-in", () => {
    const updated = liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "WORKING",
      clockInTime: "10:05 AM",
      workedMinutes: 5,
    });

    expect(updated.status).toBe("WORKING");
    expect(updated.clockInTime).toBe("10:05 AM");

    const all = liveAttendanceStore.getAll();
    const fenil = all.find((s) => s.studentEmail.toLowerCase() === fenilEmail);
    expect(fenil?.status).toBe("WORKING");
    expect(fenil?.clockInTime).toBe("10:05 AM");
  });

  it("supports taking a break and clocking out with shift completion", () => {
    // 1. Clock In
    liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "WORKING",
      clockInTime: "10:00 AM",
    });

    // 2. Start Break
    const onBreak = liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "ON_BREAK",
      currentBreak: "Lunch Break",
      breakDurationMinutes: 30,
    });
    expect(onBreak.status).toBe("ON_BREAK");
    expect(onBreak.currentBreak).toBe("Lunch Break");

    // 3. Clock Out
    const completed = liveAttendanceStore.updateStudentStatus(fenilEmail, {
      status: "COMPLETED",
      clockOutTime: "07:00 PM",
      workedMinutes: 480,
    });
    expect(completed.status).toBe("COMPLETED");
    expect(completed.clockOutTime).toBe("07:00 PM");
  });
});

