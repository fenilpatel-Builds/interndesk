"use client";

import React, { useState, useEffect, useMemo } from "react";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Plus,
  Users,
  User,
  CheckCircle2,
  Clock,
  Sparkles,
  Search,
  AlertTriangle,
  Loader2,
  Trash2,
  MessageSquare,
  Link2,
  ExternalLink,
  History,
  Send,
  KeyRound,
  Eye,
  X,
  ArrowLeft,
} from "lucide-react";
import type { TaskItem } from "@/lib/tasks/task-store";
import { PaginationBar } from "@/components/ui/pagination-bar";

interface StudentOption {
  id: string;
  name: string;
  email: string;
  technology: string;
}

export default function AdminTasksPage() {
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [students, setStudents] = useState<StudentOption[]>([]);
  const [loading, setLoading] = useState(true);

  // Filters
  const [activeTab, setActiveTab] = useState<"ALL" | "INDIVIDUAL" | "GROUP">("ALL");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");

  // Create Task Modal State
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [priority, setPriority] = useState<TaskItem["priority"]>("MEDIUM");
  const [dueAt, setDueAt] = useState(() => {
    const d = new Date(Date.now() + 7 * 86400000);
    return d.toISOString().split("T")[0];
  });
  const [technology, setTechnology] = useState("AI & Full Stack");
  const [assignmentType, setAssignmentType] = useState<"INDIVIDUAL" | "GROUP">("INDIVIDUAL");
  const [initialNote, setInitialNote] = useState("");
  const [refLinkInput, setRefLinkInput] = useState("");
  const [referenceLinks, setReferenceLinks] = useState<string[]>([]);

  // Individual selection
  const [selectedStudentEmail, setSelectedStudentEmail] = useState("");

  // Group selection
  const [groupName, setGroupName] = useState("Akash Capstone Project Group");
  const [selectedGroupEmails, setSelectedGroupEmails] = useState<string[]>([]);

  // Task Inspector / Notes / History Modal State
  const [inspectTask, setInspectTask] = useState<TaskItem | null>(null);
  const [replyNote, setReplyNote] = useState("");
  const [replyLinkInput, setReplyLinkInput] = useState("");
  const [replyStatus, setReplyStatus] = useState<TaskItem["status"]>("IN_PROGRESS");
  const [isSendingReply, setIsSendingReply] = useState(false);

  const fetchTasksAndStudents = async () => {
    setLoading(true);
    try {
      const [tasksRes, studentsRes] = await Promise.all([
        fetch("/api/tasks"),
        fetch("/api/admin/students"),
      ]);

      if (tasksRes.ok) {
        const tData = await tasksRes.json();
        if (tData.success && Array.isArray(tData.tasks)) {
          setTasks(tData.tasks);
        }
      }

      if (studentsRes.ok) {
        const sData = await studentsRes.json();
        if (Array.isArray(sData.students)) {
          setStudents(sData.students);
          if (sData.students.length > 0) {
            setSelectedStudentEmail(sData.students[0].email);
            setSelectedGroupEmails(sData.students.slice(0, 2).map((s: any) => s.email));
          }
        }
      }
    } catch (err) {
      console.error("Failed to load tasks and students:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchTasksAndStudents();
  }, []);

  const handleAddCreateRefLink = () => {
    const clean = refLinkInput.trim();
    if (!clean) return;
    if (!referenceLinks.includes(clean)) {
      setReferenceLinks((prev) => [...prev, clean]);
    }
    setRefLinkInput("");
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFormError("Task Title is required.");
      return;
    }

    const assignedStudent = students.find((s) => s.email === selectedStudentEmail);
    const assignedName = assignedStudent?.name || selectedStudentEmail.split("@")[0] || "Student Intern";

    if (assignmentType === "GROUP" && selectedGroupEmails.length === 0) {
      setFormError("Please select at least one student for the group project.");
      return;
    }

    const finalRefLinks = refLinkInput.trim()
      ? Array.from(new Set([...referenceLinks, refLinkInput.trim()]))
      : referenceLinks;

    setIsSubmitting(true);
    setFormError(null);

    try {
      const res = await fetch("/api/tasks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          priority,
          dueAt,
          technology: technology.trim() || "AI & Full Stack",
          assignedToEmail: assignmentType === "GROUP" ? selectedGroupEmails[0] : selectedStudentEmail,
          assignedToName:
            assignmentType === "GROUP"
              ? `${groupName} (Team Lead: ${
                  students.find((s) => s.email === selectedGroupEmails[0])?.name ||
                  selectedGroupEmails[0].split("@")[0]
                })`
              : assignedName,
          isGroupTask: assignmentType === "GROUP",
          groupName: assignmentType === "GROUP" ? groupName : undefined,
          groupMembers: assignmentType === "GROUP" ? selectedGroupEmails : undefined,
          referenceLinks: finalRefLinks,
          initialNote: initialNote.trim() || undefined,
        }),
      });

      if (res.ok) {
        const data = await res.json();
        if (data.success && data.task) {
          setTasks((prev) => [data.task, ...prev]);
          setCreateModalOpen(false);
          setTitle("");
          setDescription("");
          setInitialNote("");
          setReferenceLinks([]);
          setRefLinkInput("");
        }
      } else {
        const errData = await res.json();
        setFormError(errData.error || "Failed to create task");
      }
    } catch {
      setFormError("Network error while creating task.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleOpenInspector = (task: TaskItem) => {
    setInspectTask(task);
    setReplyNote("");
    setReplyLinkInput("");
    setReplyStatus(task.status);
  };

  const handleSendAdminUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectTask) return;
    if (!replyNote.trim() && !replyLinkInput.trim() && replyStatus === inspectTask.status) {
      return;
    }

    setIsSendingReply(true);
    try {
      const newLinks = replyLinkInput.trim() ? [replyLinkInput.trim()] : [];
      const res = await fetch(`/api/tasks/${encodeURIComponent(inspectTask.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: replyStatus,
          noteMessage: replyNote.trim() || undefined,
          newLinks: newLinks.length > 0 ? newLinks : undefined,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success && data.task) {
        setTasks((prev) => prev.map((t) => (t.id === data.task.id ? data.task : t)));
        setInspectTask(data.task);
        setReplyNote("");
        setReplyLinkInput("");
      }
    } catch (err) {
      console.error("Failed to send admin task update:", err);
    } finally {
      setIsSendingReply(false);
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    if (!confirm(`Delete task "${task.title}"?`)) return;
    try {
      const res = await fetch(`/api/tasks/${encodeURIComponent(task.id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setTasks((prev) => prev.filter((t) => t.id !== task.id));
        if (inspectTask?.id === task.id) setInspectTask(null);
      }
    } catch (err) {
      console.error("Failed to delete task:", err);
    }
  };

  const toggleGroupMember = (email: string) => {
    if (selectedGroupEmails.includes(email)) {
      setSelectedGroupEmails(selectedGroupEmails.filter((e) => e !== email));
    } else {
      setSelectedGroupEmails([...selectedGroupEmails, email]);
    }
  };

  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => {
      if (activeTab === "INDIVIDUAL" && t.isGroupTask) return false;
      if (activeTab === "GROUP" && !t.isGroupTask) return false;

      if (statusFilter !== "ALL" && t.status !== statusFilter) return false;

      if (search) {
        const q = search.toLowerCase();
        return (
          t.title.toLowerCase().includes(q) ||
          t.assignedToName.toLowerCase().includes(q) ||
          t.assignedToEmail.toLowerCase().includes(q) ||
          (t.groupName && t.groupName.toLowerCase().includes(q)) ||
          (t.groupMembers && t.groupMembers.some((m) => m.toLowerCase().includes(q)))
        );
      }
      return true;
    });
  }, [tasks, activeTab, statusFilter, search]);

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [activeTab, statusFilter, search]);

  const totalPages = Math.ceil(filteredTasks.length / pageSize) || 1;
  const paginatedTasks = filteredTasks.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const studentNameForEmail = (email: string) => {
    const clean = email.toLowerCase().trim();
    const match = students.find((s) => s.email.toLowerCase().trim() === clean);
    return match?.name || email;
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/50">
      <AdminTopbar title="Project Task Assignment & Group Tracker" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {!createModalOpen && !inspectTask && (
          <>
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-200 text-[10px] font-bold text-blue-700 uppercase tracking-wider mb-1">
              <Sparkles className="w-3 h-3 text-[#E52329]" />
              <span>Private &amp; Group Delegation</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Internship Task &amp; Group Project Management
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assign individual or group tasks with reference links, review student credentials/deliverables, and exchange real-time notes.
            </p>
          </div>

          <Button
            size="sm"
            onClick={() => setCreateModalOpen(true)}
            className="bg-[#E52329] hover:bg-[#C41C22] text-white font-bold rounded-xl text-xs px-4 py-2 cursor-pointer shadow-md flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Assign New Task</span>
          </Button>
        </div>

        {/* Tab Switcher & Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div className="flex items-center gap-2">
            {[
              { id: "ALL", label: `All Tasks (${tasks.length})` },
              { id: "INDIVIDUAL", label: `Individual (${tasks.filter((t) => !t.isGroupTask).length})` },
              { id: "GROUP", label: `Group Projects (${tasks.filter((t) => t.isGroupTask).length})` },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id as any)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? "bg-white text-blue-700 shadow-2xs border border-slate-200 font-extrabold"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-64">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search tasks, students or groups..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="px-3 py-1.5 text-xs rounded-xl border border-slate-200 bg-white text-slate-900 focus:outline-hidden focus:ring-2 focus:ring-blue-500 cursor-pointer font-medium"
            >
              <option value="ALL">All Statuses</option>
              <option value="PENDING">Pending</option>
              <option value="IN_PROGRESS">In Progress</option>
              <option value="COMPLETED">Completed</option>
            </select>
          </div>
        </div>

        {/* Tasks Table */}
        <Card className="border-slate-200/90 shadow-xs bg-white rounded-2xl overflow-hidden">
          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <div className="p-12 flex items-center justify-center gap-2 text-slate-500 text-xs">
                <Loader2 className="w-5 h-5 animate-spin text-blue-600" />
                <span>Loading task records...</span>
              </div>
            ) : filteredTasks.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-xs">
                No tasks found matching the selected filter.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50/80 text-slate-500 uppercase font-semibold border-b border-slate-200">
                  <tr>
                    <th className="px-6 py-3.5">Task Details &amp; Submissions</th>
                    <th className="px-4 py-3.5">Assignment &amp; Scoping</th>
                    <th className="px-4 py-3.5">Completion Progress</th>
                    <th className="px-4 py-3.5">Priority</th>
                    <th className="px-4 py-3.5">Due Date</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-6 py-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {paginatedTasks.map((t) => {
                    const linksCount = t.deliverableLinks?.length || 0;
                    const historyCount = t.history?.length || 0;
                    const hasSubmission = Boolean(t.completionNotes || t.submissionDetails || linksCount > 0);
                    return (
                      <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-4">
                          <p className="font-bold text-slate-900 text-sm">{t.title}</p>
                          <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1 max-w-sm">
                            {t.description}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                            <span className="inline-block text-[10px] font-mono text-blue-600 bg-blue-50 px-2 py-0.5 rounded">
                              {t.technology}
                            </span>
                            {hasSubmission && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded">
                                <KeyRound className="w-2.5 h-2.5" />
                                Deliverable / Notes
                              </span>
                            )}
                            {linksCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-indigo-700 bg-indigo-50 border border-indigo-200 px-2 py-0.5 rounded">
                                <Link2 className="w-2.5 h-2.5" />
                                {linksCount} {linksCount === 1 ? "Link" : "Links"}
                              </span>
                            )}
                            {historyCount > 0 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                                <History className="w-2.5 h-2.5" />
                                {historyCount} Updates
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          {t.isGroupTask ? (
                            <div className="space-y-1">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                                <Users className="w-3 h-3 text-purple-600" />
                                <span>Group: {t.groupName}</span>
                              </span>
                              <p className="text-[10px] text-slate-500 pl-1 max-w-[200px] truncate">
                                {(t.groupMembers || []).map(studentNameForEmail).join(", ")}
                              </p>
                            </div>
                          ) : (
                            <div className="space-y-0.5">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <User className="w-3 h-3 text-blue-600" />
                                <span>Private: {t.assignedToName}</span>
                              </span>
                              <p className="text-[10px] text-slate-400 pl-1">{t.assignedToEmail}</p>
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-4 min-w-[140px]">
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] font-bold">
                              <span className="text-slate-700">{t.progress}%</span>
                              <span className={t.progress === 100 ? "text-emerald-600" : "text-blue-600"}>
                                {t.progress === 100 ? "Finished ✓" : "In Flight"}
                              </span>
                            </div>
                            <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  t.progress === 100 ? "bg-emerald-500" : "bg-blue-600"
                                }`}
                                style={{ width: `${t.progress}%` }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${
                              t.priority === "URGENT"
                                ? "bg-red-50 text-red-700 border border-red-200"
                                : t.priority === "HIGH"
                                ? "bg-amber-50 text-amber-700 border border-amber-200"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {t.priority}
                          </span>
                        </td>

                        <td className="px-4 py-4 font-mono text-[11px] font-semibold text-slate-700">
                          {t.dueAt}
                        </td>

                        <td className="px-4 py-4">
                          <span
                            className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold ${
                              t.status === "COMPLETED"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : t.status === "IN_PROGRESS"
                                ? "bg-blue-50 text-blue-700 border border-blue-200"
                                : "bg-slate-100 text-slate-600"
                            }`}
                          >
                            {t.status === "COMPLETED" ? "Completed" : t.status === "IN_PROGRESS" ? "In Progress" : "Pending"}
                          </span>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleOpenInspector(t)}
                              className="h-8 px-2.5 rounded-lg text-[11px] font-bold border-slate-200 hover:bg-blue-50 hover:text-blue-700 cursor-pointer flex items-center gap-1"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>History &amp; Notes</span>
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteTask(t)}
                              className="h-8 px-2 rounded-lg text-rose-600 border-rose-200 hover:bg-rose-50 cursor-pointer"
                              title="Delete task"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            {filteredTasks.length > 0 && (
              <PaginationBar
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={filteredTasks.length}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                onPageSizeChange={setPageSize}
                pageSizeOptions={[5, 10, 25, 50]}
                itemLabel="tasks"
              />
            )}
          </CardContent>
        </Card>
          </>
        )}

        {/* Full-Page View: Assign New Task */}
        {createModalOpen && !inspectTask && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setCreateModalOpen(false)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#E52329]" />
                <span>Back to Project Tasks</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl w-full p-6 shadow-xs border border-slate-200 space-y-5">
              <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                <h3 className="text-lg font-black text-slate-900 tracking-tight flex items-center gap-2">
                  <Plus className="w-5 h-5 text-[#E52329]" />
                  <span>Assign New Task or Group Project</span>
                </h3>
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="w-8 h-8 rounded-full bg-slate-100 text-slate-500 hover:text-slate-800 flex items-center justify-center cursor-pointer text-sm font-bold"
                >
                  ✕
                </button>
              </div>

              {formError && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs font-semibold text-red-700 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{formError}</span>
                </div>
              )}

              <form onSubmit={handleCreateTask} className="space-y-4">
                {/* Assignment Type Selector */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Assignment Mode *
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setAssignmentType("INDIVIDUAL")}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        assignmentType === "INDIVIDUAL"
                          ? "border-blue-600 bg-blue-50/60 ring-2 ring-blue-500/20"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <User className="w-4 h-4 text-blue-600 mb-1" />
                      <p className="text-xs font-bold text-slate-900">Individual Student</p>
                      <p className="text-[10px] text-slate-500">Private to selected person only</p>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAssignmentType("GROUP")}
                      className={`p-3 rounded-xl border text-left cursor-pointer transition-all ${
                        assignmentType === "GROUP"
                          ? "border-purple-600 bg-purple-50/60 ring-2 ring-purple-500/20"
                          : "border-slate-200 hover:bg-slate-50"
                      }`}
                    >
                      <Users className="w-4 h-4 text-purple-600 mb-1" />
                      <p className="text-xs font-bold text-slate-900">Group Project / Team</p>
                      <p className="text-[10px] text-slate-500">Shared among group collaborators</p>
                    </button>
                  </div>
                </div>

                {/* Individual Student Dropdown */}
                {assignmentType === "INDIVIDUAL" ? (
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Assign to Student / Intern *
                    </label>
                    <select
                      value={selectedStudentEmail}
                      onChange={(e) => setSelectedStudentEmail(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium focus:ring-2 focus:ring-blue-500 cursor-pointer"
                    >
                      {students.map((s) => (
                        <option key={s.id} value={s.email}>
                          {s.name} ({s.email}) — {s.technology}
                        </option>
                      ))}
                    </select>
                    <p className="text-[10px] text-slate-400 mt-1">
                      Only this student and admins can view and update this task.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3 p-3 rounded-2xl bg-purple-50/50 border border-purple-200">
                    <div>
                      <label className="block text-xs font-bold text-purple-900 mb-1">
                        Group Project / Team Name *
                      </label>
                      <input
                        type="text"
                        value={groupName}
                        onChange={(e) => setGroupName(e.target.value)}
                        placeholder="e.g. AI & Full-Stack Capstone Team"
                        className="w-full px-3 py-2 text-xs rounded-xl border border-purple-300 bg-white focus:ring-2 focus:ring-purple-500 font-medium"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-bold text-purple-900 mb-1">
                        Select Group Collaborators ({selectedGroupEmails.length} Selected)
                      </label>
                      <div className="space-y-1.5 max-h-36 overflow-y-auto p-2 bg-white rounded-xl border border-purple-200">
                        {students.map((s) => (
                          <label
                            key={s.id}
                            className="flex items-center gap-2 p-1.5 rounded-lg hover:bg-purple-50/60 cursor-pointer text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={selectedGroupEmails.includes(s.email)}
                              onChange={() => toggleGroupMember(s.email)}
                              className="w-3.5 h-3.5 text-purple-600 rounded cursor-pointer"
                            />
                            <span className="font-bold text-slate-800">{s.name}</span>
                            <span className="text-[10px] text-slate-400 font-mono">({s.email})</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* Title */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Task Title *</label>
                  <input
                    type="text"
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Build User Dashboard & Deploy to Vercel"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium"
                  />
                </div>

                {/* Technology */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Technology / Domain</label>
                  <input
                    type="text"
                    value={technology}
                    onChange={(e) => setTechnology(e.target.value)}
                    placeholder="e.g. Next.js, Supabase, Python"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium"
                  />
                </div>

                {/* Description */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Description &amp; Requirements</label>
                  <textarea
                    rows={3}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Provide specific technical instructions and deliverables expected..."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium"
                  />
                </div>

                {/* Initial Note & Reference Links */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Initial Note / Instructions (Optional)</label>
                  <input
                    type="text"
                    value={initialNote}
                    onChange={(e) => setInitialNote(e.target.value)}
                    placeholder="e.g. Please submit demo login credentials and GitHub PR link when finished."
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Attach Reference Links (Figma, GitHub, Docs)</label>
                  <div className="flex gap-2">
                    <input
                      type="url"
                      value={refLinkInput}
                      onChange={(e) => setRefLinkInput(e.target.value)}
                      placeholder="https://..."
                      className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium"
                    />
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleAddCreateRefLink}
                      className="rounded-xl text-xs font-bold cursor-pointer"
                    >
                      + Add Link
                    </Button>
                  </div>
                  {referenceLinks.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 mt-2">
                      {referenceLinks.map((lnk) => (
                        <span
                          key={lnk}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-mono"
                        >
                          <span className="max-w-[220px] truncate">{lnk}</span>
                          <button
                            type="button"
                            onClick={() => setReferenceLinks((p) => p.filter((x) => x !== lnk))}
                            className="text-blue-500 hover:text-red-600 cursor-pointer"
                          >
                            ✕
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Due Date & Priority */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Due Date *</label>
                    <input
                      type="date"
                      required
                      value={dueAt}
                      onChange={(e) => setDueAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium cursor-pointer"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Priority</label>
                    <select
                      value={priority}
                      onChange={(e) => setPriority(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium cursor-pointer"
                    >
                      <option value="LOW">Low</option>
                      <option value="MEDIUM">Medium</option>
                      <option value="HIGH">High</option>
                      <option value="URGENT">Urgent</option>
                    </select>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setCreateModalOpen(false)}
                    className="text-xs px-4 rounded-xl cursor-pointer"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="bg-[#E52329] hover:bg-[#C41C22] text-white font-bold text-xs px-5 rounded-xl cursor-pointer"
                  >
                    {isSubmitting ? "Assigning..." : "Assign Task →"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Full-Page View: Inspect Task History, Student Deliverables/Credentials, Links & Admin Reply Notes */}
        {inspectTask && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setInspectTask(null)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#0F4C81]" />
                <span>Back to Project Tasks</span>
              </button>
            </div>

            <div className="bg-white rounded-2xl w-full p-6 shadow-xs border border-slate-200 space-y-5">
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                        inspectTask.isGroupTask
                          ? "bg-purple-50 text-purple-700 border-purple-200"
                          : "bg-blue-50 text-blue-700 border-blue-200"
                      }`}
                    >
                      {inspectTask.isGroupTask ? <Users className="w-3 h-3" /> : <User className="w-3 h-3" />}
                      {inspectTask.isGroupTask ? `Group: ${inspectTask.groupName}` : `Private: ${inspectTask.assignedToName}`}
                    </span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                      {inspectTask.progress}% • {inspectTask.status}
                    </span>
                  </div>
                  <h3 className="text-xl font-black text-slate-900 mt-2">{inspectTask.title}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tech: {inspectTask.technology} • Due: {inspectTask.dueAt}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setInspectTask(null)}
                  className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Description & Group Members */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-700 space-y-2">
                <p className="leading-relaxed">{inspectTask.description}</p>
                {inspectTask.isGroupTask && Array.isArray(inspectTask.groupMembers) && (
                  <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center gap-1.5">
                    <span className="text-[10px] font-bold uppercase text-slate-500 mr-1">Group Members:</span>
                    {inspectTask.groupMembers.map((m) => (
                      <span key={m} className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-mono text-slate-700">
                        {studentNameForEmail(m)} ({m})
                      </span>
                    ))}
                  </div>
                )}
                {inspectTask.referenceLinks && inspectTask.referenceLinks.length > 0 && (
                  <div className="pt-2 border-t border-slate-200 space-y-1">
                    <span className="text-[10px] font-bold uppercase text-slate-500 block">Admin Reference Links:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {inspectTask.referenceLinks.map((lnk) => (
                        <a
                          key={lnk}
                          href={lnk}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 border border-blue-200 text-[11px] font-semibold hover:underline"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="max-w-[260px] truncate">{lnk}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Student Deliverables, Credentials & Pasted Links */}
              <div className="p-4 rounded-2xl bg-emerald-50/70 border border-emerald-200 space-y-2.5 text-xs">
                <div className="flex items-center gap-1.5 font-bold text-emerald-900">
                  <KeyRound className="w-4 h-4 text-emerald-600" />
                  <span>Student Submission, Credentials &amp; Deliverable Links</span>
                </div>
                {inspectTask.submissionDetails || inspectTask.completionNotes ? (
                  <div className="space-y-1.5">
                    {inspectTask.submissionDetails && (
                      <pre className="p-2.5 rounded-xl bg-white border border-emerald-200 text-[11px] text-slate-800 whitespace-pre-wrap font-mono">
                        {inspectTask.submissionDetails}
                      </pre>
                    )}
                    {inspectTask.completionNotes && inspectTask.completionNotes !== inspectTask.submissionDetails && (
                      <p className="p-2.5 rounded-xl bg-white border border-emerald-200 text-[11px] text-slate-700">
                        {inspectTask.completionNotes}
                      </p>
                    )}
                  </div>
                ) : (
                  <p className="text-[11px] text-emerald-800/80">No completion notes or credentials submitted yet.</p>
                )}

                {inspectTask.deliverableLinks && inspectTask.deliverableLinks.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10px] font-bold uppercase text-emerald-800 block">Submitted Links:</span>
                    <div className="flex flex-wrap gap-1.5">
                      {inspectTask.deliverableLinks.map((lnk) => (
                        <a
                          key={lnk}
                          href={lnk}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white text-blue-700 border border-emerald-300 text-[11px] font-semibold hover:bg-blue-50"
                        >
                          <ExternalLink className="w-3 h-3" />
                          <span className="max-w-[280px] truncate">{lnk}</span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Chronological Task History & Updates Thread */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5" />
                  <span>Task History &amp; Notes Timeline ({inspectTask.history?.length || 0})</span>
                </h4>
                <div className="space-y-2 max-h-52 overflow-y-auto p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  {!inspectTask.history || inspectTask.history.length === 0 ? (
                    <p className="text-[11px] text-slate-400 text-center py-2">No history entries recorded yet.</p>
                  ) : (
                    inspectTask.history.map((h) => (
                      <div key={h.id} className="p-2.5 rounded-xl bg-white border border-slate-200 space-y-1 text-xs">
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
                            <span className="text-[10px] font-mono text-slate-400">{h.action}</span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-400">
                            {new Date(h.timestamp).toLocaleString()}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-700 whitespace-pre-wrap">{h.message}</p>
                        {h.links && h.links.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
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

              {/* Admin Send Note / Feedback / Status Update Form */}
              <form onSubmit={handleSendAdminUpdate} className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                    <MessageSquare className="w-3.5 h-3.5 text-blue-600" />
                    Send Admin Note / Feedback / Link to {inspectTask.isGroupTask ? "Group" : "Student"}
                  </span>
                  <select
                    value={replyStatus}
                    onChange={(e) => setReplyStatus(e.target.value as TaskItem["status"])}
                    className="px-2.5 py-1 text-[11px] font-bold rounded-lg border border-blue-300 bg-white"
                  >
                    <option value="PENDING">Pending</option>
                    <option value="IN_PROGRESS">In Progress</option>
                    <option value="COMPLETED">Completed</option>
                    <option value="OVERDUE">Overdue</option>
                  </select>
                </div>

                <textarea
                  rows={2}
                  value={replyNote}
                  onChange={(e) => setReplyNote(e.target.value)}
                  placeholder="Write feedback, credentials, review comments, or next steps for the student/group..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                />

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="url"
                    value={replyLinkInput}
                    onChange={(e) => setReplyLinkInput(e.target.value)}
                    placeholder="Optional reference link (https://...)"
                    className="flex-1 px-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-white"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={isSendingReply}
                    className="bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs px-4 rounded-xl cursor-pointer flex items-center gap-1.5"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {isSendingReply ? "Sending..." : "Send Note & Update"}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
