"use client";

import React, { useState, useEffect, useCallback } from "react";
import { StudentTopbar } from "@/components/student/topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Calendar,
  CheckCircle2,
  Clock,
  Plus,
  Trash2,
  Save,
  Send,
  AlertCircle,
  Loader2,
  MessageSquare,
} from "lucide-react";

interface ReportSlot {
  id: string;
  timeSlot: string;
  description: string;
}

interface RemoteDailyReport {
  id: string;
  date: string;
  status: "DRAFT" | "SUBMITTED" | "REVIEWED" | "NEEDS_REVISION";
  entries: Array<{ id?: string; time: string; desc: string }>;
  comment?: string;
  reviewedBy?: string;
}

const DEFAULT_SLOTS: ReportSlot[] = [
  { id: "1", timeSlot: "09:00 – 11:00", description: "" },
  { id: "2", timeSlot: "11:15 – 01:00", description: "" },
  { id: "3", timeSlot: "02:00 – 05:00", description: "" },
];

export default function StudentDailyReportsPage() {
  const [selectedIsoDate, setSelectedIsoDate] = useState<string>(
    () => new Date().toISOString().split("T")[0]
  );
  const [reportStatus, setReportStatus] = useState<
    "DRAFT" | "SUBMITTED" | "REVIEWED" | "NEEDS_REVISION"
  >("DRAFT");
  const [mentorFeedback, setMentorFeedback] = useState<{
    comment: string;
    reviewedBy?: string;
  } | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const [slots, setSlots] = useState<ReportSlot[]>(DEFAULT_SLOTS);

  const loadForDate = useCallback(
    async (isoDate: string, emailVal: string) => {
      let hydratedFromRemote = false;

      try {
        const res = await fetch("/api/daily-reports");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data.reports)) {
            const matched = (data.reports as RemoteDailyReport[]).find(
              (r) => r.date === isoDate
            );
            if (matched) {
              hydratedFromRemote = true;
              setReportStatus(matched.status);
              setMentorFeedback(
                matched.comment
                  ? { comment: matched.comment, reviewedBy: matched.reviewedBy }
                  : null
              );
              if (Array.isArray(matched.entries) && matched.entries.length > 0) {
                setSlots(
                  matched.entries.map((ent, idx) => ({
                    id: ent.id || `slot_${idx + 1}`,
                    timeSlot: ent.time,
                    description: ent.desc,
                  }))
                );
              }
            }
          }
        }
      } catch {
        // Fall back to localStorage cache
      }

      if (!hydratedFromRemote && typeof window !== "undefined" && emailVal) {
        try {
          const emailKey = emailVal.toLowerCase().replace(/[^a-z0-9]/g, "_");
          const reportKey = `interndesk_daily_report_${emailKey}_${isoDate}`;
          const stored = localStorage.getItem(reportKey);
          if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed?.slots) && parsed.slots.length > 0) {
              setSlots(parsed.slots);
              setReportStatus(parsed.status || "DRAFT");
              setMentorFeedback(null);
              return;
            }
          }
        } catch {
          // Ignored
        }
        setSlots(DEFAULT_SLOTS.map((s) => ({ ...s })));
        setReportStatus("DRAFT");
        setMentorFeedback(null);
      } else if (!hydratedFromRemote) {
        setSlots(DEFAULT_SLOTS.map((s) => ({ ...s })));
        setReportStatus("DRAFT");
        setMentorFeedback(null);
      }
    },
    []
  );

  useEffect(() => {
    let resolvedEmail = "";
    let resolvedName = "";
    try {
      const match = document.cookie.match(
        /(?:^|;\s*)(?:interndesk_user|akash_user)=([^;]+)/
      );
      if (match) {
        const raw = decodeURIComponent(match[1]).trim();
        let payload: { email?: string; name?: string } | null = null;
        if (raw.includes(".")) {
          const parts = raw.split(".");
          if (parts.length >= 2) {
            let b64 = parts[0].replace(/-/g, "+").replace(/_/g, "/");
            while (b64.length % 4) b64 += "=";
            payload = JSON.parse(atob(b64));
          }
        } else {
          payload = JSON.parse(raw);
        }
        resolvedEmail = payload?.email || "";
        resolvedName = payload?.name || "";
      }
    } catch {
      // Ignored
    }
    setUserEmail(resolvedEmail);
    setUserName(resolvedName);
    loadForDate(selectedIsoDate, resolvedEmail);
  }, [selectedIsoDate, loadForDate]);

  const formattedDateDisplay = React.useMemo(() => {
    const parsed = new Date(`${selectedIsoDate}T00:00:00`);
    if (isNaN(parsed.getTime())) return selectedIsoDate;
    return parsed.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }, [selectedIsoDate]);

  const updateSlotDescription = (id: string, val: string) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, description: val } : s)));
  };

  const updateSlotTime = (id: string, val: string) => {
    setSlots((prev) => prev.map((s) => (s.id === id ? { ...s, timeSlot: val } : s)));
  };

  const handleAddSlot = () => {
    const newSlot: ReportSlot = {
      id: `slot_${Date.now()}`,
      timeSlot: "05:00 – 06:00",
      description: "",
    };
    setSlots((prev) => [...prev, newSlot]);
  };

  const handleDeleteSlot = (id: string) => {
    if (slots.length <= 1) return;
    setSlots((prev) => prev.filter((s) => s.id !== id));
  };

  const saveLocalCache = (status: "DRAFT" | "SUBMITTED") => {
    if (typeof window === "undefined") return;
    try {
      const emailKey = userEmail ? userEmail.toLowerCase().replace(/[^a-z0-9]/g, "_") : "guest";
      const reportKey = `interndesk_daily_report_${emailKey}_${selectedIsoDate}`;
      localStorage.setItem(
        reportKey,
        JSON.stringify({ slots, status, date: formattedDateDisplay })
      );
    } catch {
      // Ignored
    }
  };

  const persistReport = async (status: "DRAFT" | "SUBMITTED") => {
    if (
      status === "SUBMITTED" &&
      !slots.some((s) => s.description.trim().length > 0)
    ) {
      setFeedbackMsg({
        type: "error",
        text: "Please enter at least one completed work task before submitting.",
      });
      return;
    }

    setIsSaving(true);
    setFeedbackMsg(null);
    saveLocalCache(status);

    try {
      const res = await fetch("/api/daily-reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: selectedIsoDate,
          status,
          slots,
          studentName: userName,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedbackMsg({
          type: "error",
          text: data.error || "Could not submit report to server.",
        });
        return;
      }

      setReportStatus(data.report?.status || status);
      setFeedbackMsg({
        type: "success",
        text:
          status === "SUBMITTED"
            ? "Daily work report submitted successfully to supervisor & synced live!"
            : "Report draft saved cleanly.",
      });
      setTimeout(() => setFeedbackMsg(null), 4000);
    } catch {
      setFeedbackMsg({
        type: "error",
        text: "Network error submitting report. Local draft preserved — please retry.",
      });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <StudentTopbar title="Daily Work Report" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-black text-slate-900 tracking-tight">
              Daily Work Report
            </h2>
            <p className="text-xs text-slate-500">
              Itemize work blocks, time distribution, and tasks accomplished today.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <label className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 bg-white shadow-2xs text-xs font-semibold text-slate-700 cursor-pointer">
              <Calendar className="w-3.5 h-3.5 text-blue-600" />
              <input
                type="date"
                value={selectedIsoDate}
                max={new Date().toISOString().split("T")[0]}
                onChange={(e) => e.target.value && setSelectedIsoDate(e.target.value)}
                className="text-xs font-bold text-slate-800 bg-transparent focus:outline-hidden cursor-pointer"
              />
            </label>

            <Button
              onClick={handleAddSlot}
              size="sm"
              variant="outline"
              className="rounded-xl text-xs font-semibold bg-white cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1" />
              Add Time Slot
            </Button>
          </div>
        </div>

        {feedbackMsg && (
          <div
            className={`p-3.5 rounded-xl border text-xs font-semibold flex items-center gap-2 ${
              feedbackMsg.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-800"
            }`}
          >
            {feedbackMsg.type === "success" ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
            )}
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {mentorFeedback && (
          <div
            className={`p-4 rounded-xl border text-xs space-y-1 ${
              reportStatus === "NEEDS_REVISION"
                ? "bg-amber-50 border-amber-200 text-amber-900"
                : "bg-blue-50 border-blue-200 text-blue-900"
            }`}
          >
            <div className="flex items-center gap-1.5 font-bold">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>
                Supervisor Feedback{mentorFeedback.reviewedBy ? ` (${mentorFeedback.reviewedBy})` : ""}:
              </span>
            </div>
            <p className="text-xs leading-relaxed">{mentorFeedback.comment}</p>
          </div>
        )}

        {/* Work Report Slots Card */}
        <Card className="border-slate-200/90 shadow-xs bg-white rounded-2xl overflow-hidden">
          <CardHeader className="py-4 px-6 border-b border-slate-100 flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-sm font-bold">
                Timeline Activity Breakdown ({formattedDateDisplay})
              </CardTitle>
              <p className="text-xs text-slate-500">Itemized chronological activity log</p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-bold border ${
                reportStatus === "REVIEWED"
                  ? "bg-blue-50 text-blue-700 border-blue-200"
                  : reportStatus === "NEEDS_REVISION"
                  ? "bg-red-50 text-red-700 border-red-200"
                  : reportStatus === "SUBMITTED"
                  ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                  : "bg-amber-50 text-amber-700 border-amber-200"
              }`}
            >
              {reportStatus === "REVIEWED"
                ? "Reviewed ✓"
                : reportStatus === "NEEDS_REVISION"
                ? "Needs Revision"
                : reportStatus === "SUBMITTED"
                ? "Submitted ✓"
                : "Draft Status"}
            </span>
          </CardHeader>

          <CardContent className="p-6 space-y-3">
            {slots.map((slot, index) => (
              <div
                key={slot.id}
                className="flex flex-col sm:flex-row items-start sm:items-center gap-3 p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors"
              >
                <div className="w-48 shrink-0 flex items-center gap-2">
                  <span className="w-6 h-6 rounded-md bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-xs shrink-0">
                    {index + 1}
                  </span>
                  <input
                    type="text"
                    value={slot.timeSlot}
                    onChange={(e) => updateSlotTime(slot.id, e.target.value)}
                    className="w-full text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 focus:outline-none focus:border-blue-600"
                  />
                </div>

                <div className="flex-1 w-full">
                  <input
                    type="text"
                    value={slot.description}
                    onChange={(e) => updateSlotDescription(slot.id, e.target.value)}
                    className="w-full text-xs font-medium text-slate-800 bg-white border border-slate-200 rounded-lg px-3 py-2 focus:outline-none focus:border-blue-600"
                    placeholder="Describe tasks completed or break taken..."
                  />
                </div>

                <button
                  type="button"
                  onClick={() => handleDeleteSlot(slot.id)}
                  className="p-1.5 text-slate-400 hover:text-red-500 transition-colors rounded-lg cursor-pointer"
                  title="Delete slot"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}

            {/* Bottom Actions: Save Draft & Submit Report */}
            <div className="pt-6 mt-4 border-t border-slate-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 text-xs text-slate-500">
                <Clock className="w-4 h-4 text-slate-400" />
                <span>Total Recorded Slots: {slots.length}</span>
              </div>

              <div className="flex items-center gap-2.5 w-full sm:w-auto">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isSaving}
                  onClick={() => persistReport("DRAFT")}
                  className="w-full sm:w-auto text-xs font-semibold rounded-xl cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5 mr-1" />
                  Save Draft
                </Button>
                <Button
                  size="sm"
                  disabled={isSaving}
                  onClick={() => persistReport("SUBMITTED")}
                  className="w-full sm:w-auto bg-blue-600 hover:bg-blue-700 text-white font-bold px-6 rounded-xl shadow-xs text-xs cursor-pointer"
                >
                  {isSaving ? (
                    <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                  ) : (
                    <Send className="w-3.5 h-3.5 mr-1" />
                  )}
                  {isSaving ? "Submitting..." : "Submit Report"}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
