"use client";

import React, { useState, useEffect, useCallback, useMemo } from "react";
import { StudentTopbar } from "@/components/student/topbar";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  Kanban,
  List,
  Plus,
  Search,
  CheckCircle2,
  Users,
  User,
  Sliders,
  History,
  Link2,
  ExternalLink,
  Send,
  KeyRound,
  MessageSquare,
} from "lucide-react";
import { formatDate } from "@/lib/utils";
import { parseClientSessionCookie } from "@/lib/auth/client-session";
import type { TaskItem } from "@/lib/tasks/task-store";

export default function StudentTasksPage() {
  const [viewMode, setViewMode] = useState<"BOARD" | "LIST" | "HISTORY">("BOARD");
  const [scopeFilter, setScopeFilter] = useState<"ALL" | "PRIVATE" | "GROUP">("ALL");
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [userEmail, setUserEmail] = useState("");
  const [userName, setUserName] = useState("Intern");
  const [loading, setLoading] = useState(true);

  // Detail & Update Modal State
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [sliderProgress, setSliderProgress] = useState(0);
  const [notes, setNotes] = useState("");
  const [submissionDetails, setSubmissionDetails] = useState("");
  const [deliverableLinks, setDeliverableLinks] = useState<string[]>([]);
  const [newLinkInput, setNewLinkInput] = useState("");
  const [quickNote, setQuickNote] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("ALL");
  const [isUpdatingProgress, setIsUpdatingProgress] = useState(false);

  // Create Personal Note / Milestone Modal State
  const [isNewTaskOpen, setIsNewTaskOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newDesc, setNewDesc] = useState("");
  const [newPriority, setNewPriority] = useState<TaskItem["priority"]>("MEDIUM");
  const [newStatus, setNewStatus] = useState<TaskItem["status"]>("PENDING");
  const [newDue, setNewDue] = useState(() => new Date(Date.now() + 7 * 86400000).toISOString().split("T")[0]);
  const [newTech] = useState("Full Stack Web");

  const loadTasks = useCallback(async (email?: string) => {
    try {
      const headers: HeadersInit = email ? { "x-user-email": email } : {};
      const query = email ? `?email=${encodeURIComponent(email)}` : "";
      const res = await fetch(`/api/tasks${query}`, { headers });
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.tasks)) {
          setTasks(data.tasks);
          if (email && typeof window !== "undefined") {
            try {
              localStorage.setItem(`interndesk_student_tasks_${email}`, JSON.stringify(data.tasks));
            } catch {}
          }
          setLoading(false);
          return;
        }
      }
    } catch {
      // Fallback to scoped local storage only
    }

    if (email && typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem(`interndesk_student_tasks_${email}`);
        if (stored) {
          setTasks(JSON.parse(stored));
          setLoading(false);
          return;
        }
      } catch {}
    }

    setTasks([]);
    setLoading(false);
  }, []);

  useEffect(() => {
    const session = parseClientSessionCookie();
    if (session?.email) {
      setUserEmail(session.email);
      if (session.name) setUserName(session.name);
      loadTasks(session.email);
    }

    // Also resolve authoritative email from /api/auth/me (handles OTP / server cookie sessions)
    fetch("/api/auth/me")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.email) {
          setUserEmail(data.user.email);
          if (data.user.name) setUserName(data.user.name);
          loadTasks(data.user.email);
        } else if (!session?.email) {
          setLoading(false);
        }
      })
      .catch(() => {
        if (!session?.email) setLoading(false);
      });
  }, [loadTasks]);

  const handleOpenDetailModal = (task: TaskItem) => {
    setSelectedTask(task);
    setSliderProgress(task.progress || 0);
    setNotes(task.completionNotes || "");
    setSubmissionDetails(task.submissionDetails || "");
    setDeliverableLinks(task.deliverableLinks || []);
    setNewLinkInput("");
    setQuickNote("");
  };

  const handleAddDeliverableLink = () => {
    const clean = newLinkInput.trim();
    if (!clean) return;
    if (!deliverableLinks.includes(clean)) {
      setDeliverableLinks((prev) => [...prev, clean]);
    }
    setNewLinkInput("");
  };

  // Handle live progress, deliverables, credentials & notes via PATCH /api/tasks/[id]
  const handleUpdateTaskProgress = async (
    taskId: string,
    newProgress: number,
    forcedStatus?: TaskItem["status"],
    options?: {
      customNotes?: string;
      customSubmissionDetails?: string;
      customLinks?: string[];
      noteMessage?: string;
    }
  ) => {
    setIsUpdatingProgress(true);
    const targetStatus =
      forcedStatus ||
      (newProgress >= 100
        ? "COMPLETED"
        : newProgress > 0
        ? "IN_PROGRESS"
        : "PENDING");

    const pendingLink = newLinkInput.trim();
    const mergedLinks = options?.customLinks
      ? options.customLinks
      : pendingLink
      ? Array.from(new Set([...deliverableLinks, pendingLink]))
      : deliverableLinks;

    if (pendingLink && !options?.customLinks) {
      setDeliverableLinks(mergedLinks);
      setNewLinkInput("");
    }

    const payloadNotes = options?.customNotes !== undefined ? options.customNotes : notes;
    const payloadCreds =
      options?.customSubmissionDetails !== undefined ? options.customSubmissionDetails : submissionDetails;

    try {
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (userEmail) headers["x-user-email"] = userEmail;

      const res = await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          progress: newProgress,
          status: targetStatus,
          completionNotes: payloadNotes,
          submissionDetails: payloadCreds,
          deliverableLinks: mergedLinks,
          noteMessage: options?.noteMessage,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.task) {
          setTasks((prev) => prev.map((t) => (t.id === taskId ? data.task : t)));
          if (selectedTask?.id === taskId) {
            setSelectedTask(data.task);
            setDeliverableLinks(data.task.deliverableLinks || []);
          }
          setQuickNote("");
          return;
        }
      }
    } catch (err) {
      console.error("Failed to update task progress on server:", err);
    } finally {
      setIsUpdatingProgress(false);
    }
  };

  const handleSendStudentNoteOnly = async () => {
    if (!selectedTask) return;
    if (!quickNote.trim() && !newLinkInput.trim()) return;
    setIsUpdatingProgress(true);
    try {
      const addedLinks = newLinkInput.trim() ? [newLinkInput.trim()] : [];
      const headers: HeadersInit = { "Content-Type": "application/json" };
      if (userEmail) headers["x-user-email"] = userEmail;

      const res = await fetch(`/api/tasks/${encodeURIComponent(selectedTask.id)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          noteMessage: quickNote.trim() || `Attached link: ${addedLinks[0]}`,
          newLinks: addedLinks.length > 0 ? addedLinks : undefined,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.task) {
          setTasks((prev) => prev.map((t) => (t.id === selectedTask.id ? data.task : t)));
          setSelectedTask(data.task);
          setDeliverableLinks(data.task.deliverableLinks || []);
          setQuickNote("");
          setNewLinkInput("");
        }
      }
    } finally {
      setIsUpdatingProgress(false);
    }
  };

  // Local helper to create a student personal milestone/ticket
  const handleCreatePersonalTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;

    const newTask: TaskItem = {
      id: `task-local-${Date.now()}`,
      title: newTitle.trim(),
      description: newDesc.trim() || "Internship deliverable note.",
      priority: newPriority,
      status: newStatus,
      dueAt: newDue,
      technology: newTech,
      assignedToEmail: userEmail || "intern@akashtechnolabs.com",
      assignedToName: userName || "Intern",
      isGroupTask: false,
      progress: newStatus === "COMPLETED" ? 100 : newStatus === "IN_PROGRESS" ? 50 : 0,
      history: [
        {
          id: `hist-local-${Date.now()}`,
          timestamp: new Date().toISOString(),
          actorName: userName,
          actorEmail: userEmail,
          actorRole: "STUDENT",
          action: "ASSIGNED",
          message: "Created personal milestone on board.",
          progressSnapshot: 0,
          statusSnapshot: newStatus,
        },
      ],
      createdBy: `${userName} (Self-Assigned)`,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const updated = [newTask, ...tasks];
    setTasks(updated);
    if (userEmail && typeof window !== "undefined") {
      try {
        localStorage.setItem(`interndesk_student_tasks_${userEmail}`, JSON.stringify(updated));
      } catch {}
    }

    setIsNewTaskOpen(false);
    setNewTitle("");
    setNewDesc("");
    setNewStatus("PENDING");
  };

  const filteredTasks = tasks.filter((t) => {
    const matchesSearch =
      t.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      t.technology.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (t.groupName && t.groupName.toLowerCase().includes(searchQuery.toLowerCase()));

    const matchesPriority = priorityFilter === "ALL" || t.priority === priorityFilter;

    const matchesScope =
      scopeFilter === "ALL" ||
      (scopeFilter === "PRIVATE" && !t.isGroupTask) ||
      (scopeFilter === "GROUP" && t.isGroupTask);

    return matchesSearch && matchesPriority && matchesScope;
  });

  // Flattened chronological task history across all student's private + group tasks
  const aggregatedHistory = useMemo(() => {
    const events: Array<{
      id: string;
      taskId: string;
      taskTitle: string;
      isGroupTask: boolean;
      groupName?: string;
      timestamp: string;
      actorName: string;
      actorRole: "ADMIN" | "STUDENT";
      action: string;
      message: string;
      progressSnapshot?: number;
      statusSnapshot?: string;
      links?: string[];
      taskRef: TaskItem;
    }> = [];

    for (const t of filteredTasks) {
      if (Array.isArray(t.history) && t.history.length > 0) {
        for (const h of t.history) {
          events.push({
            id: `${t.id}-${h.id}`,
            taskId: t.id,
            taskTitle: t.title,
            isGroupTask: t.isGroupTask,
            groupName: t.groupName,
            timestamp: h.timestamp,
            actorName: h.actorName,
            actorRole: h.actorRole,
            action: h.action,
            message: h.message,
            progressSnapshot: h.progressSnapshot,
            statusSnapshot: h.statusSnapshot,
            links: h.links,
            taskRef: t,
          });
        }
      } else {
        events.push({
          id: `${t.id}-created`,
          taskId: t.id,
          taskTitle: t.title,
          isGroupTask: t.isGroupTask,
          groupName: t.groupName,
          timestamp: t.updatedAt || t.createdAt || new Date().toISOString(),
          actorName: t.createdBy || "Admin",
          actorRole: "ADMIN",
          action: t.status === "COMPLETED" ? "COMPLETED" : "ASSIGNED",
          message: t.completionNotes || t.description,
          progressSnapshot: t.progress,
          statusSnapshot: t.status,
          links: t.deliverableLinks,
          taskRef: t,
        });
      }
    }

    return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  }, [filteredTasks]);

  const privateTasksCount = tasks.filter((t) => !t.isGroupTask).length;
  const groupTasksCount = tasks.filter((t) => t.isGroupTask).length;

  const columns: { id: TaskItem["status"]; title: string; color: string }[] = [
    { id: "PENDING", title: "Pending", color: "bg-slate-100 text-slate-700" },
    { id: "IN_PROGRESS", title: "In Progress", color: "bg-blue-50 text-blue-700" },
    { id: "COMPLETED", title: "Completed", color: "bg-emerald-50 text-emerald-700" },
    { id: "OVERDUE", title: "Overdue", color: "bg-red-50 text-red-700" },
  ];

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <StudentTopbar title="Task Management" studentName={userName} />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Header with Switcher and New Task Button */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Internship Task Board &amp; History
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold font-mono">
                {tasks.length} Assigned ({filteredTasks.length} Visible)
              </span>
            </h2>
            <p className="text-xs text-slate-500">
              View your individual &amp; group tasks, submit completion credentials/links, exchange notes with Admin, and track full history.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <Button
              size="sm"
              onClick={() => setIsNewTaskOpen(true)}
              className="bg-[#E52329] hover:bg-[#C41C22] text-white font-bold rounded-xl shadow-md shadow-red-500/20 flex items-center gap-1.5 transition-transform hover:scale-[1.02] cursor-pointer text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Personal Note / Milestone</span>
            </Button>

            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80">
              <button
                onClick={() => setViewMode("BOARD")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === "BOARD"
                    ? "bg-white text-slate-900 shadow-xs font-bold"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <Kanban className="w-3.5 h-3.5 text-[#E52329]" />
                <span>Kanban</span>
              </button>
              <button
                onClick={() => setViewMode("LIST")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === "LIST"
                    ? "bg-white text-slate-900 shadow-xs font-bold"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <List className="w-3.5 h-3.5 text-[#0B192C]" />
                <span>List</span>
              </button>
              <button
                onClick={() => setViewMode("HISTORY")}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer ${
                  viewMode === "HISTORY"
                    ? "bg-white text-blue-700 shadow-xs font-bold"
                    : "text-slate-500 hover:text-slate-900"
                }`}
              >
                <History className="w-3.5 h-3.5 text-blue-600" />
                <span>Task History</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scope Filter Tabs */}
        <div className="flex items-center gap-2 border-b border-slate-200 pb-2 flex-wrap">
          <button
            onClick={() => setScopeFilter("ALL")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              scopeFilter === "ALL"
                ? "bg-white text-slate-900 shadow-2xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span>All Tasks</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600">
              {tasks.length}
            </span>
          </button>

          <button
            onClick={() => setScopeFilter("PRIVATE")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              scopeFilter === "PRIVATE"
                ? "bg-white text-emerald-700 shadow-2xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <User className="w-3.5 h-3.5 text-emerald-600" />
            <span>My Private Tasks</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 font-bold">
              {privateTasksCount}
            </span>
          </button>

          <button
            onClick={() => setScopeFilter("GROUP")}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
              scopeFilter === "GROUP"
                ? "bg-white text-blue-700 shadow-2xs border border-slate-200"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Users className="w-3.5 h-3.5 text-blue-600" />
            <span>Group Projects</span>
            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-blue-50 text-blue-700 font-bold">
              {groupTasksCount}
            </span>
          </button>
        </div>

        {/* Filter and Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search tasks, technology, group..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Priority:</span>
            <select
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="ALL">All Priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        {loading && (
          <Card className="p-8 text-center text-xs text-slate-500">Loading your assigned tasks &amp; group projects...</Card>
        )}

        {/* KANBAN BOARD VIEW */}
        {!loading && viewMode === "BOARD" && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
            {columns.map((col) => {
              const colTasks = filteredTasks.filter((t) => t.status === col.id);
              return (
                <div
                  key={col.id}
                  className="bg-slate-100/70 p-3.5 rounded-2xl border border-slate-200/80 space-y-3"
                >
                  <div className="flex items-center justify-between px-1">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-700">
                        {col.title}
                      </span>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-slate-600 shadow-2xs font-mono">
                        {colTasks.length}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {colTasks.map((task) => (
                      <Card
                        key={task.id}
                        onClick={() => handleOpenDetailModal(task)}
                        className="border-slate-200/90 shadow-2xs hover:border-blue-400 hover:shadow-md transition-all cursor-pointer rounded-xl bg-white p-4 space-y-3"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          {task.isGroupTask ? (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200/80">
                              <Users className="w-3 h-3 text-blue-600" />
                              <span>Group: {task.groupName || "Team"}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] font-extrabold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                              <User className="w-3 h-3 text-emerald-600" />
                              <span>Private Task</span>
                            </span>
                          )}

                          <span
                            className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded ${
                              task.priority === "URGENT"
                                ? "bg-red-50 text-red-700"
                                : task.priority === "HIGH"
                                ? "bg-amber-50 text-amber-700"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {task.priority}
                          </span>
                        </div>

                        <div>
                          <h4 className="text-xs font-bold text-slate-900 leading-snug">{task.title}</h4>
                          <p className="text-[11px] text-slate-500 line-clamp-2 mt-1 leading-relaxed">
                            {task.description}
                          </p>
                        </div>

                        {(Boolean(task.deliverableLinks?.length) || Boolean(task.history?.length)) && (
                          <div className="flex flex-wrap gap-1.5">
                            {task.deliverableLinks && task.deliverableLinks.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-bold px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Link2 className="w-2.5 h-2.5" />
                                {task.deliverableLinks.length} Link(s)
                              </span>
                            )}
                            {task.history && task.history.length > 0 && (
                              <span className="inline-flex items-center gap-1 text-[9px] font-semibold px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">
                                <History className="w-2.5 h-2.5" />
                                {task.history.length} Notes/Events
                              </span>
                            )}
                          </div>
                        )}

                        <div className="space-y-1">
                          <div className="flex justify-between text-[10px] font-semibold text-slate-400">
                            <span className="flex items-center gap-1">
                              <span>Progress</span>
                              <span className="text-[9px] font-mono font-bold text-slate-600">
                                ({task.progress}%)
                              </span>
                            </span>
                            <span>Due: {formatDate(task.dueAt)}</span>
                          </div>
                          <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden">
                            <div
                              className={`h-full rounded-full transition-all duration-300 ${
                                task.status === "COMPLETED"
                                  ? "bg-emerald-500"
                                  : task.status === "OVERDUE"
                                  ? "bg-red-500"
                                  : "bg-blue-600"
                              }`}
                              style={{ width: `${task.progress}%` }}
                            />
                          </div>
                        </div>

                        <div className="flex items-center gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                          {[25, 50, 75, 100].map((pct) => (
                            <button
                              key={pct}
                              type="button"
                              onClick={() => handleUpdateTaskProgress(task.id, pct)}
                              className={`flex-1 py-0.5 rounded text-[9px] font-bold font-mono transition-colors cursor-pointer border ${
                                task.progress >= pct
                                  ? "bg-blue-50 text-blue-700 border-blue-200"
                                  : "bg-slate-50 text-slate-400 border-slate-200 hover:bg-slate-100"
                              }`}
                              title={`Set progress to ${pct}%`}
                            >
                              {pct}%
                            </button>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-slate-500 font-medium">
                          <span className="px-1.5 py-0.5 rounded bg-slate-50 text-slate-600 font-semibold truncate max-w-[140px]">
                            {task.technology}
                          </span>
                          <span className="text-[10px] text-blue-600 font-bold">Open &amp; Submit →</span>
                        </div>
                      </Card>
                    ))}

                    {colTasks.length === 0 && (
                      <div className="p-6 text-center border-2 border-dashed border-slate-200/90 rounded-xl bg-white/50 space-y-2">
                        <p className="text-xs font-semibold text-slate-400">No {col.title.toLowerCase()} tasks</p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* LIST VIEW */}
        {!loading &&
          viewMode === "LIST" &&
          (filteredTasks.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-200/90 p-12 text-center max-w-lg mx-auto shadow-2xs space-y-4 my-8">
              <div className="w-14 h-14 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center mx-auto shadow-2xs">
                <CheckCircle2 className="w-7 h-7" />
              </div>
              <div className="space-y-1">
                <h3 className="text-base font-bold text-slate-900">No tasks in this view</h3>
                <p className="text-xs text-slate-500 leading-relaxed max-w-sm mx-auto">
                  Tasks assigned individually to you or to your project group by Admin will appear here.
                </p>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredTasks.map((task) => (
                <Card
                  key={task.id}
                  className="border-slate-200/90 shadow-2xs hover:border-blue-300 transition-all rounded-2xl bg-white p-5 flex flex-col justify-between cursor-pointer space-y-3"
                  onClick={() => handleOpenDetailModal(task)}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        {task.isGroupTask ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                            <Users className="w-3 h-3 text-blue-600" />
                            <span>Group: {task.groupName || "Team"}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <User className="w-3 h-3 text-emerald-600" />
                            <span>Private Task</span>
                          </span>
                        )}
                        <StatusBadge status={task.status} />
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-500">{task.progress}% Done</span>
                    </div>

                    <div>
                      <h3 className="text-sm font-bold text-slate-900 tracking-tight">{task.title}</h3>
                      <p className="text-xs text-slate-600 leading-relaxed mt-1">{task.description}</p>
                    </div>

                    <div className="flex items-center gap-3 text-xs text-slate-500 pt-1">
                      <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[10px] font-semibold">
                        {task.technology}
                      </span>
                      <span>Due: {formatDate(task.dueAt)}</span>
                      <span className="text-blue-600 font-bold ml-auto">Submit Notes / Links →</span>
                    </div>
                  </div>

                  <div className="space-y-1 pt-2 border-t border-slate-100">
                    <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          task.status === "COMPLETED"
                            ? "bg-emerald-500"
                            : task.status === "OVERDUE"
                            ? "bg-red-500"
                            : "bg-blue-600"
                        }`}
                        style={{ width: `${task.progress}%` }}
                      />
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          ))}

        {/* TASK HISTORY TIMELINE VIEW */}
        {!loading && viewMode === "HISTORY" && (
          <Card className="border-slate-200/90 shadow-2xs rounded-2xl bg-white p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
                  <History className="w-4 h-4 text-blue-600" />
                  Complete Task Activity, Notes &amp; Completion History
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Chronological log of all private and group project assignments, progress updates, admin notes, credentials, and submitted links.
                </p>
              </div>
              <span className="text-[11px] font-mono font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                {aggregatedHistory.length} Events
              </span>
            </div>

            {aggregatedHistory.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No task history events recorded yet.
              </div>
            ) : (
              <div className="space-y-3">
                {aggregatedHistory.map((ev) => (
                  <div
                    key={ev.id}
                    onClick={() => handleOpenDetailModal(ev.taskRef)}
                    className="p-3.5 rounded-2xl border border-slate-200/90 hover:border-blue-300 bg-slate-50/50 hover:bg-white transition-all cursor-pointer space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[9px] font-extrabold uppercase px-2 py-0.5 rounded ${
                            ev.actorRole === "ADMIN"
                              ? "bg-red-50 text-[#E52329] border border-red-200"
                              : "bg-blue-50 text-blue-700 border border-blue-200"
                          }`}
                        >
                          {ev.actorRole}
                        </span>
                        <span className="text-xs font-bold text-slate-900">{ev.actorName}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                          {ev.action}
                        </span>
                        {ev.isGroupTask ? (
                          <span className="text-[10px] font-bold text-purple-700 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                            Group: {ev.groupName}
                          </span>
                        ) : (
                          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                            Private
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] font-mono text-slate-400">
                        {new Date(ev.timestamp).toLocaleString()}
                      </span>
                    </div>

                    <p className="text-xs font-bold text-blue-900">{ev.taskTitle}</p>
                    <p className="text-xs text-slate-700 whitespace-pre-wrap">{ev.message}</p>

                    {ev.links && ev.links.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                        {ev.links.map((lnk) => (
                          <a
                            key={lnk}
                            href={lnk}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white border border-blue-200 text-[10px] font-mono text-blue-600 hover:underline"
                          >
                            <ExternalLink className="w-2.5 h-2.5" />
                            {lnk}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </main>

      {/* DETAIL, DELIVERABLES, CREDENTIALS, LINKS & HISTORY MODAL */}
      {selectedTask && (
        <Modal
          isOpen={!!selectedTask}
          onClose={() => setSelectedTask(null)}
          title={selectedTask.title}
          description={`Assigned to: ${selectedTask.assignedToName} • Due: ${formatDate(selectedTask.dueAt)}`}
          maxWidth="lg"
        >
          <div className="space-y-4 text-xs max-h-[75vh] overflow-y-auto pr-1">
            {/* Task Scope Banner */}
            {selectedTask.isGroupTask ? (
              <div className="p-3 rounded-xl bg-blue-50 border border-blue-200/90 text-blue-900 space-y-1.5">
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <Users className="w-4 h-4 text-blue-600" />
                  <span>Group Project: {selectedTask.groupName || "Team"}</span>
                </div>
                <p className="text-[11px] text-blue-700">
                  Shared collaborative project. Updates, links, credentials, and notes are visible to all group members and Admin.
                </p>
                {Array.isArray(selectedTask.groupMembers) && selectedTask.groupMembers.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-1">
                    {selectedTask.groupMembers.map((m) => (
                      <span
                        key={m}
                        className="px-2 py-0.5 rounded bg-white text-blue-800 font-mono text-[10px] border border-blue-200"
                      >
                        {m}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200/90 text-emerald-900 space-y-1">
                <div className="flex items-center gap-1.5 font-bold text-xs">
                  <User className="w-4 h-4 text-emerald-600" />
                  <span>Individual Private Task (Visible only to You &amp; Admin)</span>
                </div>
                <p className="text-[11px] text-emerald-700">
                  Assigned to {selectedTask.assignedToName} ({selectedTask.assignedToEmail}).
                </p>
              </div>
            )}

            {/* Admin Description & Reference Links */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 leading-relaxed space-y-2">
              <p>{selectedTask.description}</p>
              {selectedTask.referenceLinks && selectedTask.referenceLinks.length > 0 && (
                <div className="pt-2 border-t border-slate-200 space-y-1">
                  <span className="text-[10px] font-bold uppercase text-slate-500 block">
                    Admin Reference Links:
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedTask.referenceLinks.map((lnk) => (
                      <a
                        key={lnk}
                        href={lnk}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-blue-700 border border-blue-200 text-[11px] font-semibold hover:underline"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span className="max-w-[260px] truncate">{lnk}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Interactive Progress Slider */}
            <div className="space-y-2 p-3.5 rounded-xl bg-white border border-slate-200 shadow-2xs">
              <div className="flex items-center justify-between">
                <label className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-blue-600" />
                  <span>Update Work Completion Percentage</span>
                </label>
                <span className="text-sm font-black font-mono text-blue-600">{sliderProgress}%</span>
              </div>

              <input
                type="range"
                min="0"
                max="100"
                step="5"
                value={sliderProgress}
                onChange={(e) => setSliderProgress(Number(e.target.value))}
                className="w-full accent-blue-600 cursor-pointer"
              />

              <div className="flex items-center justify-between gap-1 pt-1">
                {[0, 25, 50, 75, 100].map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setSliderProgress(step)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold font-mono transition-colors cursor-pointer border ${
                      sliderProgress === step
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    {step}%
                  </button>
                ))}
              </div>
            </div>

            {/* Credentials / Deployment / Completion Notes */}
            <div className="space-y-2 p-3.5 rounded-xl bg-white border border-slate-200 space-y-2.5">
              <div>
                <label className="font-bold text-slate-800 flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Credentials / Environment Details / Deliverable Summary</span>
                </label>
                <textarea
                  rows={3}
                  placeholder="Paste test login credentials, API keys/endpoints, deployment details, or technical completion summary for Admin..."
                  value={submissionDetails}
                  onChange={(e) => setSubmissionDetails(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:border-blue-600 font-mono"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  Completion Notes / Sprint Summary
                </label>
                <textarea
                  rows={2}
                  placeholder="Summarize what you completed or any blockers..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:border-blue-600"
                />
              </div>

              {/* Deliverable Links Input & List */}
              <div>
                <label className="font-semibold text-slate-700 flex items-center gap-1.5 mb-1">
                  <Link2 className="w-3.5 h-3.5 text-indigo-600" />
                  <span>Paste Deliverable Links (GitHub PR, Vercel Demo, Figma, Docs)</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="url"
                    value={newLinkInput}
                    onChange={(e) => setNewLinkInput(e.target.value)}
                    placeholder="https://github.com/... or https://..."
                    className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:outline-none focus:border-blue-600"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleAddDeliverableLink}
                    className="rounded-xl text-xs font-bold cursor-pointer"
                  >
                    + Add Link
                  </Button>
                </div>
                {deliverableLinks.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mt-2">
                    {deliverableLinks.map((lnk) => (
                      <span
                        key={lnk}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 border border-indigo-200 text-[11px] font-mono"
                      >
                        <a href={lnk} target="_blank" rel="noopener noreferrer" className="hover:underline max-w-[240px] truncate">
                          {lnk}
                        </a>
                        <button
                          type="button"
                          onClick={() => setDeliverableLinks((prev) => prev.filter((x) => x !== lnk))}
                          className="text-indigo-500 hover:text-red-600 cursor-pointer ml-1"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* Save Progress & Complete Buttons */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 flex-wrap">
                <Button
                  size="sm"
                  onClick={() =>
                    handleUpdateTaskProgress(
                      selectedTask.id,
                      sliderProgress,
                      sliderProgress >= 100 ? "COMPLETED" : sliderProgress > 0 ? "IN_PROGRESS" : "PENDING"
                    )
                  }
                  disabled={isUpdatingProgress}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold cursor-pointer"
                >
                  {isUpdatingProgress ? "Syncing..." : "Save Progress, Notes & Links"}
                </Button>
                {selectedTask.status !== "COMPLETED" && (
                  <Button
                    size="sm"
                    onClick={() => handleUpdateTaskProgress(selectedTask.id, 100, "COMPLETED")}
                    disabled={isUpdatingProgress}
                    className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                  >
                    Mark 100% Done &amp; Submit
                  </Button>
                )}
              </div>
            </div>

            {/* Quick Note / Admin<->Student Discussion & History Timeline */}
            <div className="space-y-2.5 pt-2 border-t border-slate-200">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <History className="w-3.5 h-3.5" />
                <span>Task History &amp; Admin–Student Notes ({selectedTask.history?.length || 0})</span>
              </h4>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={quickNote}
                  onChange={(e) => setQuickNote(e.target.value)}
                  placeholder="Send a quick update or question to Admin / Group..."
                  className="flex-1 rounded-xl border border-slate-300 px-3 py-1.5 text-xs focus:outline-none focus:border-blue-600"
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={isUpdatingProgress}
                  onClick={handleSendStudentNoteOnly}
                  className="rounded-xl text-xs font-bold border-blue-200 text-blue-700 hover:bg-blue-50 cursor-pointer flex items-center gap-1"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <Send className="w-3 h-3" />
                  Send Note
                </Button>
              </div>

              <div className="space-y-2 max-h-44 overflow-y-auto p-3 rounded-xl bg-slate-50 border border-slate-200">
                {!selectedTask.history || selectedTask.history.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center">No history updates yet.</p>
                ) : (
                  selectedTask.history.map((h) => (
                    <div key={h.id} className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded ${
                              h.actorRole === "ADMIN"
                                ? "bg-red-50 text-[#E52329] border border-red-200"
                                : "bg-blue-50 text-blue-700 border border-blue-200"
                            }`}
                          >
                            {h.actorRole}
                          </span>
                          <span className="font-bold text-slate-900">{h.actorName}</span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">
                          {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 whitespace-pre-wrap">{h.message}</p>
                      {h.links && h.links.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          {h.links.map((lnk) => (
                            <a
                              key={lnk}
                              href={lnk}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:underline font-mono"
                            >
                              <ExternalLink className="w-2.5 h-2.5" />
                              {lnk}
                            </a>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => setSelectedTask(null)}>
                Close
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* CREATE PERSONAL NOTE / MILESTONE MODAL */}
      <Modal
        isOpen={isNewTaskOpen}
        onClose={() => setIsNewTaskOpen(false)}
        title="Create Personal Note / Milestone"
        description="Add a work task or deliverable note to your personal board."
        maxWidth="md"
      >
        <form onSubmit={handleCreatePersonalTask} className="space-y-4 text-xs">
          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Task Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Build GraphQL API endpoint for analytics"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block font-semibold text-slate-700 mb-1">
              Description &amp; Acceptance Criteria
            </label>
            <textarea
              rows={3}
              placeholder="Describe deliverables, requirements, test criteria..."
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              className="w-full rounded-xl border border-slate-300 p-2.5 text-xs focus:outline-none focus:border-blue-600"
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold text-slate-700 mb-1">Status</label>
              <select
                value={newStatus}
                onChange={(e) => setNewStatus(e.target.value as TaskItem["status"])}
                className="w-full rounded-xl border border-slate-300 p-2 text-xs focus:outline-none focus:border-blue-600 bg-white"
              >
                <option value="PENDING">Pending</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="COMPLETED">Completed</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Priority</label>
              <select
                value={newPriority}
                onChange={(e) => setNewPriority(e.target.value as TaskItem["priority"])}
                className="w-full rounded-xl border border-slate-300 p-2 text-xs focus:outline-none focus:border-blue-600 bg-white"
              >
                <option value="LOW">Low</option>
                <option value="MEDIUM">Medium</option>
                <option value="HIGH">High</option>
                <option value="URGENT">Urgent</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 mb-1">Due Date</label>
              <input
                type="date"
                value={newDue}
                onChange={(e) => setNewDue(e.target.value)}
                className="w-full rounded-xl border border-slate-300 p-2 text-xs focus:outline-none focus:border-blue-600"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => setIsNewTaskOpen(false)}>
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              className="bg-[#E52329] hover:bg-[#C41C22] text-white font-bold rounded-xl shadow-md shadow-red-500/20 cursor-pointer"
            >
              Add to Board
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
