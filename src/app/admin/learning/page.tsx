"use client";

import React, { useState, useEffect, useMemo } from "react";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Upload,
  Folder,
  FileText,
  Presentation,
  BookOpen,
  Video,
  Link2,
  Trash2,
  Download,
  Eye,
  X,
  Plus,
  Search,
  CheckCircle2,
  AlertCircle,
  Loader2,
  FileUp,
  ArrowLeft,
} from "lucide-react";
import { PaginationBar } from "@/components/ui/pagination-bar";

interface SubjectTrack {
  id: string;
  name: string;
  category: string;
  categoryLabel: string;
  technology: string;
}

interface StudyMaterial {
  id: string;
  title: string;
  description: string;
  notesContent?: string;
  subjectId: string;
  subjectName: string;
  category: string;
  format: "PDF" | "PPT" | "DOC" | "NOTES" | "VIDEO" | "LINK";
  fileName?: string;
  fileSizeBytes?: number;
  sizeLabel: string;
  mimeType?: string;
  externalUrl?: string;
  uploadedBy: string;
  createdAt: string;
}

const CATEGORIES = [
  { id: "ALL", label: "All Tracks" },
  { id: "WEB", label: "Web Development" },
  { id: "PYTHON", label: "Python" },
  { id: "AI", label: "AI" },
  { id: "ML", label: "Machine Learning" },
  { id: "DATA", label: "Data Science" },
  { id: "CLOUD", label: "Cloud" },
  { id: "DB", label: "Database" },
  { id: "OTHER", label: "Other" },
];

