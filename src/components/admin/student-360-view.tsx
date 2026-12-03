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
  Eye,
  ChevronDown,
  ChevronUp,
  Search,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Modal } from "@/components/ui/modal";
import { StatusBadge } from "@/components/ui/status-badge";
import { formatDate } from "@/lib/utils";
import {
  downloadAkashOfferLetterPdf,
  generateAkashOfferLetterPdf,
  type OfferLetterData,
} from "@/lib/documents/akash-pdf-generator";
import { generateExamCertificatePdf } from "@/lib/assessments/certificate-pdf-generator";
import type { StudentProfile360Data } from "@/lib/students/student-profile-360";
import type { OfficialOfferLetter } from "@/lib/documents/document-store";
import type { EmailDeliveryRecord } from "@/lib/documents/email-delivery-store";
import type { AssessmentAttempt } from "@/lib/assessments/assessment-store";

function formatMinimalDocumentSubject(mail: EmailDeliveryRecord): string {
  if (mail.documentTitle && mail.documentTitle.trim()) {
    return mail.documentTitle.trim();
  }
  return String(mail.emailSubject || "Official Letter")
    .replace(/^Official\s+/i, "")
    .replace(/\s*[–—-]\s*Akash Technolabs.*$/i, "")
    .trim();
}

function cleanPersonDisplay(rawName?: string | null, fallbackName?: string): string {
  const v = String(rawName || fallbackName || "Student")
    .replace(/^(Mr\.|Ms\.|Mrs\.|Dr\.)\s*/i, "")
    .trim();
  return v || fallbackName || "Student";
}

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
  const [previewLoadingId, setPreviewLoadingId] = useState<string | null>(null);
  const [previewState, setPreviewState] = useState<{
    id: string;
    title: string;
    subtitle: string;
    pdfUrl: string;
    filename: string;
    status?: string;
    verificationCode?: string;
    letterText?: string;
  } | null>(null);
  const [showRawLetterText, setShowRawLetterText] = useState(false);

  const [docSearch, setDocSearch] = useState("");
  const [docFilter, setDocFilter] = useState<"ALL" | "APPROVED" | "PENDING">("ALL");
  const [emailFilter, setEmailFilter] = useState<"ALL" | "DELIVERED" | "ISSUES">("ALL");
  const [taskFilter, setTaskFilter] = useState<"ALL" | "COMPLETED" | "ACTIVE" | "GROUP">("ALL");

  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const [expandedEmailId, setExpandedEmailId] = useState<string | null>(null);
  const [expandedReportId, setExpandedReportId] = useState<string | null>(null);
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(null);

  const [showAllDocs, setShowAllDocs] = useState(false);
  const [showAllEmails, setShowAllEmails] = useState(false);
  const [showAllReports, setShowAllReports] = useState(false);
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [showAllAttendance, setShowAllAttendance] = useState(false);
  const [showAllExams, setShowAllExams] = useState(false);

  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const closePreview = () => {
    setPreviewState((prev) => {
      if (prev?.pdfUrl) {
        URL.revokeObjectURL(prev.pdfUrl);
      }
      return null;
    });
    setShowRawLetterText(false);
  };

  useEffect(() => {
    return () => {
      if (previewState?.pdfUrl) {
        URL.revokeObjectURL(previewState.pdfUrl);
      }
    };
  }, [previewState?.pdfUrl]);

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

  const buildOfferLetterData = (doc: OfficialOfferLetter): { payload: OfferLetterData; filename: string } => {
    const cleanName = (
      doc.template_data?.student_name ||
      doc.recipient_name ||
      data?.profile.name ||
      name
    )
      .replace(/^(Mr\.|Ms\.)\s*/i, "")
      .trim();

    const payload: OfferLetterData = {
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
    };

    const filename = `${doc.document_number || cleanName}_${doc.title.replace(/[^a-zA-Z0-9_-]/g, "_")}.pdf`;
    return { payload, filename };
  };

  const handleDownloadLetterPdf = async (doc: OfficialOfferLetter) => {
    setDownloadingDocId(doc.id);
    try {
      const { payload, filename } = buildOfferLetterData(doc);
      await downloadAkashOfferLetterPdf(payload, filename);
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handlePreviewLetterPdf = async (doc: OfficialOfferLetter) => {
    setPreviewLoadingId(doc.id);
    try {
      const { payload, filename } = buildOfferLetterData(doc);
      const bytes = await generateAkashOfferLetterPdf(payload);
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const pdfUrl = URL.createObjectURL(blob);
      setPreviewState((prev) => {
        if (prev?.pdfUrl) URL.revokeObjectURL(prev.pdfUrl);
        return {
          id: doc.id,
          title: doc.title,
          subtitle: `Issued: ${doc.issued_date} • Role: ${doc.recipient_role}`,
          pdfUrl,
          filename,
          status: doc.status,
          letterText: doc.description_content || undefined,
        };
      });
      setShowRawLetterText(false);
    } finally {
      setPreviewLoadingId(null);
    }
  };

  const triggerBlobDownload = (url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadExamCertPdf = async (attempt: AssessmentAttempt) => {
    setDownloadingDocId(attempt.id);
    try {
      const bytes = await generateExamCertificatePdf(attempt);
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      triggerBlobDownload(
        url,
        `${(data?.profile.name || "Student").replace(/\s+/g, "_")}_${attempt.assessment_title.replace(/[^a-zA-Z0-9_-]/g, "_")}_Certificate.pdf`
      );
      setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setDownloadingDocId(null);
    }
  };

  const handlePreviewExamCertPdf = async (attempt: AssessmentAttempt) => {
    setPreviewLoadingId(attempt.id);
    try {
      const bytes = await generateExamCertificatePdf(attempt);
      const blob = new Blob([bytes as unknown as BlobPart], { type: "application/pdf" });
      const pdfUrl = URL.createObjectURL(blob);
      const filename = `${(data?.profile.name || "Student").replace(/\s+/g, "_")}_${attempt.assessment_title.replace(/[^a-zA-Z0-9_-]/g, "_")}_Certificate.pdf`;
      setPreviewState((prev) => {
        if (prev?.pdfUrl) URL.revokeObjectURL(prev.pdfUrl);
        return {
          id: attempt.id,
          title: `${attempt.assessment_title} — Merit Certificate`,
          subtitle: `Score: ${attempt.percentage}% (${attempt.score}/${attempt.total_marks}) • Submitted ${formatDateTimeDisplay(attempt.submitted_at)}`,
          pdfUrl,
          filename,
          status: "PASSED",
        };
      });
      setShowRawLetterText(false);
    } finally {
      setPreviewLoadingId(null);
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

  const [expandedTimeline, setExpandedTimeline] = useState(false);

  const tabs: Array<{ key: TabKey; label: string; count?: number; icon: React.ReactNode }> = [
    { key: "ALL", label: "Full Overview", icon: <Sparkles className="w-3.5 h-3.5" /> },
    {
      key: "LETTERS",
      label: "Letters & Certs",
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
      label: "Tasks",
      count: stats?.totalTasks,
      icon: <CheckSquare className="w-3.5 h-3.5" />,
    },
    {
      key: "ATTENDANCE",
      label: "Attendance",
      count: stats?.totalAttendanceDays,
      icon: <Clock className="w-3.5 h-3.5" />,
    },
    {
      key: "EXAMS",
      label: "Exams",
      count: (stats?.totalAssessments ?? 0) + (stats?.totalActivitySubmissions ?? 0),
      icon: <Award className="w-3.5 h-3.5" />,
    },
  ];

  const selectTab = (tab: TabKey) => {
    closePreview();
    setActiveTab(tab);
  };

  const filteredDocs = (data?.documents || []).filter((d) => {
    const q = docSearch.trim().toLowerCase();
    const matchesQ =
      !q ||
      d.title.toLowerCase().includes(q) ||
      d.document_number.toLowerCase().includes(q) ||
      (d.recipient_role || "").toLowerCase().includes(q);
    if (!matchesQ) return false;
    if (docFilter === "APPROVED") {
      return d.approval_status === "APPROVED" || d.status === "ISSUED" || d.status === "ACCEPTED";
    }
    if (docFilter === "PENDING") {
      return d.status === "PENDING_APPROVAL" || d.approval_status === "PENDING";
    }
    return true;
  });

  const filteredEmails = (data?.emails || []).filter((mail) => {
    const delivered = mail.status === "DELIVERED" || mail.status === "SENT";
    if (emailFilter === "DELIVERED") return delivered;
    if (emailFilter === "ISSUES") return !delivered;
    return true;
  });

  const filteredTasks = (data?.tasks || []).filter((t) => {
    if (taskFilter === "COMPLETED") return t.status === "COMPLETED";
    if (taskFilter === "ACTIVE") return t.status !== "COMPLETED";
    if (taskFilter === "GROUP") return t.isGroupTask;
    return true;
  });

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
        <div className="space-y-4 animate-pulse">
          <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 p-5 flex items-center justify-between gap-4">
              <div className="flex items-center gap-4 flex-1">
                <div className="w-14 h-14 rounded-2xl bg-white/20 shrink-0" />
                <div className="space-y-2 flex-1">
                  <div className="h-5 w-48 bg-white/25 rounded-lg" />
                  <div className="h-3.5 w-72 max-w-full bg-white/15 rounded-md" />
                </div>
              </div>
              <div className="hidden lg:block space-y-2 w-56">
                <div className="h-3.5 bg-white/20 rounded" />
                <div className="h-3.5 bg-white/15 rounded" />
              </div>
            </div>
            <div className="p-3.5 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="h-18 rounded-xl bg-white border border-slate-200" />
              ))}
            </div>
          </Card>
          <div className="h-11 rounded-2xl bg-white border border-slate-200" />
          <div className="h-40 rounded-2xl bg-white border border-slate-200" />
        </div>
      ) : profile && stats ? (
        <>
          {/* Hero Profile Card */}
          <Card className="border-slate-200 rounded-2xl overflow-hidden shadow-xs bg-white">
            <div className="bg-gradient-to-r from-[#0F4C81] via-[#123d66] to-slate-900 text-white px-5 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="flex items-start sm:items-center gap-4 min-w-0">
                <div className="w-14 h-14 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center font-black text-lg tracking-tight shrink-0">
                  {profile.name
                    .split(" ")
                    .map((n) => n[0])
                    .join("")
                    .slice(0, 2)
                    .toUpperCase()}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-black tracking-tight truncate">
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

              <div className="lg:text-right text-xs text-blue-100 space-y-1 shrink-0 border-t border-white/15 pt-2.5 lg:border-t-0 lg:pt-0">
                <div className="flex items-center lg:justify-end gap-1.5">
                  <Building2 className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                  <span className="text-blue-200">College:</span>
                  <span className="font-bold text-white">{profile.college}</span>
                </div>
                <div className="flex items-center lg:justify-end gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-blue-200 shrink-0" />
                  <span className="text-blue-200">University:</span>
                  <span className="font-bold text-white">{profile.university}</span>
                </div>
                <div className="flex items-center lg:justify-end gap-2 pt-0.5">
                  <span className="text-[11px] text-blue-200">Today&apos;s Shift:</span>
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-white">
                    <span
                      className={`w-1.5 h-1.5 rounded-full ${
                        stats.todayAttendanceStatus === "WORKING"
                          ? "bg-emerald-400"
                          : stats.todayAttendanceStatus === "ON_BREAK"
                          ? "bg-amber-400"
                          : "bg-slate-300"
                      }`}
                    />
                    <span>{stats.todayAttendanceStatus.replace(/_/g, " ")}</span>
                    <span>• {formatDurationMinutes(data.attendance.today?.workedMinutes || 0)}</span>
                  </span>
                </div>
              </div>
            </div>

            {/* 6 Live KPI Strip Cards */}
            <div className="p-3.5 bg-slate-50/70 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
              <button
                type="button"
                onClick={() => selectTab("LETTERS")}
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
                onClick={() => selectTab("EMAILS")}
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
                onClick={() => selectTab("TASKS")}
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
                onClick={() => selectTab("REPORTS")}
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
                onClick={() => selectTab("ATTENDANCE")}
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
                onClick={() => selectTab("EXAMS")}
                className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-blue-400 transition-colors cursor-pointer"
              >
                <span className="text-[10px] font-bold text-slate-400 uppercase block">
                  Exams &amp; Assessments
                </span>
                <p className="text-base font-black text-slate-900 mt-0.5">
                  {stats.avgAssessmentPct !== null
                    ? `${stats.avgAssessmentPct}% Avg`
                    : `${stats.totalAssessments} Exams`}
                </p>
                <span className="text-[11px] text-emerald-700 font-semibold">
                  {stats.passedAssessments} passed certificate(s)
                </span>
              </button>
            </div>
          </Card>

          {/* FULL-PAGE DOCUMENT / CERTIFICATE PDF PREVIEW */}
          {previewState ? (
            <Card className="p-5 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-4 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={closePreview}
                    className="rounded-xl text-xs font-bold cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
                    Back to List
                  </Button>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900 truncate">
                        {previewState.title}
                      </h3>
                      {previewState.status && <StatusBadge status={previewState.status} />}
                      {previewState.verificationCode && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Verify: {previewState.verificationCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5 truncate">
                      {previewState.subtitle}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {previewState.letterText && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setShowRawLetterText((v) => !v)}
                      className="rounded-xl text-xs font-semibold cursor-pointer bg-white"
                    >
                      {showRawLetterText ? "Hide Letter Text" : "View Letter Text"}
                    </Button>
                  )}
                  <a
                    href={previewState.pdfUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 h-8 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-[#0F4C81]" />
                    <span>Open in New Tab</span>
                  </a>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => triggerBlobDownload(previewState.pdfUrl, previewState.filename)}
                    className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold h-8 px-3.5 rounded-xl cursor-pointer flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF</span>
                  </Button>
                </div>
              </div>

              {showRawLetterText && previewState.letterText && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-line leading-relaxed text-xs">
                  {previewState.letterText}
                </div>
              )}

              <div className="rounded-xl border border-slate-200 overflow-hidden bg-slate-100">
                <iframe
                  src={`${previewState.pdfUrl}#view=FitH`}
                  title={previewState.title}
                  className="w-full h-[78vh] min-h-[640px] bg-white"
                />
              </div>
            </Card>
          ) : (
            <>
              {/* Section Filter Tabs */}
              <div className="bg-white rounded-2xl border border-slate-200 px-2.5 py-1.5 flex items-center justify-between gap-1 flex-wrap lg:flex-nowrap shadow-2xs">
                {tabs.map((tab) => (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => selectTab(tab.key)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors cursor-pointer ${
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

              {/* ROW 1: LETTERS & CERTIFICATES (LEFT) + EMAILS SENT (RIGHT) */}
              {(showSection("LETTERS") || showSection("EMAILS")) && (
                <div
                  className={
                    activeTab === "ALL"
                      ? "grid grid-cols-1 xl:grid-cols-2 gap-4 items-start"
                      : "space-y-4"
                  }
                >
                  {/* SECTION: LETTERS & CERTIFICATES */}
                  {showSection("LETTERS") && (
                    <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <FileText className="w-4 h-4 text-[#0F4C81] shrink-0" />
                          <h3 className="text-sm font-extrabold text-slate-900 truncate">
                            Generated &amp; Issued Letters / Certificates ({data.documents.length})
                          </h3>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          {activeTab === "LETTERS" && data.documents.length > 0 && (
                            <div className="relative">
                              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
                              <input
                                type="text"
                                value={docSearch}
                                onChange={(e) => setDocSearch(e.target.value)}
                                placeholder="Search title or role..."
                                className="pl-8 pr-3 py-1 text-[11px] rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:border-blue-500 w-40"
                              />
                            </div>
                          )}
                          {data.documents.length > 0 && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                              {(["ALL", "APPROVED", "PENDING"] as const).map((f) => (
                                <button
                                  key={f}
                                  type="button"
                                  onClick={() => setDocFilter(f)}
                                  className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                                    docFilter === f
                                      ? "bg-[#0F4C81] text-white"
                                      : "text-slate-600 hover:text-slate-900"
                                  }`}
                                >
                                  {f === "ALL" ? "All" : f === "APPROVED" ? "Approved" : "Pending"}
                                </button>
                              ))}
                            </div>
                          )}
                          {activeTab === "ALL" && filteredDocs.length > 3 && (
                            <button
                              type="button"
                              onClick={() => selectTab("LETTERS")}
                              className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer whitespace-nowrap ml-1"
                            >
                              Full tab →
                            </button>
                          )}
                        </div>
                      </div>

                      {data.documents.length === 0 ? (
                        <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                          No official letters or internship certificates have been generated for this student yet.
                        </div>
                      ) : filteredDocs.length === 0 ? (
                        <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                          No documents match the current filter.
                        </div>
                      ) : (
                        <>
                          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                            {(activeTab === "ALL" && !showAllDocs ? filteredDocs.slice(0, 3) : filteredDocs).map((doc) => (
                              <div
                                key={doc.id}
                                className="px-3 py-2.5 hover:bg-slate-50/70 transition-colors space-y-2"
                              >
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                  <div className="min-w-0 flex-1 flex items-center gap-2">
                                    <span className="font-bold text-slate-900 text-xs truncate">
                                      {doc.title}
                                    </span>
                                    <StatusBadge status={doc.status} />
                                    <span className="hidden md:inline text-[11px] text-slate-500 truncate">
                                      • {doc.issued_date} • {doc.recipient_role}
                                    </span>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={previewLoadingId === doc.id}
                                      onClick={() => handlePreviewLetterPdf(doc)}
                                      className="text-[11px] font-bold h-7 px-2 rounded-lg cursor-pointer bg-white border-blue-200 text-[#0F4C81] hover:bg-blue-50 flex items-center gap-1"
                                    >
                                      {previewLoadingId === doc.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                      <span>Preview</span>
                                    </Button>

                                    {doc.description_content && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() =>
                                          setExpandedDocId(expandedDocId === doc.id ? null : doc.id)
                                        }
                                        className="text-[11px] h-7 px-2 rounded-lg cursor-pointer bg-white"
                                      >
                                        {expandedDocId === doc.id ? "Hide" : "Text"}
                                      </Button>
                                    )}

                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={downloadingDocId === doc.id}
                                      onClick={() => handleDownloadLetterPdf(doc)}
                                      className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-[11px] font-bold h-7 px-2.5 rounded-lg cursor-pointer flex items-center gap-1"
                                    >
                                      {downloadingDocId === doc.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>{activeTab === "ALL" ? "PDF" : "Download PDF"}</span>
                                    </Button>
                                  </div>
                                </div>

                                {expandedDocId === doc.id && doc.description_content && (
                                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 whitespace-pre-line leading-relaxed text-xs">
                                    {doc.description_content}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>

                          {activeTab === "ALL" && filteredDocs.length > 3 && (
                            <div className="flex items-center justify-between pt-0.5">
                              <button
                                type="button"
                                onClick={() => setShowAllDocs((v) => !v)}
                                className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                              >
                                {showAllDocs ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Show less</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>+ Show {filteredDocs.length - 3} more letters</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[11px] text-slate-400">
                                Showing {showAllDocs ? filteredDocs.length : 3} of {filteredDocs.length}
                              </span>
                            </div>
                          )}
                        </>
                      )}

                      {data.assessments.some((a) => a.passed) && (
                        <div className="space-y-2 pt-1">
                          <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                            Earned Assessment Certificates
                          </h4>
                          <div className="divide-y divide-emerald-200 rounded-xl border border-emerald-200 bg-emerald-50/30 overflow-hidden">
                            {data.assessments
                              .filter((a) => a.passed)
                              .slice(0, activeTab === "ALL" && !showAllDocs ? 3 : data.assessments.length)
                              .map((attempt) => (
                                <div
                                  key={`cert_${attempt.id}`}
                                  className="px-3 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                >
                                  <div className="min-w-0 flex-1">
                                    <p className="font-bold text-slate-900 truncate">
                                      {attempt.assessment_title} — Merit Certificate
                                    </p>
                                    <p className="text-[11px] text-slate-600 truncate">
                                      Score: <strong>{attempt.percentage}%</strong> ({attempt.score}/{attempt.total_marks}) • {formatDateTimeDisplay(attempt.submitted_at)}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                                    <Button
                                      type="button"
                                      size="sm"
                                      variant="outline"
                                      disabled={previewLoadingId === attempt.id}
                                      onClick={() => handlePreviewExamCertPdf(attempt)}
                                      className="text-[11px] font-bold h-7 px-2 rounded-lg cursor-pointer bg-white border-emerald-300 text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
                                    >
                                      {previewLoadingId === attempt.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Eye className="w-3 h-3" />
                                      )}
                                      <span>Preview</span>
                                    </Button>
                                    <Button
                                      type="button"
                                      size="sm"
                                      disabled={downloadingDocId === attempt.id}
                                      onClick={() => handleDownloadExamCertPdf(attempt)}
                                      className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold h-7 px-2.5 rounded-lg cursor-pointer flex items-center gap-1"
                                    >
                                      {downloadingDocId === attempt.id ? (
                                        <Loader2 className="w-3 h-3 animate-spin" />
                                      ) : (
                                        <Download className="w-3 h-3" />
                                      )}
                                      <span>{activeTab === "ALL" ? "PDF" : "Download"}</span>
                                    </Button>
                                  </div>
                                </div>
                              ))}
                          </div>
                        </div>
                      )}
                      {activeTab === "ALL" && data.dailyReports.length > 3 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowAllReports((v) => !v)}
                            className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            {showAllReports ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show less</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>+ Show {data.dailyReports.length - 3} more reports</span>
                              </>
                            )}
                          </button>
                          <span className="text-[11px] text-slate-400">
                            Showing {showAllReports ? data.dailyReports.length : 3} of {data.dailyReports.length}
                          </span>
                        </div>
                      )}
                    </Card>
                  )}

                  {/* SECTION: EMAILS SENT & HISTORY */}
                  {showSection("EMAILS") && (
                    <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <Mail className="w-4 h-4 text-[#0F4C81] shrink-0" />
                          <h3 className="text-sm font-extrabold text-slate-900 truncate">
                            Emails Sent &amp; Delivery History ({data.emails.length})
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          {data.emails.length > 0 && (
                            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                              {(["ALL", "DELIVERED", "ISSUES"] as const).map((f) => (
                                <button
                                  key={f}
                                  type="button"
                                  onClick={() => setEmailFilter(f)}
                                  className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                                    emailFilter === f
                                      ? "bg-[#0F4C81] text-white"
                                      : "text-slate-600 hover:text-slate-900"
                                  }`}
                                >
                                  {f === "ALL" ? "All" : f === "DELIVERED" ? "Delivered" : "Issues"}
                                </button>
                              ))}
                            </div>
                          )}
                          {activeTab === "ALL" && filteredEmails.length > 3 && (
                            <button
                              type="button"
                              onClick={() => selectTab("EMAILS")}
                              className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer whitespace-nowrap ml-1"
                            >
                              Full tab →
                            </button>
                          )}
                        </div>
                      </div>

                      {data.emails.length === 0 ? (
                        <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                          No official letter emails have been sent to this student yet.
                        </div>
                      ) : filteredEmails.length === 0 ? (
                        <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                          No email records match this filter.
                        </div>
                      ) : (
                        <>
                          <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                            {(activeTab === "ALL" && !showAllEmails ? filteredEmails.slice(0, 3) : filteredEmails).map((mail) => {
                              const delivered = mail.status === "DELIVERED" || mail.status === "SENT";
                              const isExpanded = expandedEmailId === mail.id;
                              const minimalTitle = formatMinimalDocumentSubject(mail);
                              const studentDisplay = cleanPersonDisplay(mail.candidateName, profile.name);
                              return (
                                <div
                                  key={mail.id}
                                  className="px-3 py-2.5 hover:bg-slate-50/70 transition-colors space-y-2"
                                >
                                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                    <div className="space-y-0.5 min-w-0 flex-1">
                                      <div className="flex items-center gap-2 min-w-0">
                                        <Send className="w-3.5 h-3.5 text-[#0F4C81] shrink-0" />
                                        <span className="font-bold text-slate-900 text-xs truncate">
                                          {minimalTitle}
                                        </span>
                                        <span
                                          className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                            delivered
                                              ? "bg-emerald-100 text-emerald-800"
                                              : mail.status === "MISSING_EMAIL" || mail.status === "INVALID_EMAIL"
                                              ? "bg-amber-100 text-amber-800"
                                              : "bg-red-100 text-red-800"
                                          }`}
                                        >
                                          {delivered ? "✓ DELIVERED" : mail.status}
                                        </span>
                                      </div>
                                      <div className="text-[11px] text-slate-500 truncate">
                                        <strong className="text-slate-700 font-semibold">{studentDisplay}</strong>{" "}
                                        • <span className="font-mono">{mail.recipientEmail || "No Email"}</span> • {formatDateTimeDisplay(mail.sentAt)}
                                      </div>
                                    </div>

                                    {mail.emailMessage && (
                                      <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={() => setExpandedEmailId(isExpanded ? null : mail.id)}
                                        className="text-[11px] h-7 px-2.5 rounded-lg cursor-pointer bg-white shrink-0 inline-flex items-center gap-1 whitespace-nowrap"
                                      >
                                        {isExpanded ? (
                                          <>
                                            <ChevronUp className="w-3 h-3" />
                                            <span>Hide</span>
                                          </>
                                        ) : (
                                          <>
                                            <ChevronDown className="w-3 h-3" />
                                            <span>View</span>
                                          </>
                                        )}
                                      </Button>
                                    )}
                                  </div>

                                  {isExpanded && mail.emailMessage && (
                                    <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-700 whitespace-pre-line">
                                      {mail.emailMessage}
                                    </div>
                                  )}

                                  {!delivered && mail.errorMessage && (
                                    <p className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1 font-medium">
                                      Issue: {mail.errorMessage}
                                    </p>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {activeTab === "ALL" && filteredEmails.length > 3 && (
                            <div className="flex items-center justify-between pt-0.5">
                              <button
                                type="button"
                                onClick={() => setShowAllEmails((v) => !v)}
                                className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                              >
                                {showAllEmails ? (
                                  <>
                                    <ChevronUp className="w-3.5 h-3.5" />
                                    <span>Show less</span>
                                  </>
                                ) : (
                                  <>
                                    <ChevronDown className="w-3.5 h-3.5" />
                                    <span>+ Show {filteredEmails.length - 3} more emails</span>
                                  </>
                                )}
                              </button>
                              <span className="text-[11px] text-slate-400">
                                Showing {showAllEmails ? filteredEmails.length : 3} of {filteredEmails.length}
                              </span>
                            </div>
                          )}
                        </>
                      )}
                    </Card>
                  )}
                </div>
              )}

              {/* ROW 2: DAILY WORK REPORTS (LEFT) + ASSIGNED TASKS & HISTORY (RIGHT) */}
              {(showSection("REPORTS") || showSection("TASKS")) && (
                <div
                  className={
                    activeTab === "ALL"
                      ? "grid grid-cols-1 xl:grid-cols-2 gap-4 items-start"
                      : "space-y-4"
                  }
                >

              {/* SECTION: DAILY WORK REPORTS */}
              {showSection("REPORTS") && (
                <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="w-4 h-4 text-[#0F4C81]" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Daily Work Reports ({data.dailyReports.length})
                      </h3>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] font-semibold text-slate-500">
                        {stats.submittedReports} submitted • {stats.reviewedReports} reviewed
                      </span>
                      {activeTab === "ALL" && data.dailyReports.length > 3 && (
                        <button
                          type="button"
                          onClick={() => selectTab("REPORTS")}
                          className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                        >
                          Full tab →
                        </button>
                      )}
                    </div>
                  </div>

                  {data.dailyReports.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No daily work reports submitted by this student yet.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                        {(activeTab === "ALL" && !showAllReports ? data.dailyReports.slice(0, 3) : data.dailyReports).map((rep, idx) => {
                          const isOpen = expandedReportId ? expandedReportId === rep.id : idx === 0;
                          return (
                            <div
                              key={rep.id}
                              className="px-3 py-2.5 hover:bg-slate-50/70 transition-colors space-y-2"
                            >
                              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 flex-1">
                                  <span className="font-bold text-slate-900 text-xs whitespace-nowrap">
                                    {formatDate(rep.date)}
                                  </span>
                                  <span className="text-[11px] text-slate-500 truncate">
                                    ({rep.entries.length} slot{rep.entries.length === 1 ? "" : "s"}) • {formatDateTimeDisplay(rep.updatedAt)}
                                  </span>
                                  <StatusBadge status={rep.status} />
                                </div>
                                {rep.entries.length > 0 && (
                                  <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => setExpandedReportId(isOpen ? "__none__" : rep.id)}
                                    className="text-[11px] h-7 px-2.5 rounded-lg cursor-pointer bg-white inline-flex items-center gap-1 shrink-0 whitespace-nowrap"
                                  >
                                    {isOpen ? (
                                      <>
                                        <ChevronUp className="w-3 h-3" />
                                        <span>Hide Slots</span>
                                      </>
                                    ) : (
                                      <>
                                        <ChevronDown className="w-3 h-3" />
                                        <span>View Slots</span>
                                      </>
                                    )}
                                  </Button>
                                )}
                              </div>

                              {isOpen && rep.entries.length > 0 && (
                                <div className="rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/50">
                                  {rep.entries.map((slot) => (
                                    <div key={slot.id} className="px-3.5 py-2 flex items-start gap-4">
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
                          );
                        })}
                      </div>

                      {activeTab === "ALL" && data.dailyReports.length > 3 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowAllReports((v) => !v)}
                            className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            {showAllReports ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show less</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>+ Show {data.dailyReports.length - 3} more reports</span>
                              </>
                            )}
                          </button>
                          <span className="text-[11px] text-slate-400">
                            Showing {showAllReports ? data.dailyReports.length : 3} of {data.dailyReports.length}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </Card>
              )}

              {/* SECTION: ASSIGNED TASKS & HISTORY */}
              {showSection("TASKS") && (
                <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                    <div className="flex items-center gap-2">
                      <CheckSquare className="w-4 h-4 text-[#0F4C81]" />
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Assigned Tasks &amp; History ({data.tasks.length})
                      </h3>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {data.tasks.length > 0 && (
                        <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-[10px] font-bold">
                          {(["ALL", "COMPLETED", "ACTIVE", "GROUP"] as const).map((f) => (
                            <button
                              key={f}
                              type="button"
                              onClick={() => setTaskFilter(f)}
                              className={`px-2 py-0.5 rounded-md cursor-pointer transition-colors ${
                                taskFilter === f
                                  ? "bg-[#0F4C81] text-white"
                                  : "text-slate-600 hover:text-slate-900"
                              }`}
                            >
                              {f === "ALL"
                                ? "All"
                                : f === "COMPLETED"
                                ? "Completed"
                                : f === "ACTIVE"
                                ? "Active"
                                : "Group"}
                            </button>
                          ))}
                        </div>
                      )}
                      {activeTab === "ALL" && filteredTasks.length > 3 && (
                        <button
                          type="button"
                          onClick={() => selectTab("TASKS")}
                          className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer whitespace-nowrap ml-1"
                        >
                          Full tab →
                        </button>
                      )}
                    </div>
                  </div>

                  {data.tasks.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No tasks have been assigned individually or via group projects to this student yet.
                    </div>
                  ) : filteredTasks.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No tasks match this filter.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                        {(activeTab === "ALL" && !showAllTasks ? filteredTasks.slice(0, 3) : filteredTasks).map((task) => {
                      const isExpanded = expandedTaskId === task.id;
                      return (
                        <div
                          key={task.id}
                          className="px-3 py-2.5 hover:bg-slate-50/70 transition-colors space-y-2"
                        >
                          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-bold text-slate-900 text-xs truncate">{task.title}</span>
                                <StatusBadge status={task.status} />
                                {task.isGroupTask && (
                                  <span className="inline-flex items-center gap-1 text-[10px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 px-1.5 py-0.5 rounded-full shrink-0">
                                    <Users className="w-2.5 h-2.5" />
                                    Group
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 truncate">
                                Due: {task.dueAt} • {task.technology} • Progress: <strong className="text-slate-900">{task.progress}%</strong>
                              </div>
                            </div>

                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => setExpandedTaskId(isExpanded ? null : task.id)}
                              className="text-[11px] h-7 px-2.5 rounded-lg cursor-pointer bg-white shrink-0 whitespace-nowrap"
                            >
                              <History className="w-3 h-3 mr-1" />
                              {isExpanded
                                ? "Hide"
                                : `History (${task.history?.length || 0})`}
                            </Button>
                          </div>

                          <div className="w-full bg-slate-200 rounded-full h-1 overflow-hidden">
                            <div
                              className="bg-[#0F4C81] h-1 rounded-full"
                              style={{ width: `${Math.min(100, Math.max(0, task.progress))}%` }}
                            />
                          </div>

                          {isExpanded && (
                            <div className="space-y-2 pt-1">
                              {task.description && (
                                <p className="text-[11px] text-slate-600">{task.description}</p>
                              )}
                              {task.isGroupTask && task.groupMembers && task.groupMembers.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                                  <span className="font-bold text-slate-500">Group ({task.groupName || "Team"}):</span>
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
                                <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-200 text-xs text-emerald-950 space-y-1">
                                  {task.submissionDetails && (
                                    <div>
                                      <strong>Submission / Update:</strong> {task.submissionDetails}
                                    </div>
                                  )}
                                  {task.completionNotes && (
                                    <div>
                                      <strong>Notes:</strong> {task.completionNotes}
                                    </div>
                                  )}
                                </div>
                              )}
                              {task.deliverableLinks && task.deliverableLinks.length > 0 && (
                                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                                  <span className="font-bold text-slate-600">Links:</span>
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
                              <div className="pt-1 border-t border-slate-200 space-y-1.5">
                                <span className="text-[10px] font-bold uppercase text-slate-400 block">
                                  Chronological History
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
                                        className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1 text-xs"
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
                            </div>
                          )}
                        </div>
                      );
                    })}
                      </div>

                      {activeTab === "ALL" && filteredTasks.length > 3 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowAllTasks((v) => !v)}
                            className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            {showAllTasks ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show less</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>+ Show {filteredTasks.length - 3} more tasks</span>
                              </>
                            )}
                          </button>
                          <span className="text-[11px] text-slate-400">
                            Showing {showAllTasks ? filteredTasks.length : 3} of {filteredTasks.length}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </Card>
              )}
                </div>
              )}

              {/* ROW 3: ATTENDANCE (LEFT) + EXAMS & ASSESSMENTS (RIGHT) */}
              {(showSection("ATTENDANCE") || showSection("EXAMS")) && (
                <div
                  className={
                    activeTab === "ALL"
                      ? "grid grid-cols-1 xl:grid-cols-2 gap-4 items-start"
                      : "space-y-4"
                  }
                >

          {/* SECTION: ATTENDANCE & WORK SESSIONS */}
          {showSection("ATTENDANCE") && (
            <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Attendance &amp; Work Sessions
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2.5 text-[11px] font-bold">
                  <span className="text-blue-700">
                    {data.attendance.totalDaysLogged} Days
                  </span>
                  <span className="text-emerald-700">
                    {formatDurationMinutes(data.attendance.totalWorkedMinutes)} Worked
                  </span>
                  <span className="text-slate-500">
                    {formatDurationMinutes(data.attendance.totalBreakMinutes)} Breaks
                  </span>
                </div>
              </div>

              {data.attendance.sessions.length === 0 ? (
                <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                  No attendance sessions recorded for this student yet.
                </div>
              ) : (
                <>
                  <div className="rounded-xl border border-slate-200 overflow-x-auto bg-white">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase text-[10px]">
                        <tr>
                          <th className="py-2 px-2.5">Date</th>
                          <th className="py-2 px-2.5">Status</th>
                          <th className="py-2 px-2.5">In</th>
                          <th className="py-2 px-2.5">Out</th>
                          <th className="py-2 px-2.5">Worked</th>
                          <th className="py-2 px-2.5">Location</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {(activeTab === "ALL" && !showAllAttendance
                          ? data.attendance.sessions.slice(0, 3)
                          : data.attendance.sessions
                        ).map((sess) => (
                          <tr key={sess.id}>
                            <td className="py-2 px-2.5 font-semibold text-slate-900 whitespace-nowrap">
                              {formatDate(sess.workDate)}
                            </td>
                            <td className="py-2 px-2.5">
                              <StatusBadge status={sess.status} />
                            </td>
                            <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                              {formatTimeDisplay(sess.clockInTime)}
                            </td>
                            <td className="py-2 px-2.5 font-mono whitespace-nowrap">
                              {formatTimeDisplay(sess.clockOutTime)}
                            </td>
                            <td className="py-2 px-2.5 font-bold text-emerald-700 whitespace-nowrap">
                              {formatDurationMinutes(sess.workedMinutes)}
                            </td>
                            <td className="py-2 px-2.5 text-[11px] text-slate-600 truncate max-w-36">
                              {sess.location || sess.currentTask || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {activeTab === "ALL" && data.attendance.sessions.length > 3 && (
                    <div className="flex items-center justify-between pt-0.5">
                      <button
                        type="button"
                        onClick={() => setShowAllAttendance((v) => !v)}
                        className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                      >
                        {showAllAttendance ? (
                          <>
                            <ChevronUp className="w-3.5 h-3.5" />
                            <span>Show less</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="w-3.5 h-3.5" />
                            <span>+ Show {data.attendance.sessions.length - 3} more sessions</span>
                          </>
                        )}
                      </button>
                      <span className="text-[11px] text-slate-400">
                        Showing {showAllAttendance ? data.attendance.sessions.length : 3} of {data.attendance.sessions.length}
                      </span>
                    </div>
                  )}
                </>
              )}
            </Card>
          )}

          {/* SECTION: EXAMS & ASSESSMENTS */}
          {showSection("EXAMS") && (
            <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#0F4C81]" />
                  <h3 className="text-sm font-extrabold text-slate-900">
                    Assessments &amp; Exam Certificates ({data.assessments.length})
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-slate-500">
                    {data.assessments.length} assessment(s) • {stats.passedAssessments} passed
                  </span>
                  {activeTab === "ALL" && data.assessments.length > 3 && (
                    <button
                      type="button"
                      onClick={() => selectTab("EXAMS")}
                      className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                    >
                      Full tab →
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="space-y-2">
                  {data.assessments.length === 0 ? (
                    <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-slate-500">
                      No exam attempts recorded yet.
                    </div>
                  ) : (
                    <>
                      <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                        {(activeTab === "ALL" && !showAllExams ? data.assessments.slice(0, 3) : data.assessments).map((att) => (
                          <div
                            key={att.id}
                            className="px-3 py-2.5 hover:bg-slate-50/70 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                          >
                            <div className="space-y-0.5 min-w-0 flex-1">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-bold text-slate-900 truncate">{att.assessment_title}</span>
                                <span
                                  className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${
                                    att.passed
                                      ? "bg-emerald-100 text-emerald-800"
                                      : "bg-red-100 text-red-800"
                                  }`}
                                >
                                  {att.passed ? `PASSED (${att.percentage}%)` : `NOT PASSED (${att.percentage}%)`}
                                </span>
                              </div>
                              <p className="text-[11px] text-slate-500 truncate">
                                Score: {att.score}/{att.total_marks} • Proctoring: {att.proctoring_flag} • {formatDateTimeDisplay(att.submitted_at)}
                              </p>
                            </div>
                            {att.passed && (
                              <div className="flex items-center gap-1 shrink-0 whitespace-nowrap">
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  disabled={previewLoadingId === att.id}
                                  onClick={() => handlePreviewExamCertPdf(att)}
                                  className="text-[11px] font-bold h-7 px-2 rounded-lg cursor-pointer bg-white border-emerald-200 text-emerald-700 hover:bg-emerald-50 flex items-center gap-1"
                                >
                                  {previewLoadingId === att.id ? (
                                    <Loader2 className="w-3 h-3 animate-spin" />
                                  ) : (
                                    <Eye className="w-3 h-3" />
                                  )}
                                  <span>Preview</span>
                                </Button>
                                <Button
                                  type="button"
                                  size="sm"
                                  disabled={downloadingDocId === att.id}
                                  onClick={() => handleDownloadExamCertPdf(att)}
                                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold h-7 px-2.5 rounded-lg cursor-pointer flex items-center gap-1"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>Cert PDF</span>
                                </Button>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>

                      {activeTab === "ALL" && data.assessments.length > 3 && (
                        <div className="flex items-center justify-between pt-0.5">
                          <button
                            type="button"
                            onClick={() => setShowAllExams((v) => !v)}
                            className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer inline-flex items-center gap-1"
                          >
                            {showAllExams ? (
                              <>
                                <ChevronUp className="w-3.5 h-3.5" />
                                <span>Show less</span>
                              </>
                            ) : (
                              <>
                                <ChevronDown className="w-3.5 h-3.5" />
                                <span>+ Show {data.assessments.length - 3} more exams</span>
                              </>
                            )}
                          </button>
                          <span className="text-[11px] text-slate-400">
                            Showing {showAllExams ? data.assessments.length : 3} of {data.assessments.length}
                          </span>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {data.activitySubmissions.length > 0 && (
                  <div className="space-y-2.5">
                    <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                      <BookOpen className="w-3.5 h-3.5 text-[#0F4C81]" />
                      Recorded Submissions ({data.activitySubmissions.length})
                    </h4>
                    <div className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white overflow-hidden">
                      {data.activitySubmissions.map((sub) => (
                        <div key={sub.id} className="p-3.5 space-y-1.5">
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
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </Card>
          )}
                </div>
              )}

              {/* UNIFIED ACTIVITY TIMELINE ON FULL OVERVIEW */}
              {activeTab === "ALL" && (
                <Card className="p-4 border-slate-200 bg-white rounded-2xl shadow-2xs space-y-2.5 text-xs">
                  <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                    <h3 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                      <History className="w-4 h-4 text-[#0F4C81]" />
                      Combined Student Timeline ({data.timeline.length})
                    </h3>
                    <div className="flex items-center gap-3">
                      {data.timeline.length > 6 && (
                        <button
                          type="button"
                          onClick={() => setExpandedTimeline((v) => !v)}
                          className="text-[11px] font-bold text-[#0F4C81] hover:underline cursor-pointer"
                        >
                          {expandedTimeline ? "Show less" : `Show all ${data.timeline.length}`}
                        </button>
                      )}
                      <span className="text-[11px] text-emerald-700 font-semibold flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Live synced
                      </span>
                    </div>
                  </div>

                  {data.timeline.length === 0 ? (
                    <p className="text-slate-500 text-center py-4">
                      No timeline events recorded for this student yet.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {(expandedTimeline ? data.timeline : data.timeline.slice(0, 6)).map((item) => {
                        const targetTab: TabKey =
                          item.category === "DOCUMENT"
                            ? "LETTERS"
                            : item.category === "EMAIL"
                            ? "EMAILS"
                            : item.category === "DAILY_REPORT"
                            ? "REPORTS"
                            : item.category === "TASK"
                            ? "TASKS"
                            : item.category === "ATTENDANCE"
                            ? "ATTENDANCE"
                            : "EXAMS";
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => selectTab(targetTab)}
                            className="w-full text-left py-2 px-2 rounded-lg hover:bg-slate-50 transition-colors flex items-center justify-between gap-3 cursor-pointer"
                          >
                            <div className="min-w-0 flex-1 flex items-center gap-2">
                              <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-slate-100 text-slate-700 shrink-0">
                                {item.category.replace("_", " ")}
                              </span>
                              <span className="font-bold text-slate-900 truncate">
                                {item.title}
                              </span>
                              <span className="hidden sm:inline text-[11px] text-slate-400 truncate">
                                — {item.subtitle}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5 shrink-0">
                              <StatusBadge status={item.status} />
                              <span className="text-[10px] text-slate-400 whitespace-nowrap">
                                {formatDateTimeDisplay(item.timestamp)}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </Card>
              )}
            </>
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
