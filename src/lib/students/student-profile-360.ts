import { createAdminClient } from "../supabase/admin";
import { getUnifiedStudentList, UnifiedStudent } from "./student-roster";
import { expandEquivalentEmails, syncTasksWithSupabase, taskStore, TaskItem } from "../tasks/task-store";
import { documentStore, OfficialOfferLetter, syncDocumentsWithSupabase } from "../documents/document-store";
import { EmailDeliveryRecord, syncEmailHistoryWithSupabase } from "../documents/email-delivery-store";
import { dailyReportStore, DailyWorkReport, syncDailyReportsWithSupabase } from "../reports/daily-report-store";
import {
  liveAttendanceStore,
  loadSupabaseLiveAttendanceOverrides,
  StudentLiveAttendance,
} from "../attendance/live-attendance-store";
import { assessmentStore, AssessmentAttempt } from "../assessments/assessment-store";
import { activityStore } from "../institute/activity-store";
import type { ActivitySubmission } from "../../types/activity";

export interface StudentAttendanceSessionRecord {
  id: string;
  workDate: string;
  status: string;
  clockInTime: string | null;
  clockOutTime: string | null;
  breakDurationMinutes: number;
  workedMinutes: number;
  location?: string;
  currentTask?: string;
  shiftHours?: string;
  lastHeartbeat?: string;
  source: "LIVE_CACHE" | "AUDIT_LOG" | "WORK_SESSION";
}

export interface StudentTimelineItem {
  id: string;
  timestamp: string;
  category:
    | "DOCUMENT"
    | "EMAIL"
    | "TASK"
    | "DAILY_REPORT"
    | "ATTENDANCE"
    | "ASSESSMENT"
    | "ACTIVITY"
    | "ACCOUNT";
  title: string;
  subtitle: string;
  status: string;
}

export interface StudentProfile360Data {
  profile: UnifiedStudent;
  documents: OfficialOfferLetter[];
  emails: EmailDeliveryRecord[];
  dailyReports: DailyWorkReport[];
  tasks: TaskItem[];
  attendance: {
    today: StudentLiveAttendance | null;
    sessions: StudentAttendanceSessionRecord[];
    totalDaysLogged: number;
    totalWorkedMinutes: number;
    totalBreakMinutes: number;
  };
  assessments: AssessmentAttempt[];
  activitySubmissions: ActivitySubmission[];
  timeline: StudentTimelineItem[];
  summaryStats: {
    totalDocuments: number;
    approvedDocuments: number;
    pendingDocuments: number;
    totalEmails: number;
    deliveredEmails: number;
    failedEmails: number;
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    groupTasksCount: number;
    totalDailyReports: number;
    submittedReports: number;
    reviewedReports: number;
    totalAttendanceDays: number;
    totalWorkedMinutes: number;
    todayAttendanceStatus: string;
    totalAssessments: number;
    passedAssessments: number;
    avgAssessmentPct: number | null;
    totalActivitySubmissions: number;
  };
}

function normalizePersonName(name?: string | null): string {
  return String(name || "")
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, "")
    .trim()
    .toLowerCase();
}

function isSupabaseAvailable(): boolean {
  if (process.env.NODE_ENV === "test" || process.env.VITEST === "true") return false;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const hasKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY);
  return Boolean(url && !url.includes("dummy.supabase.co") && hasKey);
}

interface PrefetchedAttendanceRows {
  auditRows: Array<Record<string, unknown>>;
  wsRows: Array<Record<string, unknown>>;
}

function isUuidString(val: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);
}

/**
 * Fetches historical live-attendance audit snapshots and work_sessions concurrently
 * in a single parallel wave instead of sequential Supabase round trips.
 */
