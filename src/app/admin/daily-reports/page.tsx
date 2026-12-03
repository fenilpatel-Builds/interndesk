"use client";

import React, { useState, useEffect, useMemo } from "react";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Eye,
  CheckCircle2,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Search,
  RefreshCw,
  Clock,
  FileText,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { PaginationBar } from "@/components/ui/pagination-bar";
import type { DailyWorkReport } from "@/lib/reports/daily-report-store";

type PeriodMode = "ALL" | "TODAY" | "YESTERDAY" | "DATE" | "WEEK";
type WeekdayFilter = "ALL" | "1" | "2" | "3" | "4" | "5" | "6" | "0";

const WEEKDAY_LABELS: Array<{ key: WeekdayFilter; short: string }> = [
  { key: "ALL", short: "All Days" },
  { key: "1", short: "Mon" },
  { key: "2", short: "Tue" },
  { key: "3", short: "Wed" },
  { key: "4", short: "Thu" },
  { key: "5", short: "Fri" },
  { key: "6", short: "Sat" },
  { key: "0", short: "Sun" },
];

function toIsoDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getMondayOfWeek(isoDateStr: string): Date {
  const d = new Date(`${isoDateStr}T00:00:00`);
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function getWeekBounds(anchorIso: string): { startIso: string; endIso: string; label: string } {
  const monday = getMondayOfWeek(anchorIso);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  const fmt = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  return {
    startIso: toIsoDate(monday),
    endIso: toIsoDate(sunday),
    label: `${monday.toLocaleDateString("en-US", { month: "short", day: "numeric" })} – ${fmt(sunday)}`,
  };
}

function shiftIsoDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00`);
  d.setDate(d.getDate() + days);
  return toIsoDate(d);
}

function getWeekdayName(isoDate: string): string {
  const d = new Date(`${isoDate}T00:00:00`);
  if (isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-US", { weekday: "short" });
}

export default function AdminDailyReportsPage() {
  const [reports, setReports] = useState<DailyWorkReport[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  // Day / Date / Week Filter State
  const todayIso = useMemo(() => toIsoDate(new Date()), []);
  const yesterdayIso = useMemo(() => shiftIsoDays(todayIso, -1), [todayIso]);

  const [periodMode, setPeriodMode] = useState<PeriodMode>("ALL");
  const [selectedDate, setSelectedDate] = useState<string>(todayIso);
  const [weekAnchorDate, setWeekAnchorDate] = useState<string>(todayIso);
  const [weekdayFilter, setWeekdayFilter] = useState<WeekdayFilter>("ALL");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Review Modal State
  const [selectedReport, setSelectedReport] = useState<DailyWorkReport | null>(null);
  const [mentorComment, setMentorComment] = useState("");

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  const fetchReports = async () => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/daily-reports");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.reports)) {
          setReports(data.reports);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchReports();
  }, []);

  const weekBounds = useMemo(() => getWeekBounds(weekAnchorDate), [weekAnchorDate]);

  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      // 1. Period Filter (All / Today / Yesterday / Specific Date / Week)
      if (periodMode === "TODAY" && rep.date !== todayIso) return false;
      if (periodMode === "YESTERDAY" && rep.date !== yesterdayIso) return false;
      if (periodMode === "DATE" && rep.date !== selectedDate) return false;
      if (
        periodMode === "WEEK" &&
        (rep.date < weekBounds.startIso || rep.date > weekBounds.endIso)
      ) {
        return false;
      }

      // 2. Day-of-week filter (Mon, Tue, Wed...)
      if (weekdayFilter !== "ALL") {
        const d = new Date(`${rep.date}T00:00:00`);
        if (!isNaN(d.getTime()) && String(d.getDay()) !== weekdayFilter) {
          return false;
        }
      }

      // 3. Status Filter
      if (statusFilter !== "ALL" && rep.status !== statusFilter) return false;

      // 4. Text Search across student name, email, and work descriptions
      const q = searchQuery.trim().toLowerCase();
      if (q) {
        const inMeta =
          rep.studentName.toLowerCase().includes(q) ||
          rep.studentEmail.toLowerCase().includes(q);
        const inEntries = rep.entries.some(
          (e) =>
            e.desc.toLowerCase().includes(q) || e.time.toLowerCase().includes(q)
        );
        if (!inMeta && !inEntries) return false;
      }

      return true;
    });
  }, [
    reports,
    periodMode,
    todayIso,
    yesterdayIso,
    selectedDate,
    weekBounds,
    weekdayFilter,
    statusFilter,
    searchQuery,
  ]);

  useEffect(() => {
    setCurrentPage(1);
  }, [periodMode, selectedDate, weekAnchorDate, weekdayFilter, statusFilter, searchQuery]);

  const totalPages = Math.ceil(filteredReports.length / pageSize) || 1;
  const paginatedReports = filteredReports.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const submittedCount = filteredReports.filter((r) => r.status === "SUBMITTED").length;
  const reviewedCount = filteredReports.filter((r) => r.status === "REVIEWED").length;
  const revisionCount = filteredReports.filter((r) => r.status === "NEEDS_REVISION").length;

  const handleReview = async (status: "REVIEWED" | "NEEDS_REVISION") => {
    if (!selectedReport) return;
    setIsSubmittingReview(true);
    try {
      const res = await fetch("/api/daily-reports", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: selectedReport.id,
          status,
          comment: mentorComment,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.report) {
        setReports((prev) =>
          prev.map((r) => (r.id === data.report.id ? data.report : r))
        );
        setToastMsg(
          `${selectedReport.studentName}'s report marked as ${status === "REVIEWED" ? "Reviewed ✓" : "Needs Revision"}.`
        );
        setTimeout(() => setToastMsg(null), 4000);
        setSelectedReport(null);
        setMentorComment("");
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <AdminTopbar title="Daily Work Reports" />

      <main className="flex-1 overflow-y-auto p-6 space-y-5">
        {selectedReport ? (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setSelectedReport(null)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#0F4C81]" />
                <span>Back to Daily Work Reports</span>
              </button>
            </div>

            <Card className="p-6 border-slate-200 bg-white rounded-2xl shadow-xs space-y-5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-black text-slate-900">
                    Daily Report: {selectedReport.studentName} ({getWeekdayName(selectedReport.date)}, {formatDate(selectedReport.date)})
                  </h2>
                  <p className="text-xs font-mono text-slate-500 mt-0.5">
                    {selectedReport.studentEmail} • {selectedReport.entries.length} Activity Slots
                  </p>
                </div>
                <StatusBadge status={selectedReport.status} />
              </div>

              <div className="space-y-2.5">
                <h4 className="font-bold text-slate-900 uppercase tracking-wider text-[11px]">
                  Work Breakdown ({selectedReport.entries.length} Slots)
                </h4>
                {selectedReport.entries.length === 0 ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>No itemized work entries recorded.</span>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {selectedReport.entries.map((ent, i) => (
                      <div
                        key={ent.id || i}
                        className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-4"
                      >
                        <span className="font-mono font-bold text-blue-700 w-36 shrink-0">
                          {ent.time}
                        </span>
                        <span className="text-slate-800 font-medium leading-relaxed">{ent.desc}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-1.5 pt-2">
                <label className="block font-bold text-slate-700">
                  Mentor Comment / Feedback
                </label>
                <textarea
                  rows={3}
                  placeholder="Add mentor feedback or guidance..."
                  value={mentorComment}
                  onChange={(e) => setMentorComment(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-3 text-xs focus:outline-none focus:border-blue-600 bg-white"
                />
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSelectedReport(null)}
                  className="cursor-pointer rounded-xl"
                >
                  Back to Reports
                </Button>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={isSubmittingReview}
                    onClick={() => handleReview("NEEDS_REVISION")}
                    className="cursor-pointer rounded-xl"
                  >
                    Request Revision
                  </Button>
                  <Button
                    variant="success"
                    size="sm"
                    disabled={isSubmittingReview}
                    onClick={() => handleReview("REVIEWED")}
                    className="cursor-pointer rounded-xl"
                  >
                    {isSubmittingReview ? (
                      <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4 mr-1.5" />
                    )}
                    Approve &amp; Mark Reviewed
                  </Button>
                </div>
              </div>
            </Card>
          </div>
        ) : (
          <>
        {/* Top Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Daily Work Log Submissions
            </h2>
            <p className="text-xs text-slate-500">
              Live intern daily work reports synced across accounts — filter by day, date, or week.
            </p>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={fetchReports}
            disabled={isLoading}
            className="text-xs font-bold rounded-xl bg-white cursor-pointer self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${isLoading ? "animate-spin" : ""}`} />
            Refresh Live Logs
          </Button>
        </div>

        {toastMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMsg}</span>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200/90 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Matching Reports</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{filteredReports.length}</p>
          </div>
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold text-amber-700 uppercase">Awaiting Review</p>
            <p className="text-2xl font-black text-amber-800 mt-1">{submittedCount}</p>
          </div>
          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold text-emerald-700 uppercase">Reviewed</p>
            <p className="text-2xl font-black text-emerald-800 mt-1">{reviewedCount}</p>
          </div>
          <div className="bg-red-50/70 rounded-2xl border border-red-200 p-3.5 shadow-2xs">
            <p className="text-[11px] font-bold text-red-700 uppercase">Needs Revision</p>
            <p className="text-2xl font-black text-red-800 mt-1">{revisionCount}</p>
          </div>
        </div>

        {/* Day / Date / Week Filter Bar */}
        <div className="bg-white rounded-2xl border border-slate-200/90 p-4 space-y-3 shadow-2xs">
          {/* Row 1: Period Mode + Specific Date / Week Navigator + Search */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "All Dates" },
                  { id: "TODAY", label: "Today" },
                  { id: "YESTERDAY", label: "Yesterday" },
                  { id: "DATE", label: "Pick Date" },
                  { id: "WEEK", label: "Week View" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setPeriodMode(mode.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    periodMode === mode.id
                      ? "bg-[#0F4C81] text-white shadow-xs"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {mode.id === "DATE" && <Calendar className="w-3.5 h-3.5" />}
                  {mode.id === "WEEK" && <CalendarDays className="w-3.5 h-3.5" />}
                  <span>{mode.label}</span>
                </button>
              ))}

              {/* Specific Date Navigator */}
              {periodMode === "DATE" && (
                <div className="inline-flex items-center gap-1 bg-blue-50/80 border border-blue-200 rounded-xl px-2 py-1 ml-1">
                  <button
                    type="button"
                    onClick={() => setSelectedDate((prev) => shiftIsoDays(prev, -1))}
                    className="p-1 hover:bg-blue-100 rounded-lg text-blue-700 cursor-pointer"
                    title="Previous day"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                    className="text-xs font-bold text-slate-900 bg-transparent focus:outline-hidden cursor-pointer"
                  />
                  <button
                    type="button"
                    onClick={() => setSelectedDate((prev) => shiftIsoDays(prev, 1))}
                    className="p-1 hover:bg-blue-100 rounded-lg text-blue-700 cursor-pointer"
                    title="Next day"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Week Navigator */}
              {periodMode === "WEEK" && (
                <div className="inline-flex items-center gap-1.5 bg-indigo-50/80 border border-indigo-200 rounded-xl px-2.5 py-1 ml-1">
                  <button
                    type="button"
                    onClick={() => setWeekAnchorDate((prev) => shiftIsoDays(prev, -7))}
                    className="p-1 hover:bg-indigo-100 rounded-lg text-indigo-700 cursor-pointer"
                    title="Previous week"
                  >
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-xs font-bold text-indigo-950 px-1 whitespace-nowrap">
                    {weekBounds.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => setWeekAnchorDate((prev) => shiftIsoDays(prev, 7))}
                    className="p-1 hover:bg-indigo-100 rounded-lg text-indigo-700 cursor-pointer"
                    title="Next week"
                  >
                    <ChevronRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Search + Status */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search intern, email, or task..."
                  className="w-full pl-9 pr-3 py-1.5 text-xs font-semibold rounded-xl border border-slate-200 bg-slate-50 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="text-xs font-bold text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer"
              >
                <option value="ALL">All Statuses</option>
                <option value="SUBMITTED">Submitted (Pending)</option>
                <option value="REVIEWED">Reviewed</option>
                <option value="NEEDS_REVISION">Needs Revision</option>
              </select>
            </div>
          </div>

          {/* Row 2: Quick Day-of-Week Filter Pills (Mon - Sun) */}
          <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100">
            <span className="text-[11px] font-bold text-slate-500 mr-1">Filter by Day:</span>
            {WEEKDAY_LABELS.map((day) => (
              <button
                key={day.key}
                type="button"
                onClick={() => setWeekdayFilter(day.key)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer ${
                  weekdayFilter === day.key
                    ? "bg-blue-600 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {day.short}
              </button>
            ))}

            {(periodMode !== "ALL" ||
              weekdayFilter !== "ALL" ||
              statusFilter !== "ALL" ||
              searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setPeriodMode("ALL");
                  setWeekdayFilter("ALL");
                  setStatusFilter("ALL");
                  setSearchQuery("");
                }}
                className="ml-auto text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
              >
                Reset Filters
              </button>
            )}
          </div>
        </div>

        {/* Reports Table */}
        <Card className="border-slate-200/90 shadow-xs rounded-2xl overflow-hidden bg-white">
          <CardContent className="p-0 overflow-x-auto">
            {isLoading ? (
              <div className="py-12 flex items-center justify-center gap-2 text-xs text-slate-500 font-semibold">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading submitted daily work reports...</span>
              </div>
            ) : filteredReports.length === 0 ? (
              <div className="py-12 px-6 text-center space-y-2">
                <div className="w-11 h-11 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                  <FileText className="w-5 h-5" />
                </div>
                <p className="text-sm font-bold text-slate-800">
                  No Daily Work Reports Found
                </p>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  {reports.length === 0
                    ? "No interns have submitted daily work reports yet. Once a student submits a report from their Daily Work Reports page, it will appear here immediately."
                    : "No reports match your selected day, date, week, or status filter."}
                </p>
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3.5">Student / Intern</th>
                    <th className="px-4 py-3.5">Day &amp; Date</th>
                    <th className="px-4 py-3.5">Work Breakdown</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedReports.map((rep) => {
                    const dayName = getWeekdayName(rep.date);
                    const previewSummary = rep.entries
                      .map((e) => e.desc)
                      .filter(Boolean)
                      .slice(0, 2)
                      .join(" • ");
                    return (
                      <tr key={rep.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-bold text-slate-900">{rep.studentName}</p>
                          <p className="text-[11px] font-mono text-slate-500">{rep.studentEmail}</p>
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap">
                          <div className="flex items-center gap-1.5">
                            {dayName && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 font-bold text-[10px] border border-blue-100">
                                {dayName}
                              </span>
                            )}
                            <span className="font-semibold text-slate-700">
                              {formatDate(rep.date)}
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-4 max-w-[300px]">
                          <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                            <Clock className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                            <span>{rep.entries.length} time slot{rep.entries.length === 1 ? "" : "s"}</span>
                          </div>
                          {previewSummary && (
                            <p className="text-[11px] text-slate-500 line-clamp-1 mt-0.5">
                              {previewSummary}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge status={rep.status} />
                          {rep.comment && (
                            <p className="text-[10px] text-slate-500 mt-1 line-clamp-1 max-w-[180px]">
                              Note: {rep.comment}
                            </p>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-xs h-8 cursor-pointer font-semibold rounded-xl"
                            onClick={() => {
                              setSelectedReport(rep);
                              setMentorComment(rep.comment || "");
                            }}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1 text-blue-600" />
                            Review
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </CardContent>
          <PaginationBar
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredReports.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 25, 50]}
            itemLabel="reports"
          />
        </Card>
          </>
        )}
      </main>
    </div>
  );
}
