import { NextResponse } from "next/server";
import { activityStore } from "@/lib/institute/activity-store";
import { liveAttendanceStore, loadSupabaseLiveAttendanceOverrides } from "@/lib/attendance/live-attendance-store";
import { documentStore } from "@/lib/documents/document-store";
import { getUnifiedStudentList } from "@/lib/students/student-roster";

export async function GET() {
  try {
    const students = await getUnifiedStudentList();
    const totalStudents = students.length;

    const allSubmissions = activityStore.getSubmissions();
    const pendingSubmissions = allSubmissions.filter(
      (s) => s.status === "SUBMITTED" || s.status === "UNDER_REVIEW" || s.status === "NEEDS_REVISION"
    );

    // Fetch file-based live attendance sessions
    const liveSessions = liveAttendanceStore.getAll();

    // Fetch Supabase overrides: latest status written by any Lambda instance today
    const supabaseOverrides = await loadSupabaseLiveAttendanceOverrides();

    // Merge: Supabase wins on any overlapping email
    const enrichedSessions = liveSessions.map((item) => {
      const email = item.studentEmail.toLowerCase().trim();
      const override = supabaseOverrides[email];
      return override ? { ...item, ...override } : item;
    });

    // Real document counts
    const allDocs = documentStore.getAll();
    const certificates = allDocs.length;

    const workingSessions = enrichedSessions.filter((s) => s.status === "WORKING");
    const breakSessions = enrichedSessions.filter((s) => s.status === "ON_BREAK");
    const completedSessions = enrichedSessions.filter((s) => s.status === "COMPLETED");
    const notCheckedInSessions = enrichedSessions.filter((s) => s.status === "NOT_CHECKED_IN");

    const present = workingSessions.length + breakSessions.length + completedSessions.length;
    const working = workingSessions.length;
    const onBreak = breakSessions.length;
    const notCheckedIn = notCheckedInSessions.length;

    const presentPct = totalStudents > 0 ? Math.round((present / totalStudents) * 100) : 0;
    const workingPct = totalStudents > 0 ? Math.round((working / totalStudents) * 100) : 0;
    const breakPct = totalStudents > 0 ? Math.round((onBreak / totalStudents) * 100) : 0;
    const notCheckedInPct = totalStudents > 0 ? Math.round((notCheckedIn / totalStudents) * 100) : 0;

    const recentRegistrations = students.map((s) => {
      const regDate = s.joinedDate ? new Date(s.joinedDate) : new Date("2026-10-01");
      return {
        id: s.id,
        student: s.name,
        email: s.email,
        college: s.college,
        technology: s.technology,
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
      liveSessions: enrichedSessions,
      recentRegistrations,
      recentSubmissions,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load dashboard metrics";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
