"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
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
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/utils";
import { downloadAkashOfferLetterPdf } from "@/lib/documents/akash-pdf-generator";
import { generateExamCertificatePdf } from "@/lib/assessments/certificate-pdf-generator";
import type { StudentProfile360Data } from "@/lib/students/student-profile-360";
import type { OfficialOfferLetter } from "@/lib/documents/document-store";
import type { AssessmentAttempt } from "@/lib/assessments/assessment-store";

export interface Student360ViewProps {
  email?: string;
  id?: string;
  name?: string;
}

type TabKey =
  | "ALL"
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

export function Student360View({ email = "", id = "", name = "" }: Student360ViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<TabKey>("ALL");
  const [data, setData] = useState<StudentProfile360Data | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [downloadingDocId, setDownloadingDocId] = useState<string | null>(null);
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const cacheKey = `interndesk_student_360_${(email || id || "unknown").toLowerCase().trim()}`;

  const loadFullProfile = async (forceRefresh = false, hasCachedData = false) => {
    if (!email && !id) {
      setErrorMsg("No student selected. Go back to All Students and pick a student.");
      setLoading(false);
      return;
    }

    if (forceRefresh || hasCachedData) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setErrorMsg(null);
    try {
      const qs = new URLSearchParams({
        email: email || "",
        id: id || "",
        name: name || "",
      });
      if (forceRefresh) qs.set("refresh", "1");
      const res = await fetch(`/api/admin/students/profile?${qs.toString()}`, {
        cache: "no-store",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.profile) {
        throw new Error(json.error || "Failed to load complete student history.");
      }
      const parsed = json as StudentProfile360Data;
      setData(parsed);
      try {
        sessionStorage.setItem(cacheKey, JSON.stringify(parsed));
      } catch {
        // Ignore quota errors
      }
    } catch (err: unknown) {
      if (!hasCachedData) {
        setErrorMsg(
          err instanceof Error ? err.message : "Unable to load student profile."
        );
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    let hydrated = false;
    try {
      const cached = sessionStorage.getItem(cacheKey);
      if (cached) {
        const parsed = JSON.parse(cached) as StudentProfile360Data;
        if (parsed && parsed.profile) {
          setData(parsed);
          setLoading(false);
          hydrated = true;
        }
      }
    } catch {
      // Ignore cache read error
    }
    loadFullProfile(false, hydrated);
  }, [email, id]);

  const handleDownloadLetterPdf = async (doc: OfficialOfferLetter) => {
    setDownloadingDocId(doc.id);
    try {
      const cleanName = (
        doc.template_data?.student_name ||
        doc.recipient_name ||
        data?.profile.name ||
        name
      )
        .replace(/^(Mr\.|Ms\.)\s*/i, "")
        .trim();

      await downloadAkashOfferLetterPdf(
        {
          salutation: doc.template_data?.salutation || "Mr.",
          studentName: cleanName,
          internshipPosition:
            doc.recipient_role ||
            `${doc.template_data?.technology || data?.profile.technology || "Software"} Intern`,
          technology: doc.template_data?.technology || data?.profile.technology || "Engineering",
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
      a.download = `${(data?.profile.name || "Student").replace(/\s+/g, "_")}_${attempt.assessment_title.replace(/[^a-zA-Z0-9_-]/g, "_")}_Certificate.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handleExportStudentJson = () => {
    if (!data) return;
    const content =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(data, null, 2));
    const a = document.createElement("a");
    a.href = content;
    a.download = `${data.profile.name.replace(/\s+/g, "_")}_full_profile_${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDeleteStudent = async () => {
    if (!data?.profile) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: data.profile.id, email: data.profile.email }),
      });
      const resData = await res.json().catch(() => ({}));
      if (!res.ok || !resData.success) {
        throw new Error(resData.error || "Failed to delete student record.");
      }
      try {
        sessionStorage.removeItem(cacheKey);
        sessionStorage.removeItem("interndesk_students_directory_v1");
      } catch {
        // Ignore storage errors
      }
      router.push("/admin/students");
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : "Failed to delete student record."
      );
      setDeleteConfirmOpen(false);
    } finally {
      setDeleting(false);
    }
  };

  const profile = data?.profile;
  const stats = data?.summaryStats;

  const tabs: Array<{ key: TabKey; label: string; count?: number; icon: React.ReactNode }> = [
    { key: "ALL", label: "Full Overview", icon: <Sparkles className="w-3.5 h-3.5" /> },
    {
      key: "LETTERS",
      label: "Letters & Certificates",
      count: (stats?.totalDocuments ?? 0) + (stats?.passedAssessments ?? 0),
      icon: <FileText className="w-3.5 h-3.5" />,
    },
    {
      key: "EMAILS",
      label: "Emails Sent",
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

  const showSection = (section: Exclude<TabKey, "ALL">) =>
    activeTab === "ALL" || activeTab === section;

  return (
    <div className="space-y-6">
      {/* Top Action Breadcrumb Row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/admin/students"
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs transition-colors"
        >
          <ArrowLeft className="w-4 h-4 text-[#0F4C81]" />
          <span>Back to All Students</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={loading || refreshing}
            onClick={() => loadFullProfile(true, Boolean(data))}
            className="text-xs font-bold rounded-xl cursor-pointer bg-white"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading || refreshing ? "animate-spin" : ""}`} />
            Refresh Data
          </Button>
          {data && (
            <>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleExportStudentJson}
                className="text-xs font-bold rounded-xl cursor-pointer bg-white"
              >
                <Download className="w-3.5 h-3.5 mr-1.5 text-blue-600" />
                Export Student JSON
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDeleteConfirmOpen(true)}
                className="text-xs font-bold rounded-xl cursor-pointer text-red-600 hover:text-white hover:bg-red-600 border-red-200 hover:border-red-600 bg-white"
              >
                <Trash2 className="w-3.5 h-3.5 mr-1.5" />
                Delete Student
              </Button>
            </>
          )}
        </div>
      </div>

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-800 font-semibold flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="space-y-6 animate-pulse">
          <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 p-6 flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl bg-white/20 shrink-0" />
              <div className="space-y-2.5 flex-1">
                <div className="h-6 w-52 bg-white/25 rounded-lg" />
                <div className="h-3.5 w-80 max-w-full bg-white/15 rounded-md" />
              </div>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-100">
              <div className="h-16 rounded-xl bg-slate-100" />
              <div className="h-16 rounded-xl bg-slate-100" />
              <div className="h-16 rounded-xl bg-slate-100" />
            </div>
            <div className="p-5 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-20 rounded-xl bg-white border border-slate-200" />
              ))}
            </div>
          </Card>
          <div className="h-12 rounded-2xl bg-white border border-slate-200" />
          <div className="h-44 rounded-2xl bg-white border border-slate-200" />
        </div>
      ) : profile && stats ? (
        <>
          {/* Hero Profile Card */}
          <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 text-white p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div className="w-16 h-16 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-black text-xl tracking-tight shrink-0">
                  {profile.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <h2 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                      {profile.name}
                    </h2>
                    <StatusBadge status={profile.status} />
                    <span className="text-[11px] font-bold bg-white/15 border border-white/20 px-2.5 py-0.5 rounded-full">
                      {profile.technology}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-blue-100">
                    <span className="font-mono">{profile.email}</span>
                    <span className="flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5" />
                      {profile.phone}
                    </span>
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Joined {formatDate(profile.joinedDate)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 border-b border-slate-100 text-xs">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                  <Building2 className="w-3.5 h-3.5 text-[#0F4C81]" />
                  College / Institute
                </span>
                <p className="font-bold text-slate-900">{profile.college}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                  <GraduationCap className="w-3.5 h-3.5 text-[#0F4C81]" />
                  University
                </span>
                <p className="font-bold text-slate-900">{profile.university}</p>
              </div>
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1">
                <span className="text-[10px] font-bold uppercase text-slate-400">
                  Today&apos;s Shift Status
                </span>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <StatusBadge status={stats.todayAttendanceStatus} />
                  {data.attendance.today && (
                    <span className="text-[11px] font-bold text-emerald-700">
                      {formatDurationMinutes(data.attendance.today.workedMinutes)}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* 6 Live KPI Strip Cards */}
            <div className="p-5 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              <button
                type="button"
                onClick={() => setActiveTab("LETTERS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Letters &amp; Certs
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.totalDocuments} Issued
                </p>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {stats.approvedDocuments} approved • {stats.pendingDocuments} pending
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("EMAILS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Emails Sent
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.totalEmails} Total
                </p>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {stats.deliveredEmails} delivered • {stats.failedEmails} issues
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("TASKS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Assigned Tasks
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.completedTasks} / {stats.totalTasks} Done
                </p>
                <span className="text-[11px] text-blue-700 font-semibold">
                  {stats.groupTasksCount} group • {stats.inProgressTasks} active
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("REPORTS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Work Reports
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.totalDailyReports} Reports
                </p>
                <span className="text-[11px] text-indigo-700 font-semibold">
                  {stats.submittedReports} submitted • {stats.reviewedReports} reviewed
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("ATTENDANCE")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Attendance Logs
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.totalAttendanceDays} Days
                </p>
                <span className="text-[11px] text-slate-600 font-semibold">
                  {formatDurationMinutes(stats.totalWorkedMinutes)} worked total
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab("EXAMS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Exams &amp; Activities
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.avgAssessmentPct !== null
                    ? `${stats.avgAssessmentPct}% Avg`
                    : `${stats.totalAssessments} Exams`}
                </p>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {stats.totalActivitySubmissions} activity submission(s)
                </span>
              </button>
            </div>
          </Card>

          {/* Section Filter Tabs */}
          <div className="bg-white rounded-2xl border border-slate-200 px-3 py-2 flex flex-wrap items-center gap-1.5 shadow-2xs">
            {tabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                  activeTab === tab.key
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                {tab.icon}
                <span>{tab.label}</span>
                {typeof tab.count === "number" && (
                  <span
                    className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                      activeTab === tab.key
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* SECTION: LETTERS & CERTIFICATES */}
          {showSection("LETTERS") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Generated &amp; Issued Letters / Certificates
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-slate-500">
                  {data.documents.length} official document(s) • {stats.passedAssessments} exam certificate(s)
                </span>
              </div>

              {data.documents.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                  No official letters or internship certificates have been generated for this student yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.documents.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-slate-900 text-sm">{doc.title}</span>
                            <StatusBadge status={doc.status} />
                            {doc.attached_file?.name && (
                              <span className="text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200 px-2 py-0.5 rounded-full">
                                Attached: {doc.attached_file.name}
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

                        <div className="flex items-center gap-2 shrink-0">
                          {doc.description_content && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setExpandedDocId(expandedDocId === doc.id ? null : doc.id)
                              }
                              className="text-xs h-8 px-3 rounded-xl cursor-pointer bg-white"
                            >
                              {expandedDocId === doc.id ? "Hide Letter Text" : "Read Letter Text"}
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            disabled={downloadingDocId === doc.id}
                            onClick={() => handleDownloadLetterPdf(doc)}
                            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold h-8 px-3.5 rounded-xl cursor-pointer flex items-center gap-1.5"
                          >
                            {downloadingDocId === doc.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>Download PDF</span>
                          </Button>
                        </div>
                      </div>

                      {expandedDocId === doc.id && doc.description_content && (
                        <div className="p-4 rounded-xl bg-white border border-slate-200 text-slate-700 whitespace-pre-line leading-relaxed text-xs">
                          {doc.description_content}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {data.assessments.some((a) => a.passed) && (
                <div className="space-y-2.5 pt-2">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Earned Assessment Certificates
                  </h4>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {data.assessments
                      .filter((a) => a.passed)
                      .map((attempt) => (
                        <div
                          key={`cert_${attempt.id}`}
                          className="p-3.5 rounded-xl border border-emerald-200 bg-emerald-50/50 flex flex-wrap items-center justify-between gap-2"
                        >
                          <div>
                            <p className="font-bold text-slate-900">
                              {attempt.assessment_title} — Merit Certificate
                            </p>
                            <p className="text-[11px] text-slate-600">
                              Score: <strong>{attempt.percentage}%</strong> ({attempt.score}/{attempt.total_marks}) • {formatDateTimeDisplay(attempt.submitted_at)}
                            </p>
                          </div>
                          <Button
                            type="button"
                            size="sm"
                            disabled={downloadingDocId === attempt.id}
                            onClick={() => handleDownloadExamCertPdf(attempt)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-8 px-3 rounded-xl cursor-pointer flex items-center gap-1.5"
                          >
                            {downloadingDocId === attempt.id ? (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            ) : (
                              <Download className="w-3.5 h-3.5" />
                            )}
                            <span>Download Certificate</span>
                          </Button>
                        </div>
                      ))}
                  </div>
                </div>
              )}
            </Card>
          )}

          {/* SECTION: EMAILS SENT & HISTORY */}
          {showSection("EMAILS") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Mail className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Emails Sent &amp; Delivery History ({data.emails.length})
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {stats.deliveredEmails} delivered • {stats.failedEmails} failed / missing email
                </span>
              </div>

              {data.emails.length === 0 ? (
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
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-2">
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <Send className="w-3.5 h-3.5 text-[#0F4C81]" />
                              <span className="font-bold text-slate-900 text-sm">
                                {mail.emailSubject}
                              </span>
                            </div>
                            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                              <span>
                                To:{" "}
                                <strong className="font-mono text-slate-700">
                                  {mail.recipientEmail || "Missing Email"}
                                </strong>
                              </span>
                              <span>•</span>
                              <span>Sent: {formatDateTimeDisplay(mail.sentAt)}</span>
                              <span>•</span>
                              <span>By: {mail.sentBy}</span>
                              {mail.pdfFilename && (
                                <>
                                  <span>•</span>
                                  <span className="font-mono text-blue-700">
                                    📎 {mail.pdfFilename}
                                  </span>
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
                          <div className="p-3 rounded-lg bg-white border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                            {mail.emailMessage}
                          </div>
                        )}

                        {!delivered && mail.errorMessage && (
                          <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-3 py-1.5 font-medium">
                            Delivery Issue: {mail.errorMessage}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* SECTION: DAILY WORK REPORTS */}
          {showSection("REPORTS") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <ClipboardList className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Daily Work Reports ({data.dailyReports.length})
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {stats.submittedReports} submitted • {stats.reviewedReports} reviewed
                </span>
              </div>

              {data.dailyReports.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                  No daily work reports submitted by this student yet.
                </div>
              ) : (
                <div className="space-y-3">
                  {data.dailyReports.map((rep) => (
                    <div
                      key={rep.id}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">
                            {formatDate(rep.date)}
                          </span>
                          <span className="text-[11px] text-slate-500">
                            ({rep.entries.length} activity slot{rep.entries.length === 1 ? "" : "s"})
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
                        <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-white">
                          {rep.entries.map((slot) => (
                            <div key={slot.id} className="px-3.5 py-2.5 flex items-start gap-4">
                              <span className="font-mono font-bold text-[#0F4C81] shrink-0 w-32">
                                {slot.time}
                              </span>
                              <span className="text-slate-700 leading-relaxed">{slot.desc}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      {rep.comment && (
                        <div className="p-2.5 rounded-lg bg-blue-50/80 border border-blue-200 text-[11px] text-blue-900">
                          <strong>Admin Feedback{rep.reviewedBy ? ` (${rep.reviewedBy})` : ""}:</strong>{" "}
                          {rep.comment}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          )}

          {/* SECTION: ASSIGNED TASKS & HISTORY */}
          {showSection("TASKS") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <CheckSquare className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Assigned Tasks (Individual &amp; Group) &amp; Chronological History ({data.tasks.length})
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {stats.completedTasks} completed • {stats.inProgressTasks} in progress
                </span>
              </div>

              {data.tasks.length === 0 ? (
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
                        className="p-4 rounded-xl border border-slate-200 bg-slate-50/40 space-y-2.5"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1 flex-1 min-w-64">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-slate-900 text-sm">{task.title}</span>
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
                              <span>
                                Progress: <strong className="text-slate-900">{task.progress}%</strong>
                              </span>
                            </div>
                          </div>

                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                            className="text-xs h-8 px-3 rounded-xl cursor-pointer bg-white shrink-0"
                          >
                            <History className="w-3.5 h-3.5 mr-1.5" />
                            {isExpanded
                              ? "Hide History"
                              : `Timeline & Notes (${task.history?.length || 0})`}
                          </Button>
                        </div>

                        <div className="w-full bg-slate-200 rounded-full h-1.5 overflow-hidden">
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
                          <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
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
                                className="inline-flex items-center gap-1 text-[#0F4C81] hover:underline bg-blue-50 px-2.5 py-0.5 rounded-md font-medium"
                              >
                                <span>{url}</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            ))}
                          </div>
                        )}

                        {isExpanded && (
                          <div className="pt-2 border-t border-slate-200 space-y-2">
                            <span className="text-[10px] font-bold uppercase text-slate-400 block">
                              Chronological Assignment, Notes &amp; Progress History
                            </span>
                            {!task.history || task.history.length === 0 ? (
                              <p className="text-[11px] text-slate-400">
                                No history entries recorded for this task.
                              </p>
                            ) : (
                              <div className="space-y-1.5">
                                {task.history.map((h) => (
                                  <div
                                    key={h.id}
                                    className="p-3 rounded-lg bg-white border border-slate-200 space-y-1 text-xs"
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
                                      <div className="flex flex-wrap gap-2">
                                        {h.links.map((lk) => (
                                          <a
                                            key={lk}
                                            href={lk}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="text-[#0F4C81] hover:underline font-mono text-[11px]"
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
            </Card>
          )}

          {/* SECTION: ATTENDANCE & WORK SESSIONS */}
          {showSection("ATTENDANCE") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Attendance &amp; Work Session History
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-[11px] font-bold">
                  <span className="text-blue-700">
                    {data.attendance.totalDaysLogged} Days Logged
                  </span>
                  <span className="text-emerald-700">
                    {formatDurationMinutes(data.attendance.totalWorkedMinutes)} Total Worked
                  </span>
                  <span className="text-slate-500">
                    {formatDurationMinutes(data.attendance.totalBreakMinutes)} Breaks
                  </span>
                </div>
              </div>

              {data.attendance.sessions.length === 0 ? (
                <div className="p-6 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                  No attendance sessions recorded for this student yet.
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 overflow-x-auto bg-white">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                      <tr>
                        <th className="p-3">Date</th>
                        <th className="p-3">Status</th>
                        <th className="p-3">Clock In</th>
                        <th className="p-3">Clock Out</th>
                        <th className="p-3">Break</th>
                        <th className="p-3">Worked</th>
                        <th className="p-3">Location / Focus</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.attendance.sessions.map((sess) => (
                        <tr key={sess.id}>
                          <td className="p-3 font-semibold text-slate-900 whitespace-nowrap">
                            {formatDate(sess.workDate)}
                          </td>
                          <td className="p-3">
                            <StatusBadge status={sess.status} />
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            {formatTimeDisplay(sess.clockInTime)}
                          </td>
                          <td className="p-3 font-mono whitespace-nowrap">
                            {formatTimeDisplay(sess.clockOutTime)}
                          </td>
                          <td className="p-3 text-slate-600 whitespace-nowrap">
                            {sess.breakDurationMinutes}m
                          </td>
                          <td className="p-3 font-bold text-emerald-700 whitespace-nowrap">
                            {formatDurationMinutes(sess.workedMinutes)}
                          </td>
                          <td className="p-3 text-[11px] text-slate-600">
                            {sess.location || sess.currentTask || "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          {/* SECTION: EXAMS & ACTIVITIES */}
          {showSection("EXAMS") && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Assessments &amp; Activity Submissions
                  </h3>
                </div>
                <span className="text-[11px] font-semibold text-slate-500">
                  {data.assessments.length} assessment(s) • {data.activitySubmissions.length} activity submission(s)
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                    Exam Attempts ({data.assessments.length})
                  </h4>
                  {data.assessments.length === 0 ? (
                    <div className="p-5 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No exam attempts recorded yet.
                    </div>
                  ) : (
                    data.assessments.map((att) => (
                      <div
                        key={att.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 flex flex-wrap items-center justify-between gap-2"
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
                          </div>
                          <p className="text-[11px] text-slate-500">
                            Score: {att.score}/{att.total_marks} • Proctoring: {att.proctoring_flag} • {formatDateTimeDisplay(att.submitted_at)}
                          </p>
                        </div>
                        {att.passed && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={downloadingDocId === att.id}
                            onClick={() => handleDownloadExamCertPdf(att)}
                            className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold h-7 px-2.5 rounded-lg cursor-pointer"
                          >
                            <Download className="w-3 h-3 mr-1" />
                            Cert PDF
                          </Button>
                        )}
                      </div>
                    ))
                  )}
                </div>

                <div className="space-y-2.5">
                  <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                    <BookOpen className="w-3.5 h-3.5 text-[#0F4C81]" />
                    Activity Submissions ({data.activitySubmissions.length})
                  </h4>
                  {data.activitySubmissions.length === 0 ? (
                    <div className="p-5 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No activity submissions recorded yet.
                    </div>
                  ) : (
                    data.activitySubmissions.map((sub) => (
                      <div
                        key={sub.id}
                        className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 space-y-1.5"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-slate-900">{sub.activityTitle}</span>
                          <div className="flex items-center gap-2">
                            {sub.score !== undefined && (
                              <span className="text-[11px] font-bold text-[#0F4C81]">
                                {sub.score} pts
                              </span>
                            )}
                            <StatusBadge status={sub.status} />
                          </div>
                        </div>
                        <p className="text-slate-700">{sub.reportContent}</p>
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                          <span>Submitted {formatDateTimeDisplay(sub.submittedAt)}</span>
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
            </Card>
          )}

          {/* UNIFIED ACTIVITY TIMELINE ON FULL OVERVIEW */}
          {activeTab === "ALL" && (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-[#0F4C81]" />
                  Combined Student Activity Timeline ({data.timeline.length})
                </h3>
                <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Live synced
                </span>
              </div>

              {data.timeline.length === 0 ? (
                <p className="text-slate-500 text-center py-6">
                  No timeline events recorded for this student yet.
                </p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {data.timeline.slice(0, 30).map((item) => (
                    <div
                      key={item.id}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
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
            </Card>
          )}
        </>
      ) : null}

      {/* Delete Student Confirmation Dialog */}
      {deleteConfirmOpen && profile && (
        <Modal
          isOpen={deleteConfirmOpen}
          onClose={() => !deleting && setDeleteConfirmOpen(false)}
          title="Delete Student Record"
          description="Permanent removal from database"
          maxWidth="md"
        >
          <div className="space-y-4 text-xs">
            <p className="text-slate-700">
              Are you sure you want to permanently delete{" "}
              <strong className="text-slate-900">{profile.name}</strong> (
              <span className="font-mono">{profile.email}</span>) and all associated records?
            </p>
            <div className="flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={deleting}
                onClick={() => setDeleteConfirmOpen(false)}
                className="cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={deleting}
                onClick={handleDeleteStudent}
                className="bg-red-600 hover:bg-red-700 text-white font-bold cursor-pointer"
              >
                {deleting ? "Deleting..." : "Confirm Delete"}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
