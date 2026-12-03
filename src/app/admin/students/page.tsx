"use client";

import React, { useState, useEffect } from "react";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import {
  Search,
  Eye,
  CheckCircle2,
  Download,
  CheckSquare,
  Square,
  UserX,
  Trash2,
  RefreshCw,
  Loader2,
  AlertTriangle,
} from "lucide-react";
import { PaginationBar } from "@/components/ui/pagination-bar";
import { Student360Modal } from "@/components/admin/student-360-modal";

interface StudentRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  college: string;
  university: string;
  technology: string;
  program: string;
  enrollmentId: string;
  complianceStatus: "VERIFIED" | "PENDING";
  attendancePct: number;
  tasksCompleted: string;
  status: "ACTIVE" | "PENDING_APPROVAL" | "COMPLETED" | "SUSPENDED";
  joinedDate: string;
}

export default function AdminStudentsPage() {
  const [students, setStudents] = useState<StudentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [studentToDelete, setStudentToDelete] = useState<StudentRecord | null>(null);
  const [bulkDeleteModalOpen, setBulkDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadStudents = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/students", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.students)) {
          setStudents(data.students);
        }
      }
    } catch (err) {
      console.error("Failed to fetch students:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStudents();
  }, []);

  const [search, setSearch] = useState("");
  const [filterTech, setFilterTech] = useState("ALL");
  const [filterStatus, setFilterStatus] = useState("ALL");
  const [selectedStudent, setSelectedStudent] = useState<StudentRecord | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actionNotice, setActionNotice] = useState<string | null>(null);

  const handleDeleteStudent = async (student: StudentRecord) => {
    setDeleting(true);
    try {
      const res = await fetch("/api/admin/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: student.id, email: student.email }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice(`Student "${student.name}" permanently deleted from database.`);
        setStudents((prev) => prev.filter((s) => s.id !== student.id && s.email !== student.email));
        setSelectedIds((prev) => prev.filter((id) => id !== student.id));
        if (selectedStudent?.id === student.id) {
          setSelectedStudent(null);
        }
      } else {
        setActionNotice(data.error || "Failed to delete student from database.");
      }
    } catch {
      setActionNotice("An unexpected error occurred while deleting student.");
    } finally {
      setDeleting(false);
      setStudentToDelete(null);
    }
  };

  const handleBulkDelete = async () => {
    setDeleting(true);
    try {
      const selectedStudents = students.filter((s) => selectedIds.includes(s.id));
      const res = await fetch("/api/admin/students", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ids: selectedIds,
          emails: selectedStudents.map((s) => s.email),
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setActionNotice(`Successfully deleted ${selectedIds.length} student account(s) from database.`);
        setStudents((prev) => prev.filter((s) => !selectedIds.includes(s.id)));
        setSelectedIds([]);
      } else {
        setActionNotice(data.error || "Failed to delete selected students.");
      }
    } catch {
      setActionNotice("An unexpected error occurred during bulk deletion.");
    } finally {
      setDeleting(false);
      setBulkDeleteModalOpen(false);
    }
  };

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterTech, filterStatus]);

  const filtered = students.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(search.toLowerCase()) ||
      s.email.toLowerCase().includes(search.toLowerCase()) ||
      s.college.toLowerCase().includes(search.toLowerCase()) ||
      s.university.toLowerCase().includes(search.toLowerCase());
    const matchesTech = filterTech === "ALL" || s.technology.includes(filterTech);
    const matchesStatus = filterStatus === "ALL" || s.status === filterStatus;
    return matchesSearch && matchesTech && matchesStatus;
  });

  const totalPages = Math.ceil(filtered.length / pageSize) || 1;
  const paginatedStudents = filtered.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const allFilteredSelected = filtered.length > 0 && filtered.every((s) => selectedIds.includes(s.id));

  const toggleSelectAll = () => {
    if (allFilteredSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((s) => s.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  // Section 64: Bulk Actions
  const handleBulkApprove = () => {
    setStudents((prev) =>
      prev.map((s) => (selectedIds.includes(s.id) ? { ...s, status: "ACTIVE" } : s))
    );
    setActionNotice(`Successfully approved ${selectedIds.length} student account(s).`);
    setSelectedIds([]);
  };

  const handleBulkSuspend = () => {
    setStudents((prev) =>
      prev.map((s) => (selectedIds.includes(s.id) ? { ...s, status: "SUSPENDED" } : s))
    );
    setActionNotice(`Marked ${selectedIds.length} student(s) as suspended.`);
    setSelectedIds([]);
  };

  // Section 62: Report Export (CSV)
  const handleExportCSV = (recordsToExport: StudentRecord[]) => {
    const headers = [
      "Student ID",
      "Full Name",
      "Email Address",
      "Phone",
      "College / Institute",
      "University",
      "Technology Track",
      "Enrolled Program",
      "Tasks Completed",
      "Account Status",
      "Joined Date",
    ];

    const rows = recordsToExport.map((s) => [
      s.id,
      `"${s.name}"`,
      `"${s.email}"`,
      `"${s.phone}"`,
      `"${s.college}"`,
      `"${s.university}"`,
      `"${s.technology}"`,
      `"${s.program}"`,
      `"${s.tasksCompleted}"`,
      s.status,
      s.joinedDate,
    ]);

    const csvContent =
      "data:text/csv;charset=utf-8,\uFEFF" +
      [headers.join(","), ...rows.map((e) => e.join(","))].join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute(
      "download",
      `interndesk_students_${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setActionNotice(`Exported ${recordsToExport.length} student record(s) to CSV.`);
  };

  // Export JSON
  const handleExportJSON = (recordsToExport: StudentRecord[]) => {
    const dataStr =
      "data:text/json;charset=utf-8," +
      encodeURIComponent(JSON.stringify(recordsToExport, null, 2));
    const downloadAnchor = document.createElement("a");
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute(
      "download",
      `interndesk_students_${new Date().toISOString().slice(0, 10)}.json`
    );
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();

    setActionNotice(`Exported ${recordsToExport.length} student record(s) to JSON.`);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <AdminTopbar title="Student Management" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Header (Section 28) */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Student Directory &amp; Complete 360° Profiles
            </h2>
            <p className="text-xs text-slate-500">
              Click any student to inspect all issued letters, certificates, emails sent, work reports, tasks history, and attendance.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={loading}
              className="text-xs font-semibold gap-1.5 cursor-pointer"
              onClick={loadStudents}
            >
              <RefreshCw className={`w-3.5 h-3.5 text-slate-600 ${loading ? "animate-spin" : ""}`} />
              <span>Refresh</span>
            </Button>
            <Button
              size="sm"
              variant="outline"
              className="text-xs font-semibold gap-1.5 cursor-pointer"
              onClick={() => handleExportCSV(filtered)}
            >
              <Download className="w-3.5 h-3.5 text-blue-600" />
              Export All CSV
            </Button>
            <span className="text-xs font-bold text-slate-700 bg-white px-3 py-1.5 rounded-xl border border-slate-200">
              {filtered.length} Students Listed
            </span>
          </div>
        </div>

        {/* Action Notice Toast */}
        {actionNotice && (
          <div className="p-3.5 rounded-xl bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-800 flex items-center justify-between animate-fade-in">
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-blue-600 shrink-0" />
              <span>{actionNotice}</span>
            </div>
            <button
              onClick={() => setActionNotice(null)}
              className="text-blue-500 hover:text-blue-800 text-xs font-bold"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Filters & Search Row (Section 28) */}
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              placeholder="Search by name, email, college, university..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600 transition-all"
            />
          </div>

          <div className="flex items-center gap-2 w-full sm:w-auto">
            <select
              value={filterTech}
              onChange={(e) => setFilterTech(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 outline-none"
            >
              <option value="ALL">All Technologies</option>
              <option value="Full Stack">Full Stack</option>
              <option value="Python">Python &amp; AI</option>
              <option value="Data Science">Data Science</option>
              <option value="Cloud">Cloud &amp; DevOps</option>
            </select>

            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="text-xs px-3 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 outline-none"
            >
              <option value="ALL">All Statuses</option>
              <option value="ACTIVE">Active</option>
              <option value="PENDING_APPROVAL">Pending Approval</option>
              <option value="COMPLETED">Completed</option>
              <option value="SUSPENDED">Suspended</option>
            </select>
          </div>
        </div>

        {/* Section 64: Bulk Actions Bar (renders when >= 1 student is selected) */}
        {selectedIds.length > 0 && (
          <div className="bg-gradient-to-r from-blue-900 to-indigo-900 text-white p-3 px-4 rounded-xl shadow-md flex flex-wrap items-center justify-between gap-3 animate-fade-in">
            <div className="flex items-center gap-2 text-xs font-medium">
              <span className="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center font-bold text-[10px]">
                {selectedIds.length}
              </span>
              <span>Selected for Bulk Management</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="outline"
                className="bg-emerald-600 hover:bg-emerald-500 text-white border-transparent text-xs h-7 px-2.5 gap-1"
                onClick={handleBulkApprove}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Approve ({selectedIds.length})
              </Button>

              <Button
                size="sm"
                variant="outline"
                className="bg-amber-600 hover:bg-amber-500 text-white border-transparent text-xs h-7 px-2.5 gap-1"
                onClick={handleBulkSuspend}
              >
                <UserX className="w-3.5 h-3.5" />
                Suspend ({selectedIds.length})
              </Button>

              <Button
                size="sm"
                variant="outline"
                className="bg-red-600 hover:bg-red-500 text-white border-transparent text-xs h-7 px-2.5 gap-1 font-bold cursor-pointer"
                onClick={() => setBulkDeleteModalOpen(true)}
              >
                <Trash2 className="w-3.5 h-3.5" />
                Delete Selected ({selectedIds.length})
              </Button>

              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs h-7 px-2.5 gap-1"
                onClick={() =>
                  handleExportCSV(students.filter((s) => selectedIds.includes(s.id)))
                }
              >
                <Download className="w-3.5 h-3.5" />
                Export CSV
              </Button>

              <Button
                size="sm"
                variant="outline"
                className="bg-white/10 hover:bg-white/20 text-white border-white/20 text-xs h-7 px-2.5 gap-1"
                onClick={() =>
                  handleExportJSON(students.filter((s) => selectedIds.includes(s.id)))
                }
              >
                Export JSON
              </Button>

              <button
                onClick={() => setSelectedIds([])}
                className="text-xs text-blue-200 hover:text-white underline ml-2"
              >
                Clear
              </button>
            </div>
          </div>
        )}

        {/* Section 28 & 64: Professional Student Table with Multi-Row Selection */}
        <Card className="border-slate-200 bg-white rounded-2xl shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase font-bold text-[10px] tracking-wider">
                <tr>
                  <th className="py-3 px-3 w-10 text-center">
                    <button
                      onClick={toggleSelectAll}
                      className="text-slate-400 hover:text-slate-700 transition-colors"
                      title={allFilteredSelected ? "Deselect All" : "Select All"}
                    >
                      {allFilteredSelected ? (
                        <CheckSquare className="w-4 h-4 text-blue-600" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>
                  </th>
                  <th className="py-3 px-3">Student</th>
                  <th className="py-3 px-3">College</th>
                  <th className="py-3 px-3">University</th>
                  <th className="py-3 px-3">Technology</th>
                  <th className="py-3 px-3">Program</th>
                  <th className="py-3 px-3 text-center">Tasks</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {loading ? (
                  <tr>
                    <td colSpan={9} className="py-14 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                        <span className="text-xs font-semibold text-slate-700">
                          Fetching live student directory from database...
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : filtered.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-14 text-center text-slate-500">
                      <div className="flex flex-col items-center justify-center gap-2">
                        <UserX className="w-8 h-8 text-slate-300" />
                        <span className="text-xs font-bold text-slate-800">No students found</span>
                        <span className="text-[11px] text-slate-400">
                          {search
                            ? "No registered students matched your search criteria."
                            : "New student registrations will appear here dynamically."}
                        </span>
                      </div>
                    </td>
                  </tr>
                ) : (
                  paginatedStudents.map((s) => {
                    const isChecked = selectedIds.includes(s.id);
                    return (
                      <tr
                        key={s.id}
                        onClick={() => setSelectedStudent(s)}
                        className={`hover:bg-blue-50/40 transition-colors cursor-pointer ${
                          isChecked ? "bg-blue-50/30" : ""
                        }`}
                        title={`Click to view full 360° profile for ${s.name}`}
                      >
                        <td
                          className="py-3.5 px-3 text-center"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            onClick={() => toggleSelectOne(s.id)}
                            className="text-slate-400 hover:text-slate-700 transition-colors cursor-pointer"
                          >
                            {isChecked ? (
                              <CheckSquare className="w-4 h-4 text-blue-600" />
                            ) : (
                              <Square className="w-4 h-4" />
                            )}
                          </button>
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="font-bold text-slate-900 hover:text-[#0F4C81] block">
                            {s.name}
                          </span>
                          <span className="text-[11px] text-slate-400 font-mono">{s.email}</span>
                        </td>
                        <td
                          className="py-3.5 px-3 text-slate-700 font-medium max-w-[160px] truncate"
                          title={s.college}
                        >
                          {s.college}
                        </td>
                        <td
                          className="py-3.5 px-3 text-slate-600 max-w-[150px] truncate"
                          title={s.university}
                        >
                          {s.university}
                        </td>
                        <td className="py-3.5 px-3">
                          <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                            {s.technology}
                          </span>
                        </td>
                        <td className="py-3.5 px-3 font-medium text-slate-800">{s.program}</td>
                        <td className="py-3.5 px-3 text-center font-mono text-slate-700 font-semibold">
                          {s.tasksCompleted}
                        </td>
                        <td className="py-3.5 px-3 text-center">
                          <StatusBadge status={s.status} />
                        </td>
                        <td
                          className="py-3.5 px-4 text-right"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <div className="flex items-center justify-end gap-1.5">
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs rounded-lg h-7 px-2.5 cursor-pointer font-semibold"
                              onClick={() => setSelectedStudent(s)}
                            >
                              <Eye className="w-3 h-3 mr-1" />
                              Full Profile
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-xs rounded-lg h-7 px-2 text-red-600 hover:text-white hover:bg-red-600 border-red-200 hover:border-red-600 transition-colors cursor-pointer"
                              title={`Delete student ${s.name}`}
                              onClick={() => setStudentToDelete(s)}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 25, 50]}
            itemLabel="students"
          />
        </Card>
      </main>

      {/* ADMIN COMPLETE 360 STUDENT PROFILE MODAL */}
      <Student360Modal
        student={selectedStudent}
        onClose={() => setSelectedStudent(null)}
        onRequestDelete={(st) => setStudentToDelete(st as StudentRecord)}
      />

      {/* SINGLE STUDENT DELETE CONFIRMATION MODAL */}
      {studentToDelete && (
        <Modal
          isOpen={!!studentToDelete}
          onClose={() => !deleting && setStudentToDelete(null)}
          title="Delete Student Record"
          description="Permanent removal from database"
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
              <div className="flex items-center gap-2 font-bold text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Confirm Permanent Removal</span>
              </div>
              <p>
                Are you sure you want to delete student{" "}
                <strong className="text-red-950 font-bold">{studentToDelete.name}</strong> (
                <span className="font-mono">{studentToDelete.email}</span>)?
              </p>
              <ul className="list-disc list-inside text-[11px] text-red-700 space-y-0.5 pt-1">
                <li>Student login account and credentials will be purged</li>
                <li>Live attendance punches and work session logs will be deleted</li>
                <li>Assigned tasks, reports, and activity submissions will be removed</li>
                <li>All issued credentials and offer letters will be archived</li>
              </ul>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                disabled={deleting}
                className="cursor-pointer text-xs"
                onClick={() => setStudentToDelete(null)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleting}
                className="bg-red-600 hover:bg-red-700 text-white font-bold gap-1.5 cursor-pointer text-xs shadow-md shadow-red-500/20"
                onClick={() => handleDeleteStudent(studentToDelete)}
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Confirm Delete</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {/* BULK DELETE CONFIRMATION MODAL */}
      {bulkDeleteModalOpen && (
        <Modal
          isOpen={bulkDeleteModalOpen}
          onClose={() => !deleting && setBulkDeleteModalOpen(false)}
          title="Bulk Delete Students"
          description="Permanent database cleanup"
          maxWidth="md"
        >
          <div className="space-y-4">
            <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-2">
              <div className="flex items-center gap-2 font-bold text-red-900">
                <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
                <span>Delete {selectedIds.length} Student Accounts</span>
              </div>
              <p>
                You are about to permanently delete{" "}
                <strong className="font-bold text-red-950">
                  {selectedIds.length} student account(s)
                </strong>{" "}
                from the Akash Technolabs database. All associated attendance records, shift timers, and task assignments will be permanently purged.
              </p>
              <p className="text-[11px] text-red-600 font-semibold">
                This action is immediate and cannot be undone.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                size="sm"
                variant="outline"
                disabled={deleting}
                className="cursor-pointer text-xs"
                onClick={() => setBulkDeleteModalOpen(false)}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={deleting}
                className="bg-red-600 hover:bg-red-700 text-white font-bold gap-1.5 cursor-pointer text-xs shadow-md shadow-red-500/20"
                onClick={handleBulkDelete}
              >
                {deleting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete {selectedIds.length} Students</span>
                  </>
                )}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
