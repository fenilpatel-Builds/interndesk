"use client";

import React, { useEffect, useState } from "react";
import {
  X,
  RefreshCw,
  Loader2,
  FileText,
  Mail,
  ClipboardList,
  CheckSquare,
  Clock,
  Award,
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  Calendar,
  Building2,
  GraduationCap,
  Phone,
  Users,
  Send,
  History,
  Trash2,
  Sparkles,
  BookOpen,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/utils";
import { downloadAkashOfferLetterPdf } from "@/lib/documents/akash-pdf-generator";
import { generateExamCertificatePdf } from "@/lib/assessments/certificate-pdf-generator";
import type { StudentProfile360Data } from "@/lib/students/student-profile-360";
import type { OfficialOfferLetter } from "@/lib/documents/document-store";
import type { AssessmentAttempt } from "@/lib/assessments/assessment-store";

export interface Student360BasicInfo {
  id: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  university: string;
  technology: string;
  program: string;
  status: "ACTIVE" | "PENDING_APPROVAL" | "COMPLETED" | "SUSPENDED";
  joinedDate: string;
  tasksCompleted: string;
}

export interface Student360ModalProps {
  student: Student360BasicInfo | null;
  onClose: () => void;
  onRequestDelete?: (student: Student360BasicInfo) => void;
}

type TabKey =
  | "OVERVIEW"
  | "LETTERS"
  | "EMAILS"
  | "REPORTS"
  | "TASKS"
  | "ATTENDANCE"
  | "EXAMS";

function formatDurationMinutes(mins?: number | null): string {
  const m = Math.max(0, Math.round(mins || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${String(rem).padStart(2, "0")}m`;
}

function formatTimeDisplay(isoOrStr?: string | null): string {
  if (!isoOrStr) return "—";
  const d = new Date(isoOrStr);
  if (isNaN(d.getTime())) return isoOrStr;
  return d.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

function formatDateTimeDisplay(iso?: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function Student360Modal({
  student,
  onClose,
  onRequestDelete,
}: Student360ModalProps) {
  const [activeTab, setActiveTab] = useState<TabKey>("OVERVIEW");
  const [data, setData] = useState<StudentProfile360Data | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  const loadFullProfile = async (target: Student360BasicInfo) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        email: target.email || "",
        id: target.id || "",
        name: target.name || "",
      });
      const res = await fetch(`/api/admin/students/profile?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        throw new Error(json.error || "Failed to load complete student history.");
      }
      setData(json as StudentProfile360Data);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Unable to load student history."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (student) {
      setActiveTab("OVERVIEW");
      setData(null);
      setExpandedDocId(null);
      setExpandedTaskId(null);
      loadFullProfile(student);
    }
  }, [student?.id, student?.email]);

  useEffect(() => {
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    if (student) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", onEsc);
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", onEsc);
    };
  }, [student, onClose]);

  if (!student) return null;

  const profile = data?.profile || {
    ...student,
    enrollmentId: "",
    complianceStatus: "VERIFIED" as const,
    attendancePct: 0,
  };
  const stats = data?.summaryStats;

  const handleDownloadLetterPdf = async (doc: OfficialOfferLetter) => {
    setDownloadingDocId(doc.id);
    try {
      const cleanName = (
        doc.template_data?.student_name ||
        doc.recipient_name ||
        profile.name
      )
        .replace(/^(Mr\.|Ms\.)\s*/i, "")
        .trim();

      await downloadAkashOfferLetterPdf(
        {
          salutation: doc.template_data?.salutation || "Mr.",
          studentName: cleanName,
          internshipPosition:
            doc.recipient_role || `${doc.template_data?.technology || profile.technology} Intern`,
          technology: doc.template_data?.technology || profile.technology,
          commencementDate: doc.template_data?.commencement_date || "01-06-2026",
          continueUntilDate: doc.template_data?.continue_until_date || "30-11-2026",
          letterDate: doc.issued_date,
          documentNumber: doc.document_number,
          title: doc.title,
          customDescription: doc.description_content || undefined,
          isCustomEdited: Boolean(doc.description_content),
          templateType: doc.template_type,
          customUniversity: doc.template_data?.university,
          purpose: doc.template_data?.purpose,
          signatoryName: doc.template_data?.signatory_name || "Akash Padhiyar",
          signatoryRole: doc.template_data?.signatory_title || "CEO",
          attachedFile: doc.attached_file || doc.template_data?.attached_file,
        },
        `${doc.document_number || cleanName}_${doc.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`
      );
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleDownloadExamCertPdf = async (attempt: AssessmentAttempt) => {
    setDownloadingDocId(attempt.id);
    try {
      const bytes = await generateExamCertificatePdf(attempt);
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${profile.name.replace(/\s+/g, "_")}_${attempt.assessment_title.replace(/[^a-zA-Z0-9_-]/g, "_")}_Certificate.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setDownloadingDocId(null);
    }
  };

  const tabs: Array<{ key: TabKey; label: string; count?: number; icon: React.ReactNode }> = [
    { key: "OVERVIEW", label: "Overview & Timeline", icon: <Sparkles className="w-3.5 h-3.5" /> },
    {
      key: "LETTERS",
      label: "Letters & Certificates",
      count: (stats?.totalDocuments ?? 0) + (stats?.passedAssessments ?? 0),
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      key: "EMAILS",
      label: "Emails Sent & History",
      count: stats?.totalEmails,
      icon: <Mail className="w-3.5 h-3.5" />,
    },
    {
      key: "REPORTS",
      label: "Work Reports",
      count: stats?.totalDailyReports,
      icon: <ClipboardList className="w-3.5 h-3.5" />,
    },
    {
      key: "TASKS",
      label: "Tasks & History",
      count: stats?.totalTasks,
      icon: <CheckSquare className="w-3.5 h-3.5" />,
    },
    {
      key: "ATTENDANCE",
      label: "Attendance & Sessions",
      count: stats?.totalAttendanceDays,
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    {
      key: "EXAMS",
      label: "Exams & Activities",
      count: (stats?.totalAssessments ?? 0) + (stats?.totalActivitySubmissions ?? 0),
      icon: <Award className="w-3.5 h-3.5" />,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5">
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs transition-opacity animate-in fade-in"
        onClick={onClose}
      />

      <div className="relative z-10 w-full max-w-5xl max-h-[92vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-black text-base tracking-tight shrink-0">
              {profile.name
                .split(" ")
                .map((n) => n[0])
                .join("")
                .slice(0, 2)
                .toUpperCase()}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-base sm:text-lg font-extrabold truncate">
                  {profile.name}
                </h3>
                <StatusBadge status={profile.status} />
                <span className="text-[10px] font-bold bg-white/15 border border-white/20 px-2 py-0.5 rounded-full">
                  {profile.technology}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-blue-100">
                <span className="font-mono">{profile.email}</span>
                <span>•</span>
                <span>{profile.phone}</span>
                <span>•</span>
                <span>Joined {formatDate(profile.joinedDate)}</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={loading}
              onClick={() => loadFullProfile(student)}
              className="bg-white/10 hover:bg-white/20 text-white border-white/25 text-xs font-bold h-8 px-3 rounded-xl cursor-pointer flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-xl text-white/80 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* KPI Quick Strip */}
        <div className="bg-slate-50 border-b border-slate-200 px-5 py-3 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("LETTERS")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Letters &amp; Certs
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats ? `${stats.totalDocuments} Letters` : "—"}
            </p>
            <span className="text-[10px] text-emerald-700 font-semibold">
              {stats ? `${stats.approvedDocuments} approved` : "Loading..."}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("EMAILS")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Emails Sent
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats ? `${stats.totalEmails} Emails` : "—"}
            </p>
            <span className="text-[10px] text-emerald-700 font-semibold">
              {stats ? `${stats.deliveredEmails} delivered` : "Loading..."}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("TASKS")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Assigned Tasks
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats ? `${stats.completedTasks} / ${stats.totalTasks} Done` : profile.tasksCompleted}
            </p>
            <span className="text-[10px] text-blue-700 font-semibold">
              {stats ? `${stats.groupTasksCount} group project(s)` : "Loading..."}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("REPORTS")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Daily Reports
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats ? `${stats.totalDailyReports} Reports` : "—"}
            </p>
            <span className="text-[10px] text-indigo-700 font-semibold">
              {stats ? `${stats.reviewedReports} reviewed` : "Loading..."}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ATTENDANCE")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Attendance
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats ? `${stats.totalAttendanceDays} Days` : "—"}
            </p>
            <span className="text-[10px] text-slate-600 font-semibold">
              {stats
                ? `${formatDurationMinutes(stats.totalWorkedMinutes)} total`
                : "Loading..."}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("EXAMS")}
            className="text-left p-2.5 rounded-xl bg-white border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
          >
            <span className="text-[10px] font-bold text-slate-400 uppercase block">
              Exams &amp; Work
            </span>
            <p className="text-sm font-black text-slate-900 mt-0.5">
              {stats?.avgAssessmentPct !== null && stats?.avgAssessmentPct !== undefined
                ? `${stats.avgAssessmentPct}% Avg`
                : `${stats?.totalAssessments ?? 0} Exams`}
            </p>
            <span className="text-[10px] text-emerald-700 font-semibold">
              {stats ? `${stats.totalActivitySubmissions} activity sub.` : "Loading..."}
            </span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="bg-white border-b border-slate-200 px-5 pt-2.5 flex items-center gap-1.5 overflow-x-auto scrollbar-none shrink-0">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setActiveTab(tab.key)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-t-xl border-b-2 transition-colors whitespace-nowrap cursor-pointer ${
                activeTab === tab.key
                  ? "border-[#0F4C81] text-[#0F4C81] bg-blue-50/50"
                  : "border-transparent text-slate-500 hover:text-slate-800 hover:bg-slate-50"
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
              {typeof tab.count === "number" && (
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                    activeTab === tab.key
                      ? "bg-[#0F4C81] text-white"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {tab.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 font-semibold flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {loading && !data ? (
            <div className="py-16 flex flex-col items-center justify-center gap-2 text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-[#0F4C81]" />
              <span className="font-semibold text-slate-700">
                Loading full student profile, letters, emails, reports, tasks &amp; attendance...
              </span>
            </div>
          ) : (
            <>
              {/* TAB 1: OVERVIEW */}
              {activeTab === "OVERVIEW" && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Building2 className="w-3.5 h-3.5 text-[#0F4C81]" />
                        Student &amp; Academic Details
                      </h4>
                      <div className="grid grid-cols-2 gap-2.5 text-slate-700">
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">Full Name</span>
                          <span className="font-bold text-slate-900">{profile.name}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">Phone</span>
                          <span className="font-mono flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" />
                            {profile.phone}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">College</span>
                          <span className="font-semibold text-slate-800">{profile.college}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">University</span>
                          <span className="font-semibold text-slate-800 flex items-center gap-1">
                            <GraduationCap className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">{profile.university}</span>
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">Program</span>
                          <span className="font-bold text-blue-900">{profile.program}</span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-slate-400 block">Joined Date</span>
                          <span className="font-semibold flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-slate-400" />
                            {formatDate(profile.joinedDate)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2.5">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-[#0F4C81]" />
                        Live Shift &amp; Activity Snapshot
                      </h4>
                      {data?.attendance.today ? (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-slate-600 font-semibold">Today&apos;s Status</span>
                            <StatusBadge status={data.attendance.today.status} />
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-center pt-1">
                            <div className="bg-white rounded-lg border border-slate-200 p-2">
                              <span className="text-[10px] text-slate-400 block">Clock In</span>
                              <span className="font-mono font-bold text-slate-900">
                                {formatTimeDisplay(data.attendance.today.clockInTime)}
                              </span>
                            </div>
                            <div className="bg-white rounded-lg border border-slate-200 p-2">
                              <span className="text-[10px] text-slate-400 block">Clock Out</span>
                              <span className="font-mono font-bold text-slate-900">
                                {formatTimeDisplay(data.attendance.today.clockOutTime)}
                              </span>
                            </div>
                            <div className="bg-white rounded-lg border border-slate-200 p-2">
                              <span className="text-[10px] text-slate-400 block">Worked</span>
                              <span className="font-bold text-emerald-700">
                                {formatDurationMinutes(data.attendance.today.workedMinutes)}
                              </span>
                            </div>
                          </div>
                          {data.attendance.today.currentTask && (
                            <p className="text-[11px] text-slate-600 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
                              <strong>Current Focus:</strong> {data.attendance.today.currentTask}
                            </p>
                          )}
                        </div>
                      ) : (
                        <p className="text-slate-500 py-4 text-center">
                          No attendance check-in recorded yet for today.
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Unified Chronological Timeline */}
                  <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
                        <History className="w-3.5 h-3.5 text-[#0F4C81]" />
                        Recent Student History &amp; Events ({data?.timeline.length || 0})
                      </h4>
                    </div>

                    {!data?.timeline || data.timeline.length === 0 ? (
                      <p className="text-slate-500 text-center py-6">
                        No recorded documents, emails, work reports, tasks, or sessions for this student yet.
                      </p>
                    ) : (
                      <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto pr-1">
                        {data.timeline.slice(0, 25).map((item) => (
                          <div
                            key={item.id}
                            className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  {item.category.replace("_", " ")}
                                </span>
                                <span className="font-bold text-slate-900 truncate">
                                  {item.title}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">{item.subtitle}</p>
                            </div>
                            <div className="text-right shrink-0 space-y-0.5">
                              <StatusBadge status={item.status} />
                              <div className="text-[10px] text-slate-400">
                                {formatDateTimeDisplay(item.timestamp)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: LETTERS & CERTIFICATES */}
              {activeTab === "LETTERS" && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Generated &amp; Issued Official Letters / Certificates ({data?.documents.length || 0})
                    </h4>
                    {!data?.documents || data.documents.length === 0 ? (
                      <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                        No official letters or internship certificates generated for this student yet.
                      </div>
                    ) : (
                      data.documents.map((doc) => (
                        <div
                          key={doc.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-slate-900 text-sm">{doc.title}</span>
                                <StatusBadge status={doc.status} />
                                {doc.attached_file?.name && (
                                  <span className="text-[10px] font-bold bg-blue-50 text-blue-700 px-2 py-0.5 rounded-full">
                                    Attachment: {doc.attached_file.name}
                                  </span>
                                )}
                              </div>
                              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                <span>
                                  Doc Ref: <strong className="font-mono text-slate-800">{doc.document_number}</strong>
                                </span>
                                <span>•</span>
                                <span>Issued: {doc.issued_date}</span>
                                <span>•</span>
                                <span>Role: {doc.recipient_role}</span>
                                {doc.verification_code && (
                                  <>
                                    <span>•</span>
                                    <span className="font-mono">Verify: {doc.verification_code}</span>
                                  </>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2">
                              {doc.description_content && (
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  onClick={() =>
                                    setExpandedDocId(expandedDocId === doc.id ? null : doc.id)
                                  }
                                  className="text-xs h-7 px-2.5 rounded-lg cursor-pointer"
                                >
                                  {expandedDocId === doc.id ? "Hide Text" : "Read Body"}
                                </Button>
                              )}
                              <Button
                                type="button"
                                size="sm"
                                disabled={downloadingDocId === doc.id}
                                onClick={() => handleDownloadLetterPdf(doc)}
                                className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold h-7 px-3 rounded-lg cursor-pointer flex items-center gap-1"
                              >
                                {downloadingDocId === doc.id ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                                <span>Download PDF</span>
                              </Button>
                            </div>
                          </div>

                          {expandedDocId === doc.id && doc.description_content && (
                            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-line leading-relaxed text-[11px]">
                              {doc.description_content}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Assessment Certificates */}
                  {data?.assessments && data.assessments.some((a) => a.passed) && (
                    <div className="space-y-2.5 pt-2">
                      <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                        Earned Assessment Certificates ({data.assessments.filter((a) => a.passed).length})
                      </h4>
                      {data.assessments
                        .filter((a) => a.passed)
                        .map((attempt) => (
                          <div
                            key={`cert_${attempt.id}`}
                            className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/40 flex flex-wrap items-center justify-between gap-2"
                          >
                            <div>
                              <p className="font-bold text-slate-900">
                                {attempt.assessment_title} — Certificate of Merit
                              </p>
                              <p className="text-[11px] text-slate-600">
                                Score: <strong>{attempt.percentage}%</strong> ({attempt.score}/{attempt.total_marks}) • Completed {formatDateTimeDisplay(attempt.submitted_at)}
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              disabled={downloadingDocId === attempt.id}
                              onClick={() => handleDownloadExamCertPdf(attempt)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-7 px-3 rounded-lg cursor-pointer flex items-center gap-1"
                            >
                              {downloadingDocId === attempt.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>Download Certificate PDF</span>
                            </Button>
                          </div>
                        ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 3: EMAILS SENT & HISTORY */}
              {activeTab === "EMAILS" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                      Emails Sent &amp; Delivery Audit ({data?.emails.length || 0})
                    </h4>
                  </div>

                  {!data?.emails || data.emails.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No official letter emails have been sent to this student yet.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {data.emails.map((mail) => {
                        const delivered = mail.status === "DELIVERED" || mail.status === "SENT";
                        return (
                          <div
                            key={mail.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white space-y-2 shadow-2xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-0.5 min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <Send className="w-3.5 h-3.5 text-[#0F4C81]" />
                                  <span className="font-bold text-slate-900">{mail.emailSubject}</span>
                                </div>
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                                  <span>
                                    To: <strong className="font-mono text-slate-700">{mail.recipientEmail || "Missing Email"}</strong>
                                  </span>
                                  <span>•</span>
                                  <span>Sent: {formatDateTimeDisplay(mail.sentAt)}</span>
                                  <span>•</span>
                                  <span>By: {mail.sentBy}</span>
                                  {mail.pdfFilename && (
                                    <>
                                      <span>•</span>
                                      <span className="font-mono text-blue-700">📎 {mail.pdfFilename}</span>
                                    </>
                                  )}
                                </div>
                              </div>

                              <span
                                className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                                  delivered
                                    ? "bg-emerald-100 text-emerald-800"
                                    : mail.status === "MISSING_EMAIL" || mail.status === "INVALID_EMAIL"
                                    ? "bg-amber-100 text-amber-800"
                                    : "bg-red-100 text-red-800"
                                }`}
                              >
                                {delivered ? `✓ ${mail.status} (${mail.provider})` : mail.status}
                              </span>
                            </div>

                            {mail.emailMessage && (
                              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100 text-[11px] text-slate-700 whitespace-pre-line">
                                {mail.emailMessage}
                              </div>
                            )}

                            {!delivered && mail.errorMessage && (
                              <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 font-medium">
                                Delivery Issue: {mail.errorMessage}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 4: DAILY WORK REPORTS */}
              {activeTab === "REPORTS" && (
                <div className="space-y-3">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Submitted &amp; Saved Daily Work Reports ({data?.dailyReports.length || 0})
                  </h4>

                  {!data?.dailyReports || data.dailyReports.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No daily work reports submitted by this student yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.dailyReports.map((rep) => (
                        <div
                          key={rep.id}
                          className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-bold text-slate-900">
                                Date: {formatDate(rep.date)}
                              </span>
                              <span className="text-[11px] text-slate-500">
                                ({rep.entries.length} time slot{rep.entries.length === 1 ? "" : "s"})
                              </span>
                            </div>
                            <div className="flex items-center gap-2">
                              <span className="text-[10px] text-slate-400">
                                Updated {formatDateTimeDisplay(rep.updatedAt)}
                              </span>
                              <StatusBadge status={rep.status} />
                            </div>
                          </div>

                          {rep.entries.length > 0 && (
                            <div className="rounded-lg border border-slate-100 divide-y divide-slate-100 bg-slate-50/70">
                              {rep.entries.map((slot) => (
                                <div key={slot.id} className="px-3 py-2 flex items-start gap-3">
                                  <span className="font-mono font-bold text-[#0F4C81] shrink-0 w-28">
                                    {slot.time}
                                  </span>
                                  <span className="text-slate-700 leading-relaxed">{slot.desc}</span>
                                </div>
                              ))}
                            </div>
                          )}

                          {rep.comment && (
                            <div className="p-2.5 rounded-lg bg-blue-50/70 border border-blue-200 text-[11px] text-blue-900">
                              <strong>Admin Feedback{rep.reviewedBy ? ` (${rep.reviewedBy})` : ""}:</strong>{" "}
                              {rep.comment}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 5: ASSIGNED TASKS & HISTORY */}
              {activeTab === "TASKS" && (
                <div className="space-y-3">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Assigned Tasks (Individual &amp; Group Projects) &amp; Chronological History ({data?.tasks.length || 0})
                  </h4>

                  {!data?.tasks || data.tasks.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No tasks have been assigned individually or via group projects to this student yet.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {data.tasks.map((task) => {
                        const isExpanded = expandedTaskId === task.id;
                        return (
                          <div
                            key={task.id}
                            className="p-4 rounded-xl border border-slate-200 bg-white space-y-2.5 shadow-2xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="space-y-1">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-bold text-slate-900 text-sm">
                                    {task.title}
                                  </span>
                                  <StatusBadge status={task.status} />
                                  {task.isGroupTask ? (
                                    <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                                      <Users className="w-3 h-3" />
                                      Group: {task.groupName || "Team Project"}
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-bold bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full">
                                      Individual
                                    </span>
                                  )}
                                  <span className="text-[10px] font-bold bg-amber-50 text-amber-800 px-2 py-0.5 rounded-full">
                                    {task.priority}
                                  </span>
                                </div>
                                <p className="text-slate-600">{task.description}</p>
                                <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                  <span>Due: {task.dueAt}</span>
                                  <span>•</span>
                                  <span>Tech: {task.technology}</span>
                                  <span>•</span>
                                  <span>Progress: <strong className="text-slate-900">{task.progress}%</strong></span>
                                </div>
                              </div>

                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                                className="text-xs h-7 px-2.5 rounded-lg cursor-pointer"
                              >
                                <History className="w-3 h-3 mr-1" />
                                {isExpanded
                                  ? "Hide History"
                                  : `History & Notes (${task.history?.length || 0})`}
                              </Button>
                            </div>

                            {/* Progress Bar */}
                            <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                              <div
                                className="bg-[#0F4C81] h-1.5 rounded-full"
                                style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                              />
                            </div>

                            {task.isGroupTask && task.groupMembers && task.groupMembers.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                <span className="font-bold text-slate-500">Group Members:</span>
                                {task.groupMembers.map((gm) => (
                                  <span
                                    key={gm}
                                    className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-800 font-mono"
                                  >
                                    {gm}
                                  </span>
                                ))}
                              </div>
                            )}

                            {(task.submissionDetails || task.completionNotes) && (
                              <div className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-200 text-[11px] text-emerald-950 space-y-1">
                                {task.submissionDetails && (
                                  <div>
                                    <strong>Student Submission / Credentials / Update:</strong>{" "}
                                    {task.submissionDetails}
                                  </div>
                                )}
                                {task.completionNotes && (
                                  <div>
                                    <strong>Completion Notes:</strong> {task.completionNotes}
                                  </div>
                                )}
                              </div>
                            )}

                            {task.deliverableLinks && task.deliverableLinks.length > 0 && (
                              <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                <span className="font-bold text-slate-600">Deliverable Links:</span>
                                {task.deliverableLinks.map((url) => (
                                  <a
                                    key={url}
                                    href={url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-[#0F4C81] hover:underline bg-blue-50 px-2 py-0.5 rounded-md font-medium"
                                  >
                                    <span>{url}</span>
                                    <ExternalLink className="w-3 h-3" />
                                  </a>
                                ))}
                              </div>
                            )}

                            {isExpanded && (
                              <div className="pt-2 border-t border-slate-100 space-y-2">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  Task Timeline &amp; Notes History
                                </span>
                                {!task.history || task.history.length === 0 ? (
                                  <p className="text-[11px] text-slate-400">
                                    No timeline entries logged on this task.
                                  </p>
                                ) : (
                                  <div className="space-y-1.5">
                                    {task.history.map((h) => (
                                      <div
                                        key={h.id}
                                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-[11px]"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <span className="font-bold text-slate-800">
                                            {h.actorName}{" "}
                                            <span className="text-[10px] font-semibold text-slate-500">
                                              ({h.actorRole} • {h.action})
                                            </span>
                                          </span>
                                          <span className="text-[10px] text-slate-400">
                                            {formatDateTimeDisplay(h.timestamp)}
                                          </span>
                                        </div>
                                        <p className="text-slate-700">{h.message}</p>
                                        {h.links && h.links.length > 0 && (
                                          <div className="flex flex-wrap gap-1.5">
                                            {h.links.map((lk) => (
                                              <a
                                                key={lk}
                                                href={lk}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="text-[#0F4C81] hover:underline font-mono text-[10px]"
                                              >
                                                {lk}
                                              </a>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* TAB 6: ATTENDANCE & WORK SESSIONS */}
              {activeTab === "ATTENDANCE" && (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200">
                      <span className="text-[10px] font-bold uppercase text-blue-800">
                        Total Days Logged
                      </span>
                      <p className="text-xl font-black text-blue-950 mt-0.5">
                        {data?.attendance.totalDaysLogged ?? 0} Day(s)
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200">
                      <span className="text-[10px] font-bold uppercase text-emerald-800">
                        Total Worked Duration
                      </span>
                      <p className="text-xl font-black text-emerald-950 mt-0.5">
                        {formatDurationMinutes(data?.attendance.totalWorkedMinutes)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-xl bg-slate-100 border border-slate-200">
                      <span className="text-[10px] font-bold uppercase text-slate-600">
                        Total Break Time
                      </span>
                      <p className="text-xl font-black text-slate-900 mt-0.5">
                        {formatDurationMinutes(data?.attendance.totalBreakMinutes)}
                      </p>
                    </div>
                  </div>

                  {!data?.attendance.sessions || data.attendance.sessions.length === 0 ? (
                    <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No attendance sessions recorded for this student yet.
                    </div>
                  ) : (
                    <div className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                          <tr>
                            <th className="p-2.5">Date</th>
                            <th className="p-2.5">Status</th>
                            <th className="p-2.5">Clock In</th>
                            <th className="p-2.5">Clock Out</th>
                            <th className="p-2.5">Break</th>
                            <th className="p-2.5">Worked</th>
                            <th className="p-2.5">Location / Focus</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {data.attendance.sessions.map((sess) => (
                            <tr key={sess.id}>
                              <td className="p-2.5 font-semibold text-slate-900">
                                {formatDate(sess.workDate)}
                              </td>
                              <td className="p-2.5">
                                <StatusBadge status={sess.status} />
                              </td>
                              <td className="p-2.5 font-mono">
                                {formatTimeDisplay(sess.clockInTime)}
                              </td>
                              <td className="p-2.5 font-mono">
                                {formatTimeDisplay(sess.clockOutTime)}
                              </td>
                              <td className="p-2.5 text-slate-600">
                                {sess.breakDurationMinutes}m
                              </td>
                              <td className="p-2.5 font-bold text-emerald-700">
                                {formatDurationMinutes(sess.workedMinutes)}
                              </td>
                              <td className="p-2.5 text-[11px] text-slate-600">
                                {sess.location || sess.currentTask || "—"}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 7: EXAMS & ACTIVITIES */}
              {activeTab === "EXAMS" && (
                <div className="space-y-4">
                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-[#0F4C81]" />
                      MCQ &amp; Practical Assessment Attempts ({data?.assessments.length || 0})
                    </h4>
                    {!data?.assessments || data.assessments.length === 0 ? (
                      <div className="p-5 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                        No assessment exam attempts recorded for this student yet.
                      </div>
                    ) : (
                      data.assessments.map((att) => (
                        <div
                          key={att.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2"
                        >
                          <div className="space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900">{att.assessment_title}</span>
                              <span
                                className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                                  att.passed
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-red-100 text-red-800"
                                }`}
                              >
                                {att.passed ? `PASSED (${att.percentage}%)` : `NOT PASSED (${att.percentage}%)`}
                              </span>
                              <span className="text-[10px] font-semibold bg-slate-100 text-slate-600 px-2 py-0.5 rounded-full">
                                Proctoring: {att.proctoring_flag}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500">
                              Score: {att.score}/{att.total_marks} • Correct: {att.correct_count} • Wrong: {att.wrong_count} • Time: {Math.round((att.time_spent_seconds || 0) / 60)}m • Submitted {formatDateTimeDisplay(att.submitted_at)}
                            </p>
                          </div>

                          {att.passed && (
                            <Button
                              type="button"
                              size="sm"
                              disabled={downloadingDocId === att.id}
                              onClick={() => handleDownloadExamCertPdf(att)}
                              className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-7 px-3 rounded-lg cursor-pointer"
                            >
                              <Download className="w-3 h-3 mr-1" />
                              Certificate PDF
                            </Button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#0F4C81]" />
                      Activity Submissions &amp; Reviews ({data?.activitySubmissions.length || 0})
                    </h4>
                    {!data?.activitySubmissions || data.activitySubmissions.length === 0 ? (
                      <div className="p-5 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                        No academic activity submissions recorded for this student yet.
                      </div>
                    ) : (
                      data.activitySubmissions.map((sub) => (
                        <div
                          key={sub.id}
                          className="p-3.5 rounded-xl border border-slate-200 bg-white space-y-1.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-bold text-slate-900">{sub.activityTitle}</span>
                            <div className="flex items-center gap-2">
                              {sub.score !== undefined && (
                                <span className="text-[11px] font-bold text-[#0F4C81]">
                                  Score: {sub.score} pts
                                </span>
                              )}
                              <StatusBadge status={sub.status} />
                            </div>
                          </div>
                          <p className="text-slate-700">{sub.reportContent}</p>
                          <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                            <span>Submitted: {formatDateTimeDisplay(sub.submittedAt)}</span>
                            {sub.attachmentUrl && (
                              <a
                                href={sub.attachmentUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[#0F4C81] hover:underline font-medium"
                              >
                                <span>Attachment Link</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            )}
                          </div>
                          {sub.feedback && (
                            <p className="text-[11px] text-blue-900 bg-blue-50 border border-blue-200 rounded-lg px-2.5 py-1.5">
                              <strong>Reviewer Feedback:</strong> {sub.feedback}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50 border-t border-slate-200 px-5 py-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
          {onRequestDelete ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onRequestDelete(student)}
              className="text-xs text-red-600 hover:text-white hover:bg-red-600 border-red-200 hover:border-red-600 gap-1.5 cursor-pointer font-bold"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete Student Record
            </Button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            {data && (
              <span className="text-[11px] text-slate-500 hidden sm:inline">
                <CheckCircle2 className="w-3.5 h-3.5 inline text-emerald-600 mr-1" />
                Live data synced
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={onClose}
              className="text-xs font-bold cursor-pointer rounded-xl"
            >
              Close Profile
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
