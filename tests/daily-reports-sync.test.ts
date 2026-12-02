import { describe, it, expect, beforeEach } from "vitest";
import { dailyReportStore, normalizeReportDate } from "../src/lib/reports/daily-report-store";

describe("Daily Work Reports Real Submission & Admin Visibility", () => {
  beforeEach(() => {
    dailyReportStore.clearForTesting();
  });

  it("contains zero hardcoded mock reports by default", () => {
    expect(dailyReportStore.getAllForAdmin()).toEqual([]);
  });

  it("keeps student drafts private until submitted, then surfaces submitted reports in admin console", () => {
    const draft = dailyReportStore.submitOrSave({
      studentName: "Dev Pawar",
      studentEmail: "huntking001@gmail.com",
      date: "2026-12-02",
      status: "DRAFT",
      entries: [
        { id: "1", timeSlot: "09:00 - 11:00", description: "" },
        { id: "2", timeSlot: "11:15 - 01:00", description: "Starting the Backend Work" },
      ],
    });

    expect(draft.status).toBe("DRAFT");
    expect(dailyReportStore.getAllForAdmin()).toHaveLength(0);
    expect(dailyReportStore.getForStudent("huntking001@gmail.com")).toHaveLength(1);

    const submitted = dailyReportStore.submitOrSave({
      studentName: "Dev Pawar",
      studentEmail: "huntking001@gmail.com",
      date: "2026-12-02",
      status: "SUBMITTED",
      entries: [
        { id: "1", timeSlot: "09:00 - 11:00", description: "" },
        { id: "2", timeSlot: "11:15 - 01:00", description: "Starting the Backend Work" },
        { id: "3", timeSlot: "02:00 - 05:00", description: "UI/UX" },
      ],
    });

    expect(submitted.status).toBe("SUBMITTED");
    // Empty draft slots stripped upon submission
    expect(submitted.entries).toHaveLength(2);
    expect(submitted.entries[0].desc).toBe("Starting the Backend Work");
    expect(submitted.entries[1].desc).toBe("UI/UX");

    const adminList = dailyReportStore.getAllForAdmin();
    expect(adminList).toHaveLength(1);
    expect(adminList[0].studentName).toBe("Dev Pawar");
    expect(adminList[0].studentEmail).toBe("huntking001@gmail.com");
    expect(adminList[0].date).toBe("2026-12-02");
  });

  it("persists admin review feedback back to both admin and student views", () => {
    const submitted = dailyReportStore.submitOrSave({
      studentName: "Dev Pawar",
      studentEmail: "huntking001@gmail.com",
      date: "2026-12-02",
      status: "SUBMITTED",
      entries: [{ timeSlot: "11:15 - 01:00", description: "Backend APIs" }],
    });

    const reviewed = dailyReportStore.reviewReport(submitted.id, {
      status: "REVIEWED",
      comment: "Great progress on backend endpoints.",
      reviewedBy: "Fenil Patel",
    });

    expect(reviewed?.status).toBe("REVIEWED");
    expect(reviewed?.comment).toBe("Great progress on backend endpoints.");

    const studentReports = dailyReportStore.getForStudent("huntking001@gmail.com");
    expect(studentReports[0].status).toBe("REVIEWED");
    expect(studentReports[0].comment).toBe("Great progress on backend endpoints.");
  });

  it("normalizes date inputs consistently to YYYY-MM-DD", () => {
    expect(normalizeReportDate("2026-12-02")).toBe("2026-12-02");
    expect(normalizeReportDate("02-12-2026")).toBe("2026-12-02");
    expect(normalizeReportDate("2026-12-02T10:00:00.000Z")).toBe("2026-12-02");
  });
});
