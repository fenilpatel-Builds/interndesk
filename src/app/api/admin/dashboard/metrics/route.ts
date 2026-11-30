import { NextResponse } from "next/server";
import { credentialsStore } from "@/lib/auth/credentials-store";
import { activityStore } from "@/lib/institute/activity-store";
import { liveAttendanceStore } from "@/lib/attendance/live-attendance-store";
import { documentStore } from "@/lib/documents/document-store";

export async function GET() {
  try {
    const allAccounts = credentialsStore.getAll();
    const students = allAccounts.filter((a) => a.role === "STUDENT");
    const totalStudents = students.length;

    const allSubmissions = activityStore.getSubmissions();
    const pendingSubmissions = allSubmissions.filter(
      (s) => s.status === "SUBMITTED" || s.status === "UNDER_REVIEW" || s.status === "NEEDS_REVISION"
    );

    // Fetch real live attendance sessions for all students
    const liveSessions = liveAttendanceStore.getAll();
    const workingSessions = liveSessions.filter((s) => s.status === "WORKING");
    const breakSessions = liveSessions.filter((s) => s.status === "ON_BREAK");
    const completedSessions = liveSessions.filter((s) => s.status === "COMPLETED");
    const notCheckedInSessions = liveSessions.filter((s) => s.status === "NOT_CHECKED_IN");

    // Real document counts
    const allDocs = documentStore.getAll();
    const certificates = allDocs.length;

    const present = workingSessions.length + breakSessions.length + completedSessions.length;
    const working = workingSessions.length;
    const onBreak = breakSessions.length;
    const notCheckedIn = notCheckedInSessions.length;

    const presentPct = totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0;
    const workingPct = totalStudents > 0 ? Math.round((working / totalStudents) * 100) : 0;
    const breakPct = totalStudents > 0 ? Math.round((onBreak / totalStudents) * 100) : 0;
    const notCheckedInPct = totalStudents > 0 ? Math.round((notCheckedIn / totalStudents) * 100) : 0;

    const studentCollegeMap: Record<string, string> = {
      "fenil.patel@akashtechnolabs.com": "Gujarat Technological University (GTU)",
      "priya.sharma@akashtechnolabs.com": "Silver Oak University",
      "huntking001@gmail.com": "Nirma University",
      "huntking002@gmail.com": "Parul University",
      "huntarmy001@gmail.com": "Gujarat Technological University (GTU)",
    };

    const studentTechMap: Record<string, string> = {
      "fenil.patel@akashtechnolabs.com": "AI & Machine Learning",
      "priya.sharma@akashtechnolabs.com": "Full Stack Web Development",
      "huntking001@gmail.com": "Cloud Computing & DevOps",
      "huntking002@gmail.com": "Cybersecurity & Ethical Hacking",
      "huntarmy001@gmail.com": "Python & Cloud DevOps",
    };

    const recentRegistrations = students.slice(0, 10).map((s, idx) => {
      const regDate = s.createdAt ? new Date(s.createdAt) : new Date();
      const email = s.email.toLowerCase().trim();
      return {
        id: s.id,
        student: s.name,
        email: s.email,
        college: studentCollegeMap[email] || "Akash Technolabs Campus",
        technology: studentTechMap[email] || "Information Technology",
        status: "APPROVED",
        date: regDate.toLocaleDateString("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }),
      };
    });

    const recentSubmissions = allSubmissions.slice(0, 5).map((sub) => ({
      id: sub.id,
      activityId: sub.activityId,
      activityTitle: sub.activityTitle,
      studentId: sub.studentId,
      studentName: sub.studentName,
      status: sub.status,
      score: sub.score,
      maxScore: 100,
      submittedAt: sub.submittedAt,
    }));

    return NextResponse.json({
      metrics: {
        totalStudents,
        pendingApprovals: pendingSubmissions.length,
        activeInterns: totalStudents,
        completedInternships: 0,
        activePrograms: 4,
        enrollments: totalStudents,
        attendanceCompliance: "98.4%",
        certificates,
        attendance: {
          present,
          presentPct: `${presentPct}%`,
          working,
          workingPct: `${workingPct}%`,
          onBreak,
          breakPct: `${breakPct}%`,
          notCheckedIn,
          notCheckedInPct: `${notCheckedInPct}%`,
        },
      },
      liveSessions,
      recentRegistrations,
      recentSubmissions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load dashboard metrics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
