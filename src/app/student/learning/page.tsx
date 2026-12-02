"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { StudentTopbar } from "@/components/student/topbar";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  BookOpen,
  FileText,
  Video,
  Link2,
  Presentation,
  ArrowRight,
  CheckCircle2,
  Download,
  ExternalLink,
  Sparkles,
  Search,
  Eye,
  X,
  Loader2,
} from "lucide-react";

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
  sizeLabel: string;
  externalUrl?: string;
  uploadedBy: string;
  createdAt: string;
}

export default function StudentLearningCenterPage() {
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [materials, setMaterials] = useState<StudyMaterial[]>([]);
  const [loading, setLoading] = useState(true);
  const [readingMaterial, setReadingMaterial] = useState<StudyMaterial | null>(null);

  const categories = [
    { id: "ALL", label: "All" },
    { id: "WEB", label: "Web Development" },
    { id: "PYTHON", label: "Python" },
    { id: "AI", label: "AI" },
    { id: "ML", label: "Machine Learning" },
    { id: "DATA", label: "Data Science" },
    { id: "CLOUD", label: "Cloud" },
    { id: "DB", label: "Database" },
    { id: "OTHER", label: "Other" },
  ];

  useEffect(() => {
    let active = true;
    fetch("/api/learning/materials")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (active && Array.isArray(data.materials)) {
          setMaterials(data.materials);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    return materials.filter((m) => {
      const matchesCategory = selectedCategory === "ALL" || m.category === selectedCategory;
      const q = searchQuery.toLowerCase();
      const matchesSearch =
        !q ||
        m.title.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.subjectName.toLowerCase().includes(q) ||
        (m.fileName || "").toLowerCase().includes(q);
      return matchesCategory && matchesSearch;
    });
  }, [materials, selectedCategory, searchQuery]);

  const renderFormatIcon = (fmt: StudyMaterial["format"]) => {
    if (fmt === "PPT") return <Presentation className="w-5 h-5 text-orange-600" />;
    if (fmt === "VIDEO") return <Video className="w-5 h-5 text-rose-600" />;
    if (fmt === "LINK") return <Link2 className="w-5 h-5 text-amber-600" />;
    if (fmt === "NOTES") return <BookOpen className="w-5 h-5 text-emerald-600" />;
    if (fmt === "DOC") return <BookOpen className="w-5 h-5 text-indigo-600" />;
    return <FileText className="w-5 h-5 text-blue-600" />;
  };

  const handleOpenOrDownload = (mat: StudyMaterial) => {
    if (mat.externalUrl) {
      window.open(mat.externalUrl, "_blank", "noopener,noreferrer");
      return;
    }
    window.location.href = `/api/learning/materials/${encodeURIComponent(mat.id)}/download`;
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50">
      <StudentTopbar title="Learning Center" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        {/* Banner */}
        <div className="bg-gradient-to-r from-[#0B192C] via-[#16273e] to-[#07111E] rounded-2xl p-6 sm:p-8 text-white flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shadow-sm border border-slate-800">
          <div className="space-y-1.5 max-w-xl">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 text-white text-xs font-semibold backdrop-blur-xs">
              <Sparkles className="w-3.5 h-3.5 text-[#E52329]" />
              <span>Program Study Materials</span>
            </span>
            <h2 className="text-2xl sm:text-3xl font-black tracking-tight">
              Curriculum Resource Library
            </h2>
            <p className="text-xs sm:text-sm text-blue-100">
              Study notes, PPT lecture decks, PDF guides, and reference materials published live by Akash Technolabs instructors.
            </p>
          </div>
          <Link href="/student/assessments">
            <Button className="bg-white text-blue-950 hover:bg-blue-50 font-bold rounded-xl shadow-xs text-xs px-5 cursor-pointer">
              Take MCQ Assessments
              <ArrowRight className="w-3.5 h-3.5 ml-1.5 text-blue-700" />
            </Button>
          </Link>
        </div>

        {/* Search & Category Filter */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-white p-3.5 rounded-xl border border-slate-200 shadow-2xs">
            <div className="relative w-full sm:w-80">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search notes, PPT, PDF, or topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 outline-none focus:ring-2 focus:ring-blue-100 focus:border-blue-600"
              />
            </div>
            <span className="text-xs text-slate-500 font-semibold">
              Showing {filtered.length} Allocated Resources
            </span>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {categories.map((c) => (
              <button
                key={c.id}
                onClick={() => setSelectedCategory(c.id)}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer ${
                  selectedCategory === c.id
                    ? "bg-[#E52329] text-white shadow-xs font-bold"
                    : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>

        {/* Materials Grid */}
        {loading ? (
          <div className="p-12 text-center text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            <span>Loading study materials &amp; notes...</span>
          </div>
        ) : filtered.length === 0 ? (
          <Card className="p-10 text-center rounded-2xl border-dashed border-slate-200 bg-white">
            <BookOpen className="w-8 h-8 text-slate-400 mx-auto mb-2" />
            <p className="text-sm font-bold text-slate-800">No study resources found</p>
            <p className="text-xs text-slate-500 mt-1">
              Try changing your category filter or search keywords.
            </p>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filtered.map((mat) => (
              <Card
                key={mat.id}
                className="border-slate-200/90 shadow-2xs hover:border-blue-300 transition-all duration-200 rounded-2xl bg-white p-5 flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="w-9 h-9 rounded-xl bg-slate-50 border border-slate-100 flex items-center justify-center">
                      {renderFormatIcon(mat.format)}
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-700">
                      {mat.format}
                    </span>
                  </div>

                  <div>
                    <h4 className="text-sm font-bold text-slate-900 line-clamp-1">{mat.title}</h4>
                    <span className="text-[11px] text-slate-400 font-medium block">
                      {mat.sizeLabel} • {mat.subjectName}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed">
                    {mat.description}
                  </p>
                </div>

                <div className="pt-4 mt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">Allocated</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    {mat.notesContent && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-xs rounded-lg h-8 px-2.5 border-slate-200 hover:bg-slate-50 cursor-pointer"
                        onClick={() => setReadingMaterial(mat)}
                      >
                        <Eye className="w-3 h-3 mr-1" />
                        Read
                      </Button>
                    )}

                    <Button
                      size="sm"
                      variant="outline"
                      className="text-xs rounded-lg h-8 px-3 border-slate-200 hover:bg-blue-50 hover:text-blue-600 cursor-pointer"
                      onClick={() => handleOpenOrDownload(mat)}
                    >
                      {mat.externalUrl ? (
                        <>
                          {mat.format === "VIDEO" ? "Watch Video" : "Open Link"}{" "}
                          <ExternalLink className="w-3 h-3 ml-1" />
                        </>
                      ) : (
                        <>
                          Download <Download className="w-3 h-3 ml-1" />
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </main>

      {/* Notes Reader Modal */}
      {readingMaterial && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-8">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  {readingMaterial.format} • {readingMaterial.subjectName}
                </span>
                <h3 className="text-lg font-black text-slate-900 mt-1.5">{readingMaterial.title}</h3>
                <p className="text-xs text-slate-500 mt-0.5">{readingMaterial.description}</p>
              </div>
              <button
                type="button"
                onClick={() => setReadingMaterial(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <pre className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed max-h-[55vh] overflow-y-auto">
              {readingMaterial.notesContent}
            </pre>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setReadingMaterial(null)}
                className="rounded-xl text-xs font-semibold cursor-pointer"
              >
                Close
              </Button>
              <a
                href={`/api/learning/materials/${encodeURIComponent(readingMaterial.id)}/download`}
                className="inline-flex items-center px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                <Download className="w-3.5 h-3.5 mr-1.5" />
                Download Copy
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