export default function AdminLearningPage() {
  const [subjects, setSubjects] = useState<SubjectTrack[]>([]);
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);

  const [selectedSubjectFilter, setSelectedSubjectFilter] = useState<string>("ALL");
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Upload / Add Notes Modal State
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [uploadMode, setUploadMode] = useState<"FILE" | "NOTES" | "LINK">("FILE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [notesContent, setNotesContent] = useState("");
  const [subjectId, setSubjectId] = useState("sub1");
  const [category, setCategory] = useState("WEB");
  const [format, setFormat] = useState<"PDF" | "PPT" | "DOC" | "NOTES" | "VIDEO" | "LINK">("PDF");
  const [externalUrl, setExternalUrl] = useState("");
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Preview Modal State
  const [previewMaterial, setPreviewMaterial] = useState<StudyMaterial | null>(null);

  const fetchMaterials = async () => {
    try {
      const res = await fetch("/api/learning/materials");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.subjects)) setSubjects(data.subjects);
        if (Array.isArray(data.materials)) setMaterials(data.materials);
      }
    } catch (err) {
      console.error("Failed to fetch study materials:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMaterials();
  }, []);

  useEffect(() => {
    setCurrentPage(1);
  }, [selectedSubjectFilter, selectedCategoryFilter, searchQuery]);

  const handleOpenUploadForSubject = (sub?: SubjectTrack) => {
    setUploadError(null);
    setTitle("");
    setDescription("");
    setNotesContent("");
    setExternalUrl("");
    setSelectedFile(null);
    if (sub) {
      setSubjectId(sub.id);
      setCategory(sub.category);
    }
    setUploadMode("FILE");
    setFormat("PDF");
    setIsUploadModalOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    setUploadError(null);
    if (file) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith(".pdf")) setFormat("PDF");
      else if (lower.endsWith(".ppt") || lower.endsWith(".pptx") || lower.endsWith(".key")) setFormat("PPT");
      else if (lower.endsWith(".doc") || lower.endsWith(".docx")) setFormat("DOC");
      else if (lower.endsWith(".mp4") || lower.endsWith(".webm")) setFormat("VIDEO");
      else setFormat("NOTES");

      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim());
      }
    }
  };

  const handleSubjectSelectChange = (newSubId: string) => {
    setSubjectId(newSubId);
    const sub = subjects.find((s) => s.id === newSubId);
    if (sub) {
      setCategory(sub.category);
    }
  };

  const handleSubmitUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setUploadError(null);

    if (!title.trim()) {
      setUploadError("Please enter a material title.");
      return;
    }

    if (uploadMode === "FILE" && !selectedFile && !notesContent.trim()) {
      setUploadError("Please choose a PPT, PDF, DOC, or text/markdown file to upload.");
      return;
    }
    if (uploadMode === "NOTES" && !notesContent.trim()) {
      setUploadError("Please enter written study notes content.");
      return;
    }
    if (uploadMode === "LINK" && !externalUrl.trim()) {
      setUploadError("Please enter a valid video or resource URL.");
      return;
    }

    setIsSubmitting(true);
    try {
      let res: Response;
      if (uploadMode === "FILE" && selectedFile) {
        const fd = new FormData();
        fd.append("title", title.trim());
        fd.append("description", description.trim());
        fd.append("notesContent", notesContent.trim());
        fd.append("subjectId", subjectId);
        fd.append("category", category);
        fd.append("format", format);
        fd.append("file", selectedFile);

        res = await fetch("/api/learning/materials", {
          method: "POST",
          body: fd,
        });
      } else {
        res = await fetch("/api/learning/materials", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            notesContent: uploadMode === "NOTES" ? notesContent.trim() : "",
            subjectId,
            category,
            format: uploadMode === "NOTES" ? "NOTES" : format === "VIDEO" ? "VIDEO" : "LINK",
            externalUrl: uploadMode === "LINK" ? externalUrl.trim() : "",
          }),
        });
      }

      const data = await res.json();
      if (res.ok && data.success && data.material) {
        setMaterials((prev) => [data.material, ...prev]);
        setIsUploadModalOpen(false);
        setToastMessage(data.message || "Study material published successfully.");
        setTimeout(() => setToastMessage(null), 4000);
      } else {
        setUploadError(data.error || "Failed to upload study material.");
      }
    } catch {
      setUploadError("Network error while uploading study material.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteMaterial = async (mat: StudyMaterial) => {
    if (!confirm(`Delete "${mat.title}" from Curriculum Resource Library?`)) return;
    try {
      const res = await fetch(`/api/learning/materials?id=${encodeURIComponent(mat.id)}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setMaterials((prev) => prev.filter((m) => m.id !== mat.id));
        setToastMessage(`Removed "${mat.title}".`);
        setTimeout(() => setToastMessage(null), 3500);
      } else {
        alert(data.error || "Could not delete study material.");
      }
    } catch {
      alert("Network error while deleting study material.");
    }
  };

  const filteredMaterials = useMemo(() => {
    return materials.filter((m) => {
      const matchesSub = selectedSubjectFilter === "ALL" || m.subjectId === selectedSubjectFilter;
      const matchesCat = selectedCategoryFilter === "ALL" || m.category === selectedCategoryFilter;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        (m.fileName || "").toLowerCase().includes(q) ||
        m.subjectName.toLowerCase().includes(q);
      return matchesSub && matchesCat && matchesSearch;
    });
  }, [materials, selectedSubjectFilter, selectedCategoryFilter, searchQuery]);

  const totalPages = Math.ceil(filteredMaterials.length / pageSize) || 1;
  const paginatedMaterials = filteredMaterials.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  const renderFormatIcon = (fmt: StudyMaterial["format"]) => {
    if (fmt === "PPT") return <Presentation className="w-4 h-4 text-orange-600" />;
    if (fmt === "VIDEO") return <Video className="w-4 h-4 text-rose-600" />;
    if (fmt === "LINK") return <Link2 className="w-4 h-4 text-amber-600" />;
    if (fmt === "NOTES") return <BookOpen className="w-4 h-4 text-emerald-600" />;
    return <FileText className="w-4 h-4 text-blue-600" />;
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <AdminTopbar title="Subjects & Study Materials" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {!isUploadModalOpen && !previewMaterial && (
          <>
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Curriculum, Notes &amp; Material Allocation
            </h2>
            <p className="text-xs text-slate-500">
              Upload PPT slides, PDF guides, DOCX handouts, or write study notes shared live with student cohorts.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                handleOpenUploadForSubject();
                setUploadMode("NOTES");
                setFormat("NOTES");
              }}
              className="rounded-xl text-xs font-bold border-slate-300 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 mr-1.5" />
              Add Written Notes
            </Button>
            <Button
              size="sm"
              onClick={() => handleOpenUploadForSubject()}
              className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs cursor-pointer shadow-xs"
            >
              <Upload className="w-4 h-4 mr-1.5" />
              Upload PPT / PDF / Files
            </Button>
          </div>
        </div>

        {toastMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2 shadow-2xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{toastMessage}</span>
          </div>
        )}

        {/* Subject Track Cards with live material counts */}
        <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
          {subjects.map((sub) => {
            const count = materials.filter((m) => m.subjectId === sub.id).length;
            const isActive = selectedSubjectFilter === sub.id;
            return (
              <Card
                key={sub.id}
                className={`shadow-2xs flex flex-col justify-between transition-all rounded-2xl ${
                  isActive ? "border-blue-500 ring-2 ring-blue-100 bg-blue-50/20" : "border-slate-200/90"
                }`}
              >
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
                      <Folder className="w-4 h-4" />
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                      {sub.categoryLabel}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 leading-snug line-clamp-2">
                      {sub.name}
                    </h3>
                    <p className="text-[11px] text-slate-500 mt-1">Tech: {sub.technology}</p>
                  </div>

                  <div className="pt-2.5 border-t border-slate-100 flex items-center justify-between text-xs text-slate-600">
                    <span className="font-semibold">{count} {count === 1 ? "Resource" : "Resources"}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedSubjectFilter(isActive ? "ALL" : sub.id)
                      }
                      className="text-blue-600 font-bold hover:underline cursor-pointer"
                    >
                      {isActive ? "Show All" : "Manage Files →"}
                    </button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>

        {/* Study Materials & Notes Repository */}
        <Card className="border-slate-200/90 shadow-2xs rounded-2xl overflow-hidden bg-white">
          <div className="p-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="relative w-full sm:w-80">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5 pointer-events-none" />
              <input
                type="text"
                placeholder="Search notes, PPT, PDF, or track..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {CATEGORIES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCategoryFilter(c.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition-colors cursor-pointer ${
                    selectedCategoryFilter === c.id
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <CardContent className="p-0 overflow-x-auto">
            {loading ? (
              <div className="p-10 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
                <span>Loading curriculum materials...</span>
              </div>
            ) : (
              <table className="w-full text-left text-xs text-slate-600">
                <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                  <tr>
                    <th className="px-6 py-3 font-bold">Material / File</th>
                    <th className="px-4 py-3 font-bold">Subject Track</th>
                    <th className="px-4 py-3 font-bold">Format &amp; Size</th>
                    <th className="px-4 py-3 font-bold">Uploaded</th>
                    <th className="px-6 py-3 font-bold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 font-medium">
                  {paginatedMaterials.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-6 py-10 text-center text-slate-400">
                        No study materials match your filter. Click &quot;Upload PPT / PDF / Files&quot; above to add notes or slides.
                      </td>
                    </tr>
                  ) : (
                    paginatedMaterials.map((mat) => (
                      <tr key={mat.id} className="hover:bg-slate-50/60 transition-colors">
                        <td className="px-6 py-3.5">
                          <div className="flex items-start gap-2.5">
                            <div className="p-2 rounded-lg bg-slate-100 shrink-0 mt-0.5">
                              {renderFormatIcon(mat.format)}
                            </div>
                            <div>
                              <span className="font-bold text-slate-900 block">{mat.title}</span>
                              <span className="text-[11px] text-slate-500 line-clamp-1 max-w-md block">
                                {mat.fileName ? `${mat.fileName} — ` : ""}
                                {mat.description}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="font-semibold text-slate-800 block">{mat.subjectName}</span>
                          <span className="text-[10px] font-bold uppercase text-blue-600">{mat.category}</span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-[10px] font-bold uppercase">
                            {mat.format}
                          </span>
                          <span className="text-[10px] text-slate-500 block mt-0.5">{mat.sizeLabel}</span>
                        </td>
                        <td className="px-4 py-3.5 text-[11px] text-slate-500">
                          <span className="block font-medium text-slate-700">{mat.uploadedBy}</span>
                          <span className="font-mono text-[10px]">
                            {new Date(mat.createdAt).toLocaleDateString()}
                          </span>
                        </td>
                        <td className="px-6 py-3.5 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {(mat.notesContent || mat.format === "PDF") && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => setPreviewMaterial(mat)}
                                className="h-8 px-2.5 text-xs font-bold rounded-lg cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 mr-1 text-blue-600" />
                                Preview
                              </Button>
                            )}
                            {mat.externalUrl ? (
                              <a
                                href={mat.externalUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center h-8 px-2.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                              >
                                <Link2 className="w-3.5 h-3.5 mr-1" />
                                Open
                              </a>
                            ) : (
                              <a
                                href={`/api/learning/materials/${encodeURIComponent(mat.id)}/download`}
                                className="inline-flex items-center h-8 px-2.5 text-xs font-bold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
                              >
                                <Download className="w-3.5 h-3.5 mr-1" />
                                Download
                              </a>
                            )}
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleDeleteMaterial(mat)}
                              className="h-8 px-2 text-xs rounded-lg text-rose-600 hover:bg-rose-50 border-rose-200 cursor-pointer"
                              title="Delete material"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            <PaginationBar
              currentPage={currentPage}
              totalPages={totalPages}
              totalItems={filteredMaterials.length}
              pageSize={pageSize}
              onPageChange={setCurrentPage}
              onPageSizeChange={setPageSize}
              pageSizeOptions={[5, 10, 25, 50]}
              itemLabel="materials"
            />
          </CardContent>
        </Card>
          </>
        )}

      {/* FULL-PAGE UPLOAD STUDY MATERIAL / NOTES VIEW */}
      {isUploadModalOpen && !previewMaterial && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsUploadModalOpen(false)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-blue-600" />
              <span>Back to Subjects &amp; Materials</span>
            </button>
          </div>
          <div className="bg-white rounded-2xl w-full p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center shrink-0">
                  <FileUp className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-slate-900">Upload Study Material &amp; Notes</h3>
                  <p className="text-xs text-slate-500">PPT, PPTX, PDF, DOC, DOCX, Markdown Notes &amp; Links</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: "FILE", label: "Upload File (PPT/PDF)" },
                { id: "NOTES", label: "Write Notes" },
                { id: "LINK", label: "Video / Link" },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setUploadMode(m.id as "FILE" | "NOTES" | "LINK");
                    if (m.id === "NOTES") setFormat("NOTES");
                    else if (m.id === "LINK") setFormat("LINK");
                  }}
                  className={`py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    uploadMode === m.id
                      ? "bg-blue-600 text-white border-blue-700 shadow-xs"
                      : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            {uploadError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{uploadError}</span>
              </div>
            )}

            <form onSubmit={handleSubmitUpload} className="space-y-3.5">
              {uploadMode === "FILE" && (
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Select File (.pdf, .ppt, .pptx, .doc, .docx, .md, .txt, .xlsx, .zip) *
                  </label>
                  <label className="flex flex-col items-center justify-center p-4 rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 hover:bg-blue-50 transition-colors cursor-pointer text-center">
                    <Upload className="w-6 h-6 text-blue-600 mb-1.5" />
                    <span className="text-xs font-bold text-slate-800">
                      {selectedFile ? selectedFile.name : "Click to browse PPT, PDF, DOCX, or Notes file"}
                    </span>
                    <span className="text-[10px] text-slate-500 mt-0.5">
                      {selectedFile
                        ? `${(selectedFile.size / 1024).toFixed(1)} KB • Ready to upload`
                        : "Maximum file size: 20 MB"}
                    </span>
                    <input
                      type="file"
                      accept=".pdf,.ppt,.pptx,.key,.odp,.doc,.docx,.txt,.md,.csv,.xlsx,.xls,.zip,.png,.jpg,.jpeg,.mp4,.webm"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                  </label>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Week 3: Neural Networks Lecture Slides"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Subject Track
                  </label>
                  <select
                    value={subjectId}
                    onChange={(e) => handleSubjectSelectChange(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {subjects.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                  >
                    {CATEGORIES.filter((c) => c.id !== "ALL").map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {uploadMode === "LINK" && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Resource / Video URL *
                    </label>
                    <input
                      type="url"
                      required
                      value={externalUrl}
                      onChange={(e) => setExternalUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-bold text-slate-700 block mb-1">
                      Type
                    </label>
                    <select
                      value={format}
                      onChange={(e) => setFormat(e.target.value as any)}
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="LINK">External Link</option>
                      <option value="VIDEO">Video Link</option>
                    </select>
                  </div>
                </div>
              )}

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Short Summary / Description
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Brief summary of topics covered in these notes or slides..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  {uploadMode === "NOTES" ? "Notes Content (Markdown / Text) *" : "Additional Study Notes (Optional)"}
                </label>
                <textarea
                  rows={uploadMode === "NOTES" ? 6 : 3}
                  value={notesContent}
                  onChange={(e) => setNotesContent(e.target.value)}
                  placeholder="Paste key takeaways, bullet points, or code snippets for students..."
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-blue-500 font-mono"
                />
              </div>

              <div className="pt-2 flex items-center justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setIsUploadModalOpen(false)}
                  className="rounded-xl text-xs font-semibold cursor-pointer"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isSubmitting}
                  className="bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl text-xs px-5 cursor-pointer"
                >
                  {isSubmitting ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                      Uploading...
                    </>
                  ) : (
                    <>
                      <Upload className="w-3.5 h-3.5 mr-1.5" />
                      Publish Material
                    </>
                  )}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FULL-PAGE PREVIEW NOTES / MATERIAL VIEW */}
      {previewMaterial && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setPreviewMaterial(null)}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 shadow-2xs cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-blue-600" />
              <span>Back to Subjects &amp; Materials</span>
            </button>
          </div>
          <div className="bg-white rounded-2xl w-full p-6 shadow-xs border border-slate-200 space-y-4">
            <div className="flex items-start justify-between border-b border-slate-100 pb-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  {previewMaterial.format} • {previewMaterial.subjectName}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1.5">{previewMaterial.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{previewMaterial.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewMaterial(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {previewMaterial.notesContent ? (
              <pre className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-[55vh] overflow-y-auto">
                {previewMaterial.notesContent}
              </pre>
            ) : (
              <div className="p-6 rounded-2xl bg-slate-50 border border-slate-200 text-center space-y-2">
                <p className="text-xs text-slate-600">
                  Attached file: <strong>{previewMaterial.fileName || previewMaterial.title}</strong> ({previewMaterial.sizeLabel})
                </p>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPreviewMaterial(null)}
                className="rounded-xl text-xs font-semibold cursor-pointer"
              >
                Back
              </Button>
              <a
                href={`/api/learning/materials/${encodeURIComponent(previewMaterial.id)}/download`}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download File
              </a>
            </div>
          </div>
        </div>
      )}
      </main>
    </div>
  );
}
