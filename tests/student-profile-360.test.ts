import { describe, it, expect, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { GET as getStudentProfileRoute } from "../src/app/api/admin/students/profile/route";
import { getStudentFullProfile } from "../src/lib/students/student-profile-360";
import { credentialsStore } from "../src/lib/auth/credentials-store";
import { documentStore } from "../src/lib/documents/document-store";
import { emailDeliveryStore } from "../src/lib/documents/email-delivery-store";
import { dailyReportStore } from "../src/lib/reports/daily-report-store";
import { taskStore } from "../src/lib/tasks/task-store";
import { liveAttendanceStore } from "../src/lib/attendance/live-attendance-store";
import { activityStore } from "../src/lib/institute/activity-store";

describe("Admin Student 360 Full Profile API & Aggregation", () => {
  let studentEmail = "";
  let studentId = "";

  beforeEach(() => {
    emailDeliveryStore.clearForTesting();
    dailyReportStore.clearForTesting();

    studentEmail = `profile360_${Date.now()}_${Math.random().toString(36).slice(2, 6)}@student360.test`;
    const reg = credentialsStore.register({
      email: studentEmail,
      name: "Kiran Desai",
      password: "Password123!",
      role: "STUDENT",
      organizationId: "org-akash-01",
      organizationName: "Akash Technolabs",
      organizationType: "CORPORATE",
    });
    studentId = reg.id;

    // 1. Create official letter / certificate
    documentStore.createOfferLetter("akash@akashtechnolabs.com", {
      salutation: "Ms.",
      studentName: "Kiran Desai",
      recipientEmail: studentEmail,
      internshipPosition: "Full Stack Intern",
      technology: "Next.js & PostgreSQL",
      commencementDate: "01-06-2026",
      continueUntilDate: "30-11-2026",
      letterDate: "03-12-2026",
    });

    // 2. Log sent email delivery record
    emailDeliveryStore.record({
      batchId: "batch_test_360",
      candidateName: "Ms. Kiran Desai",
      recipientEmail: studentEmail,
      documentNumber: "ID-AKT-360",
      documentTitle: "INTERNSHIP OFFER LETTER",
      templateType: "INTERNSHIP_OFFER",
      emailSubject: "Official Offer Letter - Kiran Desai",
      emailMessage: "Welcome aboard Kiran!",
      pdfFilename: "ID-AKT-360_Kiran_Desai.pdf",
      status: "DELIVERED",
      provider: "SMTP",
      sentBy: "akash@akashtechnolabs.com",
    });

    // 3. Submit daily work report
    dailyReportStore.submitOrSave({
      studentName: "Kiran Desai",
      studentEmail,
      date: "2026-12-03",
      status: "SUBMITTED",
      entries: [
        { time: "10:00 - 12:30", desc: "Built Student 360 profile aggregator" },
        { time: "14:00 - 17:00", desc: "Verified API auth and UI tabs" },
      ],
    });

    // 4. Create individual & group tasks with student deliverable update
    const t = taskStore.createTask({
      title: "Build Student 360 Dashboard",
      description: "Combine documents, emails, reports, tasks & attendance.",
      priority: "HIGH",
      dueAt: "2026-12-15",
      technology: "Next.js",
      assignedToEmail: studentEmail,
      assignedToName: "Kiran Desai",
      isGroupTask: true,
      groupName: "Core Platform Team",
      groupMembers: [studentEmail, "teammate@student360.test"],
      createdBy: "Akash Padhiyar",
    });
    taskStore.updateTaskProgress(t.id, {
      progress: 100,
      status: "COMPLETED",
      completionNotes: "All modules integrated cleanly.",
      submissionDetails: "Demo credentials: admin@test / DemoPass123",
      deliverableLinks: ["https://github.com/akashtechnolabs/demo-pr"],
      actorName: "Kiran Desai",
      actorEmail: studentEmail,
      actorRole: "STUDENT",
    });

    // 5. Record attendance session
    liveAttendanceStore.updateStudentStatus(studentEmail, {
      status: "WORKING",
      clockInTime: "2026-12-03T04:30:00.000Z",
      workedMinutes: 195,
      breakDurationMinutes: 15,
      location: "Akash Technolabs Campus",
    });

    // 6. Submit an activity
    activityStore.createSubmission({
      activityId: "act-akt-01",
      studentId,
      studentName: "Kiran Desai",
      studentEmail,
      reportContent: "Completed full-stack portal module.",
      attachmentUrl: "https://github.com/akashtechnolabs/sub-360",
    });
  });

  afterEach(() => {
    credentialsStore.delete(studentEmail);
    documentStore.deleteDocumentsForStudent(studentEmail);
    taskStore.deleteTasksForStudent(studentEmail);
    liveAttendanceStore.deleteStudent(studentEmail);
    activityStore.deleteSubmissionsForStudent(studentEmail);
    emailDeliveryStore.clearForTesting();
    dailyReportStore.clearForTesting();
  });

  it("enforces admin authorization on GET /api/admin/students/profile", async () => {
    const unauthReq = new NextRequest(
      `http://localhost:3000/api/admin/students/profile?email=${encodeURIComponent(studentEmail)}`
    );
    const unauthRes = await getStudentProfileRoute(unauthReq);
    expect(unauthRes.status).toBe(401);

    const studentReq = new NextRequest(
      `http://localhost:3000/api/admin/students/profile?email=${encodeURIComponent(studentEmail)}`,
      { headers: { "x-user-email": studentEmail } }
    );
    const studentRes = await getStudentProfileRoute(studentReq);
    expect(studentRes.status).toBe(403);

    const adminReq = new NextRequest(
      `http://localhost:3000/api/admin/students/profile?email=${encodeURIComponent(studentEmail)}`,
      { headers: { "x-user-email": "akash@akashtechnolabs.com" } }
    );
    const adminRes = await getStudentProfileRoute(adminReq);
    expect(adminRes.status).toBe(200);
    const json = await adminRes.json();
    expect(json.success).toBe(true);
    expect(json.profile.name).toBe("Kiran Desai");
  });

  it("aggregates all real student records: letters, emails, daily reports, tasks history, attendance, and activities", async () => {
    const full = await getStudentFullProfile({ email: studentEmail, id: studentId });
    expect(full).not.toBeNull();
    if (!full) return;

    expect(full.profile.email).toBe(studentEmail);
    expect("program" in full.profile).toBe(false);
    expect("enrollmentId" in full.profile).toBe(false);
    expect(full.documents).toHaveLength(1);
    expect(full.documents[0].recipient_email.toLowerCase()).toBe(studentEmail);

    expect(full.emails).toHaveLength(1);
    expect(full.emails[0].status).toBe("DELIVERED");
    expect(full.emails[0].emailSubject).toBe("Official Offer Letter - Kiran Desai");

    expect(full.dailyReports).toHaveLength(1);
    expect(full.dailyReports[0].entries).toHaveLength(2);

    expect(full.tasks).toHaveLength(1);
    expect(full.tasks[0].isGroupTask).toBe(true);
    expect(full.tasks[0].submissionDetails).toContain("DemoPass123");
    expect(full.tasks[0].deliverableLinks).toContain("https://github.com/akashtechnolabs/demo-pr");
    expect((full.tasks[0].history || []).length).toBeGreaterThanOrEqual(2);

    expect(full.attendance.totalDaysLogged).toBe(1);
    expect(full.attendance.totalWorkedMinutes).toBe(195);
    expect(full.attendance.today?.status).toBe("WORKING");

    expect(full.activitySubmissions).toHaveLength(1);
    expect(full.timeline.length).toBeGreaterThanOrEqual(5);

    expect(full.summaryStats.totalDocuments).toBe(1);
    expect(full.summaryStats.deliveredEmails).toBe(1);
    expect(full.summaryStats.completedTasks).toBe(1);
    expect(full.summaryStats.groupTasksCount).toBe(1);
    expect(full.summaryStats.totalDailyReports).toBe(1);
  });
});
