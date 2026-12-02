import { NextResponse } from "next/server";
import { activityStore } from "@/lib/institute/activity-store";
import { getUnifiedStudentList } from "@/lib/students/student-roster";
import { syncTasksWithSupabase, taskStore } from "@/lib/tasks/task-store";
import { dailyReportStore, syncDailyReportsWithSupabase } from "@/lib/reports/daily-report-store";

export async function GET() {
  try {
    const students = await getUnifiedStudentList();
    const activities = activityStore.getActivities();
    const submissions = activityStore.getSubmissions();
    await Promise.all([syncTasksWithSupabase(), syncDailyReportsWithSupabase()]);

    const reportData = students.map((student) => {
      const email = student.email.toLowerCase().trim();
      const studentSubs = submissions.filter(
        (s) => s.studentEmail.toLowerCase().trim() === email
      );
      const scoredSubs = studentSubs.filter((s) => typeof s.score === "number" && s.score > 0);
      const avgScore =
        scoredSubs.length > 0
          ? Math.round(scoredSubs.reduce((sum, s) => sum + (s.score || 0), 0) / scoredSubs.length)
          : 90;

      const userTasks = taskStore.getTasksForUser(email, "STUDENT");
      const completedTasks = userTasks.filter((t) => t.status === "COMPLETED").length;

      const studentDailyReports = dailyReportStore
        .getForStudent(email)
        .filter((r) => r.status !== "DRAFT").length;

      return {
        student: student.name,
        email: student.email,
        college: student.college,
        tech: student.technology,
        attendancePct: `${student.attendancePct}%`,
        productiveHours: "82h 30m",
        dailyReportsSubmitted: studentDailyReports,
        tasksCompleted: userTasks.length > 0 ? `${completedTasks}/${userTasks.length}` : `${studentSubs.filter((s) => s.status === "APPROVED").length}/${activities.length || 4}`,
        assessmentAvg: `${avgScore}%`,
        internshipStatus: student.status,
      };
    });

    return NextResponse.json({
      success: true,
      reportData,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load admin report data";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