async function querySupabaseAttendanceRows(
  matchEmailSet: Set<string>,
  studentId: string
): Promise<PrefetchedAttendanceRows> {
  if (!isSupabaseAvailable() || (matchEmailSet.size === 0 && !isUuidString(studentId))) {
    return { auditRows: [], wsRows: [] };
  }

  try {
    const adminClient = createAdminClient();
    const emailList = Array.from(matchEmailSet);
    const hasUuid = isUuidString(studentId);

    const [auditRes, spRes, directWsRes] = await Promise.allSettled([
      emailList.length > 0
        ? adminClient
            .from("audit_logs")
            .select("entity_id, new_status, metadata, created_at")
            .eq("action", "LIVE_ATTENDANCE_STATUS")
            .eq("entity_type", "LIVE_ATTENDANCE")
            .in("entity_id", emailList)
            .order("created_at", { ascending: false })
            .limit(120)
        : Promise.resolve({ data: [] }),
      hasUuid
        ? adminClient.from("student_profiles").select("id").eq("user_id", studentId).maybeSingle()
        : Promise.resolve({ data: null }),
      hasUuid
        ? adminClient
            .from("work_sessions")
            .select("id, work_date, status, clock_in_at, clock_out_at, total_break_minutes, total_worked_minutes")
            .eq("student_id", studentId)
            .order("work_date", { ascending: false })
            .limit(60)
        : Promise.resolve({ data: [] }),
    ]);

    const auditRows =
      auditRes.status === "fulfilled" && Array.isArray(auditRes.value.data)
        ? (auditRes.value.data as Array<Record<string, unknown>>)
        : [];

    const wsRows: Array<Record<string, unknown>> =
      directWsRes.status === "fulfilled" && Array.isArray(directWsRes.value.data)
        ? (directWsRes.value.data as Array<Record<string, unknown>>)
        : [];

    const spId =
      spRes.status === "fulfilled" && spRes.value.data && typeof spRes.value.data.id === "string"
        ? spRes.value.data.id
        : null;

    if (spId && spId !== studentId) {
      const { data: extraWsRows } = await adminClient
        .from("work_sessions")
        .select("id, work_date, status, clock_in_at, clock_out_at, total_break_minutes, total_worked_minutes")
        .eq("student_id", spId)
        .order("work_date", { ascending: false })
        .limit(60);
      if (Array.isArray(extraWsRows)) {
        wsRows.push(...(extraWsRows as Array<Record<string, unknown>>));
      }
    }

    return { auditRows, wsRows };
  } catch {
    return { auditRows: [], wsRows: [] };
  }
}

function mergeAttendanceSessions(
  todayRecord: StudentLiveAttendance | null,
  prefetched: PrefetchedAttendanceRows
): StudentAttendanceSessionRecord[] {
  const byDate = new Map<string, StudentAttendanceSessionRecord>();

  if (todayRecord) {
    const todayDate = todayRecord.workDate || new Date().toISOString().split("T")[0];
    byDate.set(todayDate, {
      id: `live_${todayDate}`,
      workDate: todayDate,
      status: todayRecord.status,
      clockInTime: todayRecord.clockInTime,
      clockOutTime: todayRecord.clockOutTime,
      breakDurationMinutes: todayRecord.breakDurationMinutes || 0,
      workedMinutes: todayRecord.workedMinutes || 0,
      location: todayRecord.location,
      currentTask: todayRecord.currentTask,
      shiftHours: todayRecord.shiftHours,
      lastHeartbeat: todayRecord.lastHeartbeat,
      source: "LIVE_CACHE",
    });
  }

  for (const row of prefetched.auditRows) {
    const meta = (row.metadata || {}) as Record<string, unknown>;
    const workDate =
      String(meta.workDate || "").trim() ||
      String(row.created_at || "").split("T")[0];
    if (!workDate || byDate.has(workDate)) continue;

    byDate.set(workDate, {
      id: `audit_${workDate}`,
      workDate,
      status: String(row.new_status || meta.status || "NOT_CHECKED_IN"),
      clockInTime: (meta.clockInTime as string | null) ?? null,
      clockOutTime: (meta.clockOutTime as string | null) ?? null,
      breakDurationMinutes: Number(meta.breakDurationMinutes) || 0,
      workedMinutes: Number(meta.workedMinutes) || 0,
      location: (meta.location as string | undefined) || undefined,
      currentTask: (meta.currentTask as string | undefined) || undefined,
      shiftHours: (meta.shiftHours as string | undefined) || undefined,
      lastHeartbeat: (meta.lastHeartbeat as string | undefined) || String(row.created_at || ""),
      source: "AUDIT_LOG",
    });
  }

  for (const ws of prefetched.wsRows) {
    const workDate = String(ws.work_date || "").split("T")[0];
    if (!workDate || byDate.has(workDate)) continue;
    byDate.set(workDate, {
      id: String(ws.id || `ws_${workDate}`),
      workDate,
      status: String(ws.status || "COMPLETED"),
      clockInTime: (ws.clock_in_at as string | null) ?? null,
      clockOutTime: (ws.clock_out_at as string | null) ?? null,
      breakDurationMinutes: Number(ws.total_break_minutes) || 0,
      workedMinutes: Number(ws.total_worked_minutes) || 0,
      source: "WORK_SESSION",
    });
  }

  return Array.from(byDate.values()).sort((a, b) => b.workDate.localeCompare(a.workDate));
}

/**
 * Builds a complete 360-degree profile for a single student across documents, email history,
 * daily work reports, individual + group tasks with history, attendance, assessments, and activities.
 */
export async function getStudentFullProfile(params: {
  email?: string;
  id?: string;
  name?: string;
  forceRefresh?: boolean;
}): Promise<StudentProfile360Data | null> {
  const cleanEmailParam = (params.email || "").toLowerCase().trim();
  const cleanIdParam = (params.id || "").trim();
  const forceRefresh = Boolean(params.forceRefresh);

  if (!cleanEmailParam && !cleanIdParam) {
    return null;
  }

  const equivParamSet = cleanEmailParam ? expandEquivalentEmails(cleanEmailParam) : new Set<string>();

  // Execute roster resolution, all 5 store syncs, and prefetched attendance history in a SINGLE parallel wave
  const [
    rosterRes,
    ,
    emailHistoryRes,
    ,
    ,
    liveOverridesRes,
    prefetchedAttendanceRes,
  ] = await Promise.allSettled([
    getUnifiedStudentList({ forceRefresh }),
    syncDocumentsWithSupabase(forceRefresh),
    syncEmailHistoryWithSupabase(forceRefresh),
    syncDailyReportsWithSupabase(forceRefresh),
    syncTasksWithSupabase(forceRefresh),
    loadSupabaseLiveAttendanceOverrides(forceRefresh),
    equivParamSet.size > 0
      ? querySupabaseAttendanceRows(equivParamSet, cleanIdParam)
      : Promise.resolve({ auditRows: [], wsRows: [] }),
  ]);

  const roster = rosterRes.status === "fulfilled" ? rosterRes.value : [];

  let matchedStudent = roster.find((s) => {
    const sEmail = s.email.toLowerCase().trim();
    if (cleanIdParam && s.id === cleanIdParam) return true;
    if (cleanEmailParam && (sEmail === cleanEmailParam || equivParamSet.has(sEmail))) return true;
    return false;
  });

  if (!matchedStudent) {
    const fallbackName =
      params.name?.trim() ||
      (cleanEmailParam ? cleanEmailParam.split("@")[0] : "Student Intern");
    matchedStudent = {
      id: cleanIdParam || `usr-${Date.now()}`,
      name: fallbackName,
      email: cleanEmailParam || "",
      phone: "+91 00000 00000",
      college: "Akash Technolabs Campus",
      university: "Gujarat Technological University",
      technology: "Engineering Track",
      complianceStatus: "VERIFIED",
      attendancePct: 0,
      tasksCompleted: "0/0",
      status: "ACTIVE",
      joinedDate: new Date().toISOString().split("T")[0],
    };
  }

  const canonicalEmail = matchedStudent.email.toLowerCase().trim();
  const matchEmailSet = canonicalEmail ? expandEquivalentEmails(canonicalEmail) : new Set<string>();
  if (cleanEmailParam) {
    for (const eq of expandEquivalentEmails(cleanEmailParam)) {
      matchEmailSet.add(eq);
    }
  }
  const targetNormName = normalizePersonName(matchedStudent.name);

  const matchesRecord = (recEmail?: string | null, recName?: string | null, recId?: string | null) => {
    const cleanRecEmail = (recEmail || "").toLowerCase().trim();
    if (cleanRecEmail && matchEmailSet.has(cleanRecEmail)) return true;
    if (matchedStudent!.id && recId && recId === matchedStudent!.id) return true;
    if (targetNormName && normalizePersonName(recName) === targetNormName) return true;
    return false;
  };

  // 1. Official Letters & Certificates
  const documents = documentStore
    .getAll()
    .filter((d) => matchesRecord(d.recipient_email, d.recipient_name, d.member_id));

  // 2. Email Dispatch History
  const allEmails =
    emailHistoryRes.status === "fulfilled" && Array.isArray(emailHistoryRes.value)
      ? emailHistoryRes.value
      : [];
  const emails = allEmails.filter((r) => matchesRecord(r.recipientEmail, r.candidateName, r.candidateId));

  // 3. Daily Work Reports across all equivalent email addresses
  const reportMap = new Map<string, DailyWorkReport>();
  for (const em of matchEmailSet) {
    for (const rep of dailyReportStore.getForStudent(em)) {
      reportMap.set(rep.id, rep);
    }
  }
  const dailyReports = Array.from(reportMap.values()).sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });

  // 4. Assigned Tasks (Individual + Group) with full notes/deliverables/history
  const taskMap = new Map<string, TaskItem>();
  for (const em of matchEmailSet) {
    for (const t of taskStore.getTasksForUser(em, "STUDENT")) {
      taskMap.set(t.id, t);
    }
  }
  const tasks = Array.from(taskMap.values()).sort((a, b) =>
    (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "")
  );

  // 5. Attendance & Work Sessions
  const liveOverrides =
    liveOverridesRes.status === "fulfilled" ? liveOverridesRes.value : {};
  const allLive = liveAttendanceStore.getAll();
  let todayRecord: StudentLiveAttendance | null = null;
  for (const em of matchEmailSet) {
    const localRec = allLive.find((l) => l.studentEmail.toLowerCase().trim() === em);
    const remoteOverride = liveOverrides[em];
    if (localRec || remoteOverride) {
      todayRecord = {
        studentId: localRec?.studentId || matchedStudent.id,
        studentName: localRec?.studentName || matchedStudent.name,
        studentEmail: localRec?.studentEmail || matchedStudent.email,
        technology: remoteOverride?.technology || localRec?.technology || matchedStudent.technology,
        college: remoteOverride?.college || localRec?.college || matchedStudent.college,
        currentTask: remoteOverride?.currentTask || localRec?.currentTask,
        shiftHours: remoteOverride?.shiftHours || localRec?.shiftHours,
        workDate: remoteOverride?.workDate || localRec?.workDate || new Date().toISOString().split("T")[0],
        status: (remoteOverride?.status || localRec?.status || "NOT_CHECKED_IN") as StudentLiveAttendance["status"],
        clockInTime: remoteOverride?.clockInTime ?? localRec?.clockInTime ?? null,
        clockOutTime: remoteOverride?.clockOutTime ?? localRec?.clockOutTime ?? null,
        currentBreak: remoteOverride?.currentBreak ?? localRec?.currentBreak ?? null,
        breakDurationMinutes: remoteOverride?.breakDurationMinutes ?? localRec?.breakDurationMinutes ?? 0,
        workedMinutes: remoteOverride?.workedMinutes ?? localRec?.workedMinutes ?? 0,
        lastHeartbeat: remoteOverride?.lastHeartbeat || localRec?.lastHeartbeat || new Date().toISOString(),
        location: remoteOverride?.location || localRec?.location,
      };
      break;
    }
  }

  const needsAttendanceFallback =
    equivParamSet.size === 0 ||
    Array.from(matchEmailSet).some((e) => !equivParamSet.has(e)) ||
    (isUuidString(matchedStudent.id) && matchedStudent.id !== cleanIdParam);

  const attendanceRows = needsAttendanceFallback
    ? await querySupabaseAttendanceRows(matchEmailSet, matchedStudent.id)
    : prefetchedAttendanceRes.status === "fulfilled"
      ? prefetchedAttendanceRes.value
      : { auditRows: [], wsRows: [] };

  const sessions = mergeAttendanceSessions(todayRecord, attendanceRows);
  const activeLoggedSessions = sessions.filter(
    (s) => s.status !== "NOT_CHECKED_IN" || Boolean(s.clockInTime) || s.workedMinutes > 0
  );

  // 6. Assessments & Activity Submissions
  const assessments = assessmentStore
    .getAllAttempts()
    .filter((a) => matchesRecord(a.student_email, a.student_name))
    .sort((a, b) => (b.submitted_at || "").localeCompare(a.submitted_at || ""));

  const activitySubmissions = activityStore
    .getSubmissions()
    .filter((sub) => matchesRecord(sub.studentEmail, sub.studentName, sub.studentId))
    .sort((a, b) => (b.submittedAt || "").localeCompare(a.submittedAt || ""));

  // 7. Build real chronological Activity Timeline from observed student events
  const timeline: StudentTimelineItem[] = [];
  for (const doc of documents) {
    timeline.push({
      id: `tl_doc_${doc.id}`,
      timestamp: doc.approved_at || doc.created_at || matchedStudent.joinedDate,
      category: "DOCUMENT",
      title: `${doc.title} (${doc.document_number})`,
      subtitle: `${doc.recipient_role} • ${doc.status}`,
      status: doc.status,
    });
  }
  for (const mail of emails) {
    timeline.push({
      id: `tl_mail_${mail.id}`,
      timestamp: mail.sentAt,
      category: "EMAIL",
      title: `Email: ${mail.emailSubject}`,
      subtitle: `To ${mail.recipientEmail || "N/A"} via ${mail.provider}`,
      status: mail.status,
    });
  }
  for (const rep of dailyReports) {
    timeline.push({
      id: `tl_rep_${rep.id}`,
      timestamp: rep.submittedAt || rep.updatedAt,
      category: "DAILY_REPORT",
      title: `Daily Work Report (${rep.date})`,
      subtitle: `${rep.entries.length} activity time slot(s)`,
      status: rep.status,
    });
  }
  for (const task of tasks) {
    timeline.push({
      id: `tl_task_${task.id}`,
      timestamp: task.updatedAt || task.createdAt,
      category: "TASK",
      title: `${task.isGroupTask ? `[Group: ${task.groupName || "Team"}] ` : ""}${task.title}`,
      subtitle: `Progress ${task.progress}% • Priority ${task.priority}`,
      status: task.status,
    });
  }
  for (const sess of activeLoggedSessions) {
    timeline.push({
      id: `tl_att_${sess.id}`,
      timestamp: sess.lastHeartbeat || `${sess.workDate}T09:00:00.000Z`,
      category: "ATTENDANCE",
      title: `Work Session (${sess.workDate})`,
      subtitle: `Worked ${Math.floor(sess.workedMinutes / 60)}h ${sess.workedMinutes % 60}m • Break ${sess.breakDurationMinutes}m`,
      status: sess.status,
    });
  }
  for (const att of assessments) {
    timeline.push({
      id: `tl_exam_${att.id}`,
      timestamp: att.submitted_at,
      category: "ASSESSMENT",
      title: `Exam: ${att.assessment_title}`,
      subtitle: `Score ${att.percentage}% (${att.score}/${att.total_marks})`,
      status: att.passed ? "PASSED" : "FAILED",
    });
  }
  for (const sub of activitySubmissions) {
    timeline.push({
      id: `tl_act_${sub.id}`,
      timestamp: sub.submittedAt,
      category: "ACTIVITY",
      title: `Activity: ${sub.activityTitle}`,
      subtitle: sub.score !== undefined ? `Score: ${sub.score} pts` : "Submission recorded",
      status: sub.status,
    });
  }

  timeline.sort((a, b) => {
    const ta = Date.parse(a.timestamp || "0") || 0;
    const tb = Date.parse(b.timestamp || "0") || 0;
    return tb - ta;
  });

  const avgAssessmentPct =
    assessments.length > 0
      ? Math.round(
          (assessments.reduce((acc, a) => acc + (a.percentage || 0), 0) / assessments.length) * 10
        ) / 10
      : null;

  return {
    profile: matchedStudent,
    documents,
    emails,
    dailyReports,
    tasks,
    attendance: {
      today: todayRecord,
      sessions,
      totalDaysLogged: activeLoggedSessions.length,
      totalWorkedMinutes: activeLoggedSessions.reduce((s, r) => s + (r.workedMinutes || 0), 0),
      totalBreakMinutes: activeLoggedSessions.reduce((s, r) => s + (r.breakDurationMinutes || 0), 0),
    },
    assessments,
    activitySubmissions,
    timeline: timeline.slice(0, 60),
    summaryStats: {
      totalDocuments: documents.length,
      approvedDocuments: documents.filter((d) => d.approval_status === "APPROVED" || d.status === "ISSUED" || d.status === "ACCEPTED").length,
      pendingDocuments: documents.filter((d) => d.status === "PENDING_APPROVAL" || d.approval_status === "PENDING").length,
      totalEmails: emails.length,
      deliveredEmails: emails.filter((e) => e.status === "DELIVERED" || e.status === "SENT").length,
      failedEmails: emails.filter((e) => e.status !== "DELIVERED" && e.status !== "SENT").length,
      totalTasks: tasks.length,
      completedTasks: tasks.filter((t) => t.status === "COMPLETED").length,
      inProgressTasks: tasks.filter((t) => t.status === "IN_PROGRESS").length,
      groupTasksCount: tasks.filter((t) => t.isGroupTask).length,
      totalDailyReports: dailyReports.length,
      submittedReports: dailyReports.filter((r) => r.status === "SUBMITTED").length,
      reviewedReports: dailyReports.filter((r) => r.status === "REVIEWED").length,
      totalAttendanceDays: activeLoggedSessions.length,
      totalWorkedMinutes: activeLoggedSessions.reduce((s, r) => s + (r.workedMinutes || 0), 0),
      todayAttendanceStatus: todayRecord?.status || "NOT_CHECKED_IN",
      totalAssessments: assessments.length,
      passedAssessments: assessments.filter((a) => a.passed).length,
      avgAssessmentPct,
      totalActivitySubmissions: activitySubmissions.length,
    },
  };
}
