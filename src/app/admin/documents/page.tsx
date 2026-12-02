"use client";

import React, { useState, useEffect } from "react";
import { AdminTopbar } from "@/components/admin/topbar";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  CheckCircle2,
  Eye,
  FileText,
  Plus,
  Search,
  Sparkles,
  Download,
  Clock,
  X,
  AlertTriangle,
  ShieldCheck,
  Edit3,
  Trash2,
  FileUp,
  FileSpreadsheet,
  Mail,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { EmailDeliveryRecord } from "@/lib/documents/email-delivery-store";
import { DocumentStudioModal } from "@/components/documents/document-studio-modal";
import { LetterGenerateModal } from "@/components/admin/letter-generate-modal";
import { BulkLetterModal } from "@/components/admin/bulk-letter-modal";
import { IssuedDocument, DocumentType } from "@/types/multitenant";
import {
  downloadAkashOfferLetterPdf,
  isFemaleCandidate,
  deriveTrackTechnology,
} from "@/lib/documents/akash-pdf-generator";
import {
  generateLetterContent,
  LETTER_TEMPLATES,
  LetterTemplateKey,
  UNIVERSITY_PRESETS,
} from "@/lib/documents/letter-templates";
import { PaginationBar } from "@/components/ui/pagination-bar";

export default function AdminDocumentsPage() {
  const [documents, setDocuments] = useState<any[]>(() => {
    if (typeof window !== "undefined") {
      try {
        const cached = localStorage.getItem("admin_documents_cache");
        if (cached) {
          const parsed = JSON.parse(cached);
          if (Array.isArray(parsed) && parsed.length > 0) return parsed;
        }
      } catch {}
    }
    return [];
  });

  const [filterType, setFilterType] = useState<
    "ALL" | "PENDING" | "OFFER_LETTER" | "INTERNSHIP_CERTIFICATE" | "EMAIL_HISTORY"
  >("ALL");
  const [emailLogs, setEmailLogs] = useState<EmailDeliveryRecord[]>([]);
  const [isLoadingEmailLogs, setIsLoadingEmailLogs] = useState(false);
  const [emailStatusFilter, setEmailStatusFilter] = useState<"ALL" | "DELIVERED" | "FAILED" | "MISSING_EMAIL">("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudioDoc, setSelectedStudioDoc] = useState<IssuedDocument | null>(null);
  const [isLetterGenerateOpen, setIsLetterGenerateOpen] = useState(false);
  const [selectedDocForEdit, setSelectedDocForEdit] = useState<any | null>(null);
  const [customDraftTab, setCustomDraftTab] = useState<"PASTE" | "ATTACH" | undefined>(undefined);
  const [isBulkLetterModalOpen, setIsBulkLetterModalOpen] = useState(false);

  // Admin Approval Modal State
  const [selectedPendingDoc, setSelectedPendingDoc] = useState<any | null>(null);
  const [approvalTemplateKey, setApprovalTemplateKey] = useState<LetterTemplateKey>("INTERNSHIP_OFFER");
  const [approvalDocumentType, setApprovalDocumentType] = useState<string>("OFFER_LETTER");
  const [approvalTitle, setApprovalTitle] = useState("");
  const [approvalSalutation, setApprovalSalutation] = useState<"Mr." | "Ms.">("Mr.");
  const [approvalUniversity, setApprovalUniversity] = useState<string>("STANDARD");
  const [approvalTech, setApprovalTech] = useState("");
  const [approvalStartDate, setApprovalStartDate] = useState("");
  const [approvalEndDate, setApprovalEndDate] = useState("");
  const [approvalLetterBody, setApprovalLetterBody] = useState("");
  const [isApproving, setIsApproving] = useState(false);
  const [approvalError, setApprovalError] = useState<string | null>(null);

  const fetchDocs = () => {
    fetch("/api/admin/documents/list")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (Array.isArray(data.documents)) {
          const mapped = data.documents.map((d: any) => ({
            id: d.id,
            student: d.recipient_name,
            type:
              d.document_type === "COMPLETION_CERTIFICATE"
                ? "INTERNSHIP_CERTIFICATE"
                : "OFFER_LETTER",
            title: d.title,
            docNumber: d.document_number,
            status: d.status === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : "AVAILABLE",
            eligibility:
              d.status === "PENDING_APPROVAL"
                ? "Awaiting Admin Verification & Approval"
                : d.status === "ACCEPTED"
                ? "Digitally Accepted by Student ✓"
                : "Candidate Enrolled & Verified ✓",
            appliedAt: d.issued_date || "2026-10-30",
            role: d.recipient_role || "Intern",
            rawDoc: d,
          }));

          setDocuments(mapped);
          try {
            localStorage.setItem("admin_documents_cache", JSON.stringify(mapped));
          } catch {}
        }
      })
      .catch(() => {
        try {
          const cached = localStorage.getItem("admin_documents_cache");
          if (cached) {
            setDocuments(JSON.parse(cached));
          }
        } catch {}
      });
  };

  const fetchEmailLogs = () => {
    setIsLoadingEmailLogs(true);
    fetch("/api/admin/documents/send-email")
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((data) => {
        if (Array.isArray(data.history)) {
          setEmailLogs(data.history);
        }
      })
      .catch(() => {})
      .finally(() => setIsLoadingEmailLogs(false));
  };

  useEffect(() => {
    fetchDocs();
    fetchEmailLogs();
  }, []);

  const regenerateApprovalDraft = (params: {
    templateKey: LetterTemplateKey;
    salutation: "Mr." | "Ms.";
    studentName: string;
    technology: string;
    startDate: string;
    endDate: string;
    universityId: string;
    issuedDate?: string;
    purpose?: string;
  }) => {
    const cleanName = params.studentName.replace(/^(Mr\.|Ms\.)\s*/i, "").trim() || "Candidate";
    const generated = generateLetterContent({
      templateKey: params.templateKey,
      salutation: params.salutation,
      studentName: cleanName,
      internshipPosition: `${params.technology.trim() || "Software Engineering"} Intern`,
      technology: params.technology.trim() || "Software Engineering",
      commencementDate: params.startDate.trim() || "3rd July 2026",
      continueUntilDate: params.endDate.trim() || "30th April 2027",
      letterDate: params.issuedDate || new Date().toLocaleDateString("en-GB").replace(/\//g, "-"),
      universityId: params.universityId || "STANDARD",
      purpose: params.purpose || "Academic Project & Practicum Training",
      signatoryName: "Akash Padhiyar",
      signatoryRole: "CEO",
    });
    return generated;
  };

  const openApprovalModal = (doc: any) => {
    setSelectedPendingDoc(doc);
    const raw = doc.rawDoc;
    const sal: "Mr." | "Ms." =
      raw?.template_data?.salutation === "Ms." || isFemaleCandidate(doc.student) ? "Ms." : "Mr.";
    const tech =
      raw?.template_data?.technology || doc.role?.replace(/Intern/i, "").trim() || "Full Stack Web Development";
    const start = raw?.template_data?.commencement_date || "3rd July 2026";
    const end = raw?.template_data?.continue_until_date || "30th April 2027";
    const uni = raw?.template_data?.university || "STANDARD";

    const rawTmpl = String(raw?.template_type || raw?.document_type || "").toUpperCase();
    let initialKey: LetterTemplateKey = "INTERNSHIP_OFFER";
    if (rawTmpl === "AKASH_STANDARD_BOY" || rawTmpl === "AKASH_STANDARD_GIRL") {
      initialKey = rawTmpl as LetterTemplateKey;
    } else if (rawTmpl.includes("COMPLETION")) {
      initialKey = "INTERNSHIP_COMPLETION";
    } else if (rawTmpl.includes("JOINING")) {
      initialKey = "JOINING_CONFIRMATION";
    } else if (rawTmpl.includes("CONFIRMATION")) {
      initialKey = "INTERNSHIP_CONFIRMATION";
    } else if (rawTmpl.includes("NOC")) {
      initialKey = "NOC_LETTER";
    } else if (rawTmpl.includes("EXPERIENCE")) {
      initialKey = "EXPERIENCE_LETTER";
    } else if (rawTmpl.includes("RELIEVING")) {
      initialKey = "RELIEVING_LETTER";
    } else if (rawTmpl.includes("RECOMMENDATION")) {
      initialKey = "RECOMMENDATION_LETTER";
    } else if (LETTER_TEMPLATES.some((t) => t.key === (rawTmpl as LetterTemplateKey))) {
      initialKey = rawTmpl as LetterTemplateKey;
    }

    const tmplDef = LETTER_TEMPLATES.find((t) => t.key === initialKey);
    const initialDocType = tmplDef?.documentType || raw?.document_type || "OFFER_LETTER";
    const generated = regenerateApprovalDraft({
      templateKey: initialKey,
      salutation: sal,
      studentName: doc.student || "Candidate",
      technology: tech,
      startDate: start,
      endDate: end,
      universityId: uni,
      issuedDate: doc.appliedAt,
      purpose: raw?.template_data?.purpose,
    });

    setApprovalTemplateKey(initialKey);
    setApprovalDocumentType(initialDocType);
    setApprovalTitle(doc.title || generated.title);
    setApprovalSalutation(sal);
    setApprovalUniversity(uni);
    setApprovalTech(tech);
    setApprovalStartDate(start);
    setApprovalEndDate(end);
    setApprovalLetterBody(
      raw?.description_content && raw.description_content.trim().length > 100
        ? raw.description_content
        : generated.fullText
    );
    setApprovalError(null);
  };

  const handleApprovalFormatChange = (
    nextKey: LetterTemplateKey,
    overrides?: {
      salutation?: "Mr." | "Ms.";
      university?: string;
      tech?: string;
      start?: string;
      end?: string;
    }
  ) => {
    setApprovalTemplateKey(nextKey);
    const tmplDef = LETTER_TEMPLATES.find((t) => t.key === nextKey);
    if (nextKey === "AKASH_STANDARD_BOY" || nextKey === "AKASH_STANDARD_GIRL") {
      setApprovalDocumentType("OFFER_LETTER");
      setApprovalTitle("OFFICIAL INTERNSHIP OFFER LETTER");
    } else if (tmplDef) {
      setApprovalDocumentType(tmplDef.documentType);
      setApprovalTitle(tmplDef.defaultTitle);
    }

    if (selectedPendingDoc) {
      const generated = regenerateApprovalDraft({
        templateKey: nextKey,
        salutation: overrides?.salutation || approvalSalutation,
        studentName: selectedPendingDoc.student || "Candidate",
        technology: overrides?.tech !== undefined ? overrides.tech : approvalTech,
        startDate: overrides?.start !== undefined ? overrides.start : approvalStartDate,
        endDate: overrides?.end !== undefined ? overrides.end : approvalEndDate,
        universityId: overrides?.university || approvalUniversity,
        issuedDate: selectedPendingDoc.appliedAt,
        purpose: selectedPendingDoc.rawDoc?.template_data?.purpose,
      });
      setApprovalLetterBody(generated.fullText);
    }
  };

  const handleConfirmApprove = async () => {
    if (!selectedPendingDoc) return;
    setIsApproving(true);
    setApprovalError(null);
    try {
      const res = await fetch("/api/admin/documents/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId: selectedPendingDoc.id,
          adminName: "Akash Padhiyar",
          technology: approvalTech,
          commencementDate: approvalStartDate,
          continueUntilDate: approvalEndDate,
          templateType: approvalTemplateKey,
          documentType: approvalDocumentType,
          title: approvalTitle,
          salutation: approvalSalutation,
          university: approvalUniversity,
          customDescription: approvalLetterBody,
        }),
      });
      const data = await res.json();
      if (data.success && data.document) {
        setDocuments((prev) => {
          const updated = prev.map((d) =>
            d.id === selectedPendingDoc.id
              ? {
                  ...d,
                  student: data.document.recipient_name || d.student,
                  title: data.document.title || approvalTitle,
                  status: "AVAILABLE",
                  role: data.document.recipient_role || `${approvalTech} Intern`,
                  eligibility: "Candidate Verified & Officially Approved ✓",
                  rawDoc: data.document,
                }
              : d
          );
          try {
            localStorage.setItem("admin_documents_cache", JSON.stringify(updated));
          } catch {}
          return updated;
        });
        setSelectedPendingDoc(null);
      } else {
        setApprovalError(data.error || "Failed to approve document.");
      }
    } catch {
      setApprovalError("Network error while approving document.");
    } finally {
      setIsApproving(false);
    }
  };

  const handleRejectDoc = async (id: string) => {
    if (!confirm("Are you sure you want to reject and remove this offer letter request?")) return;
    try {
      const res = await fetch("/api/admin/documents/reject", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: id }),
      });
      if (res.ok) {
        setDocuments((prev) => {
          const updated = prev.filter((d) => d.id !== id);
          try {
            localStorage.setItem("admin_documents_cache", JSON.stringify(updated));
          } catch {}
          return updated;
        });
      } else {
        alert("Could not reject document request.");
      }
    } catch {
      alert("Network error while rejecting document request.");
    }
  };

  const handleOpenEdit = (doc: any) => {
    setSelectedDocForEdit(doc);
    setIsLetterGenerateOpen(true);
  };

  const handleDeleteDoc = async (id: string, title?: string) => {
    if (!confirm(`Are you sure you want to permanently revoke and delete the document "${title || id}"? This action cannot be undone.`)) {
      return;
    }
    try {
      const res = await fetch("/api/admin/documents/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ documentId: id }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setDocuments((prev) => {
          const updated = prev.filter((d) => d.id !== id);
          try {
            localStorage.setItem("admin_documents_cache", JSON.stringify(updated));
          } catch {}
          return updated;
        });
      } else {
        alert(data.error || "Failed to delete document.");
      }
    } catch {
      alert("Network error while deleting document.");
    }
  };

  const resolveDocumentContentAndTemplate = (
    doc: any,
    cleanTech: string,
    isFemale: boolean
  ): { fullContent: string; templateType: LetterTemplateKey } => {
    const raw = doc.rawDoc || doc;
    const rawDesc = raw?.description_content || doc.description_content;
    const isStub =
      !rawDesc ||
      typeof rawDesc !== "string" ||
      rawDesc.trim().length < 150 ||
      rawDesc.trim().endsWith("...") ||
      !rawDesc.includes("\n") ||
      rawDesc.includes("completed an internship...");

    let tmplKey: LetterTemplateKey = "INTERNSHIP_OFFER";
    const titleUpper = (doc.title || raw?.title || "").toUpperCase();
    const rawTmpl = (raw?.template_type || doc.template_type || doc.document_type || "").toUpperCase();

    if (titleUpper.includes("EXPERIENCE") || rawTmpl.includes("EXPERIENCE")) {
      tmplKey = "EXPERIENCE_LETTER";
    } else if (titleUpper.includes("COMPLETION") || rawTmpl.includes("COMPLETION")) {
      tmplKey = "INTERNSHIP_COMPLETION";
    } else if (titleUpper.includes("JOINING") || rawTmpl.includes("JOINING")) {
      tmplKey = "JOINING_CONFIRMATION";
    } else if (titleUpper.includes("CONFIRMATION") || rawTmpl.includes("CONFIRMATION")) {
      tmplKey = "INTERNSHIP_CONFIRMATION";
    } else if (titleUpper.includes("NOC") || titleUpper.includes("OBJECTION") || rawTmpl.includes("NOC")) {
      tmplKey = "NOC_LETTER";
    } else if (titleUpper.includes("RELIEVING") || rawTmpl.includes("RELIEVING")) {
      tmplKey = "RELIEVING_LETTER";
    } else if (titleUpper.includes("RECOMMENDATION") || titleUpper.includes("LOR") || rawTmpl.includes("RECOMMENDATION")) {
      tmplKey = "RECOMMENDATION_LETTER";
    }

    if (isStub) {
      const rawName = (doc.student || raw?.recipient_name || "").replace(/^(Mr\.|Ms\.)\s*/i, "").trim();
      const pos = doc.role || raw?.recipient_role || `${cleanTech} Intern`;
      const startDate = raw?.template_data?.commencement_date || "3rd July 2026";
      const endDate = raw?.template_data?.continue_until_date || "30th April 2027";
      const generated = generateLetterContent({
        templateKey: tmplKey,
        salutation: isFemale ? "Ms." : "Mr.",
        studentName: rawName,
        internshipPosition: pos,
        technology: cleanTech,
        commencementDate: startDate,
        continueUntilDate: endDate,
        letterDate: doc.appliedAt || raw?.issued_date || "04-11-2026",
        universityId: raw?.template_data?.university || "STANDARD",
        purpose: "Academic Project & Practicum Training",
        signatoryName: "Akash Padhiyar",
        signatoryRole: "CEO",
      });
      return { fullContent: generated.fullText, templateType: tmplKey };
    }

    return { fullContent: rawDesc, templateType: tmplKey };
  };

  const handlePreviewDoc = (doc: (typeof documents)[0]) => {
    const docType: DocumentType =
      doc.type === "OFFER_LETTER" ? "OFFER_LETTER" : "COMPLETION_CERTIFICATE";

    const rawDocData = (doc as any).rawDoc;
    const isFemale = isFemaleCandidate(doc.student, rawDocData?.template_data?.salutation);
    const cleanTech = deriveTrackTechnology(
      doc.role,
      rawDocData?.template_data?.technology ||
        (rawDocData?.template_data?.program_or_track &&
        !rawDocData?.template_data?.program_or_track.includes("Enterprise Practicum")
          ? rawDocData?.template_data?.program_or_track
          : "")
    );

    const { fullContent, templateType } = resolveDocumentContentAndTemplate(doc, cleanTech, isFemale);

    const studioDoc: IssuedDocument = {
      id: doc.id,
      organization_id: "org-akash-01",
      member_id: `usr-${doc.student.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
      document_number: doc.docNumber,
      document_type: docType,
      title: doc.title,
      recipient_name: doc.student,
      recipient_role: doc.role,
      issued_date: doc.appliedAt,
      status: doc.status === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : "ISSUED",
      verification_code: `VRF-${doc.docNumber.replace(/[^a-zA-Z0-9]/g, "").slice(-8)}`,
      template_data: {
        organization_name: "Akash Technolabs",
        organization_type: "CORPORATE",
        organization_logo: "/images/akash-technolabs-header-logo.png",
        organization_address:
          "202, Aarya Arcade, Above Passport Seva Kendra, Mithakhali Six Road, Navrangpura, Ahmedabad-09.",
        organization_website: "www.akashtechnolabs.com",
        contact_email: "info@akashtechnolabs.com",
        contact_phone: "+91 99786 21654",
        signatory_name: "Akash Padhiyar",
        signatory_title: "CEO",
        salutation: isFemale ? "Ms." : "Mr.",
        student_name: doc.student.replace(/^(Mr\.|Ms\.)\s*/i, "").trim(),
        program_or_track: `${cleanTech} technology`,
        technology: cleanTech,
        commencement_date: rawDocData?.template_data?.commencement_date || "3rd July 2026",
        continue_until_date: rawDocData?.template_data?.continue_until_date || "30th April 2027",
        validity: doc.status === "PENDING_APPROVAL" ? "Pending Admin Approval" : "Active / Verified",
        is_akash_template: true,
        custom_terms:
          "Official internship placement with 100% free learning framework and verified project credentials.",
      },
      created_at: `${doc.appliedAt}T09:00:00Z`,
    };
    (studioDoc as any).description_content = fullContent;
    (studioDoc as any).template_type = templateType;
    (studioDoc as any).attached_file = rawDocData?.attached_file || rawDocData?.template_data?.attached_file;

    setSelectedStudioDoc(studioDoc);
  };

  const handleDirectDownloadDoc = async (doc: any) => {
    const raw = doc.rawDoc || doc;
    const isFemale = isFemaleCandidate(doc.student || raw.recipient_name, raw?.template_data?.salutation);
    const cleanTech = deriveTrackTechnology(
      doc.role || raw.recipient_role,
      raw?.template_data?.technology ||
        (raw?.template_data?.program_or_track &&
        !raw?.template_data?.program_or_track.includes("Enterprise Practicum")
          ? raw?.template_data?.program_or_track
          : "")
    );
    const { fullContent, templateType } = resolveDocumentContentAndTemplate(doc, cleanTech, isFemale);

    await downloadAkashOfferLetterPdf({
      salutation: isFemale ? "Ms." : "Mr.",
      studentName: doc.student || raw.recipient_name,
      internshipPosition: doc.role || raw.recipient_role || `${cleanTech} Intern`,
      technology: cleanTech,
      commencementDate: raw?.template_data?.commencement_date || "3rd July 2026",
      continueUntilDate: raw?.template_data?.continue_until_date || "30th April 2027",
      letterDate: doc.appliedAt || raw.issued_date,
      title: doc.title || raw.title,
      customDescription: fullContent,
      isCustomEdited: true,
      templateType: templateType,
      attachedFile: raw?.attached_file || raw?.template_data?.attached_file,
    });
  };

  const handleLetterGenerated = (newDoc: any) => {
    if (newDoc) {
      const formatted = {
        id: newDoc.id,
        student: newDoc.recipient_name,
        type:
          newDoc.document_type === "COMPLETION_CERTIFICATE"
            ? ("INTERNSHIP_CERTIFICATE" as const)
            : ("OFFER_LETTER" as const),
        title: newDoc.title,
        docNumber: newDoc.document_number,
        status: newDoc.status === "PENDING_APPROVAL" ? "PENDING_APPROVAL" : "AVAILABLE",
        eligibility:
          newDoc.status === "PENDING_APPROVAL"
            ? "Awaiting Admin Verification & Approval"
            : "Generated via Akash Admin Dispatch ✓",
        appliedAt: newDoc.issued_date,
        role: newDoc.recipient_role,
        rawDoc: newDoc,
      };
      setDocuments((prev) => {
        const updated = [
          formatted,
          ...prev.filter((d) => d.id !== formatted.id && d.docNumber !== formatted.docNumber),
        ];
        try {
          localStorage.setItem("admin_documents_cache", JSON.stringify(updated));
        } catch {}
        return updated;
      });
      handlePreviewDoc(formatted);
    }
  };

  const pendingDocs = documents.filter((d) => d.status === "PENDING_APPROVAL");

  const filteredDocs = documents.filter((d) => {
    let matchesType = true;
    if (filterType === "PENDING") {
      matchesType = d.status === "PENDING_APPROVAL";
    } else if (filterType === "OFFER_LETTER") {
      matchesType = d.type === "OFFER_LETTER";
    } else if (filterType === "INTERNSHIP_CERTIFICATE") {
      matchesType = d.type === "INTERNSHIP_CERTIFICATE";
    }

    const matchesSearch =
      d.student.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.docNumber.toLowerCase().includes(searchQuery.toLowerCase()) ||
      d.title.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesType && matchesSearch;
  });

  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  useEffect(() => {
    setCurrentPage(1);
  }, [filterType, searchQuery]);

  const totalPages = Math.ceil(filteredDocs.length / pageSize) || 1;
  const paginatedDocs = filteredDocs.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize
  );

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden">
      <AdminTopbar title="Official Documents & Certificates" />

      <main className="flex-1 overflow-y-auto p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-[10px] font-bold text-blue-600 uppercase tracking-wider mb-2">
              <span className="w-1.5 h-1.5 rounded-full bg-[#E52329]" />
              <span>Akash Technolabs • Official Credentials</span>
            </div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
              Document Generation &amp; Sign-Off Queue
              <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-700 font-bold font-mono">
                {documents.length} Total
              </span>
              {pendingDocs.length > 0 && (
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold font-mono flex items-center gap-1">
                  <Clock className="w-3 h-3 text-amber-600" />
                  {pendingDocs.length} Pending Approval
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500">
              Generate official Akash Technolabs offer letters, verify candidate requests, and release signed credentials.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              size="sm"
              onClick={() => setIsBulkLetterModalOpen(true)}
              className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md text-xs flex items-center gap-1.5 transition-transform hover:scale-[1.02] cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Bulk Letters (Excel / CSV)</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setSelectedDocForEdit(null);
                setCustomDraftTab(undefined);
                setIsLetterGenerateOpen(true);
              }}
              className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold rounded-xl shadow-md text-xs flex items-center gap-1.5 transition-transform hover:scale-[1.02] cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Issue New Offer Letter</span>
            </Button>
            <Button
              size="sm"
              onClick={() => {
                setSelectedDocForEdit(null);
                setCustomDraftTab("PASTE");
                setIsLetterGenerateOpen(true);
              }}
              className="bg-gradient-to-r from-purple-600 via-indigo-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold rounded-xl shadow-md shadow-indigo-500/20 text-xs flex items-center gap-1.5 transition-transform hover:scale-[1.02] cursor-pointer"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>Custom Draft &amp; Attach Document</span>
            </Button>
          </div>
        </div>

        {/* Pending Approval Callout Banner */}
        {pendingDocs.length > 0 && (
          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200/90 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
            <div className="flex items-start sm:items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5 text-amber-600" />
              </div>
              <div>
                <h4 className="text-xs font-bold text-amber-950 flex items-center gap-1.5">
                  <span>{pendingDocs.length} Candidate Letter Request{pendingDocs.length > 1 ? "s" : ""} Awaiting Review</span>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 text-[10px] font-extrabold uppercase">
                    Action Required
                  </span>
                </h4>
                <p className="text-[11px] text-amber-800 mt-0.5">
                  Enrolled students have requested their official internship appointment letters. Verify their tracks and dates below to release official credentials.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() => setFilterType("PENDING")}
              className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl h-8 px-3 shadow-xs cursor-pointer self-start sm:self-auto shrink-0"
            >
              Filter Pending Queue
            </Button>
          </div>
        )}

        {/* Filter & Search Bar */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs">
          <div className="relative w-full sm:w-72">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-3 pointer-events-none" />
            <input
              type="text"
              placeholder="Search candidate, document #, or title..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            <button
              onClick={() => setFilterType("ALL")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filterType === "ALL"
                  ? "bg-blue-600 text-white font-bold shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              All Documents ({documents.length})
            </button>
            <button
              onClick={() => setFilterType("PENDING")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                filterType === "PENDING"
                  ? "bg-amber-600 text-white font-bold shadow-2xs"
                  : "bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200"
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>Pending Approvals ({pendingDocs.length})</span>
            </button>
            <button
              onClick={() => setFilterType("OFFER_LETTER")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filterType === "OFFER_LETTER"
                  ? "bg-blue-600 text-white font-bold shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Offer Letters
            </button>
            <button
              onClick={() => setFilterType("INTERNSHIP_CERTIFICATE")}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer ${
                filterType === "INTERNSHIP_CERTIFICATE"
                  ? "bg-blue-600 text-white font-bold shadow-2xs"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              Certificates
            </button>
            <button
              onClick={() => {
                setFilterType("EMAIL_HISTORY");
                fetchEmailLogs();
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1 ${
                filterType === "EMAIL_HISTORY"
                  ? "bg-emerald-600 text-white font-bold shadow-2xs"
                  : "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200"
              }`}
            >
              <Mail className="w-3 h-3" />
              <span>Email History ({emailLogs.length})</span>
            </button>
          </div>
        </div>

        {filterType === "EMAIL_HISTORY" ? (
          <Card className="border-slate-200/90 shadow-2xs rounded-2xl overflow-hidden">
            <div className="p-4 border-b border-slate-100 bg-slate-50/60 flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="font-bold text-slate-800">Bulk Letter Email Delivery Log</span>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                  {emailLogs.filter((l) => l.status === "DELIVERED" || l.status === "SENT").length} Delivered
                </span>
                <span className="px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[10px]">
                  {emailLogs.filter((l) => l.status === "FAILED").length} Failed
                </span>
                <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                  {emailLogs.filter((l) => l.status === "MISSING_EMAIL" || l.status === "INVALID_EMAIL").length} Missing Email
                </span>
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {(["ALL", "DELIVERED", "FAILED", "MISSING_EMAIL"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setEmailStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                      emailStatusFilter === st
                        ? "bg-[#0F4C81] text-white"
                        : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    {st === "ALL" ? "All" : st === "MISSING_EMAIL" ? "No Email" : st}
                  </button>
                ))}
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={fetchEmailLogs}
                  disabled={isLoadingEmailLogs}
                  className="h-7 text-[11px] font-bold rounded-lg cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 mr-1 ${isLoadingEmailLogs ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
              </div>
            </div>

            <CardContent className="p-0 overflow-x-auto">
              {(() => {
                const filteredEmails = emailLogs.filter((log) => {
                  const matchesStatus =
                    emailStatusFilter === "ALL" ||
                    (emailStatusFilter === "DELIVERED" && (log.status === "DELIVERED" || log.status === "SENT")) ||
                    (emailStatusFilter === "FAILED" && log.status === "FAILED") ||
                    (emailStatusFilter === "MISSING_EMAIL" &&
                      (log.status === "MISSING_EMAIL" || log.status === "INVALID_EMAIL"));
                  const q = searchQuery.toLowerCase().trim();
                  const matchesQ =
                    !q ||
                    log.candidateName.toLowerCase().includes(q) ||
                    log.recipientEmail.toLowerCase().includes(q) ||
                    log.documentTitle.toLowerCase().includes(q) ||
                    (log.errorMessage && log.errorMessage.toLowerCase().includes(q));
                  return matchesStatus && matchesQ;
                });
                const emailTotalPages = Math.ceil(filteredEmails.length / pageSize) || 1;
                const pagedEmails = filteredEmails.slice(
                  (currentPage - 1) * pageSize,
                  currentPage * pageSize
                );

                return (
                  <>
                    <table className="w-full text-left text-xs text-slate-600">
                      <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                        <tr>
                          <th className="px-6 py-3 font-bold">Candidate &amp; Letter</th>
                          <th className="px-4 py-3 font-bold">Recipient Email</th>
                          <th className="px-4 py-3 font-bold">Email Subject &amp; Message</th>
                          <th className="px-4 py-3 font-bold">Status</th>
                          <th className="px-4 py-3 font-bold">Delivery Diagnostic / ID</th>
                          <th className="px-6 py-3 font-bold text-right">Sent At</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {pagedEmails.length === 0 ? (
                          <tr>
                            <td colSpan={6} className="px-6 py-10 text-center text-slate-400">
                              No email dispatch logs match the current filter.
                            </td>
                          </tr>
                        ) : (
                          pagedEmails.map((log) => {
                            const ok = log.status === "DELIVERED" || log.status === "SENT";
                            const missing = log.status === "MISSING_EMAIL" || log.status === "INVALID_EMAIL";
                            return (
                              <tr key={log.id} className="hover:bg-slate-50/60">
                                <td className="px-6 py-3.5">
                                  <p className="font-bold text-slate-900">{log.candidateName}</p>
                                  <p className="text-[10px] font-mono text-slate-500">
                                    {log.documentNumber || "Official Letter"} • {log.documentTitle}
                                  </p>
                                </td>
                                <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                                  {log.recipientEmail || <span className="text-amber-600">Missing Email</span>}
                                </td>
                                <td className="px-4 py-3.5 max-w-[260px]">
                                  <p className="font-semibold text-slate-800 truncate">{log.emailSubject}</p>
                                  <p className="text-[11px] text-slate-500 line-clamp-1">{log.emailMessage}</p>
                                </td>
                                <td className="px-4 py-3.5">
                                  {ok ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                                      <CheckCircle2 className="w-3 h-3" />
                                      {log.status} ({log.provider})
                                    </span>
                                  ) : missing ? (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                                      <AlertTriangle className="w-3 h-3" />
                                      {log.status}
                                    </span>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[10px]">
                                      <XCircle className="w-3 h-3" />
                                      FAILED ({log.provider})
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 max-w-[240px]">
                                  {ok ? (
                                    <span className="text-[10px] font-mono text-emerald-700">
                                      {log.providerMessageId || "Dispatched"}
                                    </span>
                                  ) : (
                                    <span className="text-[11px] text-red-700 font-medium">
                                      {log.errorMessage || "Delivery failed"}
                                    </span>
                                  )}
                                </td>
                                <td className="px-6 py-3.5 text-right text-[11px] font-mono text-slate-500 whitespace-nowrap">
                                  {new Date(log.sentAt).toLocaleString()}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                    <PaginationBar
                      currentPage={currentPage}
                      totalPages={emailTotalPages}
                      totalItems={filteredEmails.length}
                      pageSize={pageSize}
                      onPageChange={setCurrentPage}
                      onPageSizeChange={setPageSize}
                      pageSizeOptions={[5, 10, 25, 50]}
                      itemLabel="email logs"
                    />
                  </>
                );
              })()}
            </CardContent>
          </Card>
        ) : (
        /* Documents Table */
        <Card className="border-slate-200/90 shadow-2xs rounded-2xl overflow-hidden">
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-left text-xs text-slate-600">
              <thead className="bg-slate-50/80 text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-100">
                <tr>
                  <th className="px-6 py-3 font-bold">Document</th>
                  <th className="px-4 py-3 font-bold">Candidate / Role</th>
                  <th className="px-4 py-3 font-bold">Status</th>
                  <th className="px-4 py-3 font-bold">Issue Date</th>
                  <th className="px-6 py-3 font-bold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-8 text-center text-slate-400">
                      No documents found matching criteria.
                    </td>
                  </tr>
                ) : (
                  paginatedDocs.map((doc) => (
                    <tr key={doc.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-3.5">
                        <div className="flex items-center gap-2.5">
                          <div
                            className={`p-2 rounded-lg shrink-0 ${
                              doc.status === "PENDING_APPROVAL"
                                ? "bg-amber-50 text-amber-600"
                                : "bg-blue-50 text-blue-600"
                            }`}
                          >
                            <FileText className="w-4 h-4" />
                          </div>
                          <div>
                            <span className="font-bold text-slate-900 block">{doc.title}</span>
                            <span className="text-[10px] font-mono text-slate-400 block mt-0.5">
                              {doc.docNumber}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3.5">
                        <span className="font-bold text-slate-900 block">{doc.student}</span>
                        <span className="text-[11px] text-slate-500 block">{doc.role}</span>
                      </td>
                      <td className="px-4 py-3.5">
                        {doc.status === "PENDING_APPROVAL" ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-300">
                            PENDING APPROVAL
                          </span>
                        ) : (
                          <StatusBadge status="APPROVED" />
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-[11px] text-slate-500">
                        {doc.appliedAt}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          {doc.status === "PENDING_APPROVAL" ? (
                            <>
                              <Button
                                size="sm"
                                onClick={() => openApprovalModal(doc)}
                                className="h-8 px-3 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                <span>Verify &amp; Approve</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEdit(doc)}
                                className="h-8 px-2 text-xs font-semibold rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                                title="Edit letter details before approving"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handlePreviewDoc(doc)}
                                className="h-8 px-2 text-xs font-semibold rounded-lg text-slate-700 hover:bg-slate-100 cursor-pointer"
                                title="Preview draft template"
                              >
                                <Eye className="w-3.5 h-3.5 text-blue-600" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleRejectDoc(doc.id)}
                                className="h-8 px-2 text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Reject request"
                              >
                                <X className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handlePreviewDoc(doc)}
                                className="h-8 px-2.5 text-xs font-semibold rounded-lg shadow-2xs hover:bg-slate-100 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 mr-1 text-blue-600" />
                                Preview
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleDirectDownloadDoc(doc)}
                                className="h-8 px-2.5 text-xs font-bold bg-[#0F4C81] hover:bg-[#0C3D68] text-white rounded-lg shadow-2xs flex items-center gap-1 cursor-pointer"
                                title="Direct download official PDF"
                              >
                                <Download className="w-3.5 h-3.5" />
                                <span>PDF</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleOpenEdit(doc)}
                                className="h-8 px-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 rounded-lg shadow-2xs cursor-pointer flex items-center gap-1"
                                title="Edit and update letter format or terms"
                              >
                                <Edit3 className="w-3.5 h-3.5 text-amber-600" />
                                <span>Edit</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDeleteDoc(doc.id, doc.title)}
                                className="h-8 px-2 text-xs font-semibold text-red-600 border-red-200 hover:bg-red-50 rounded-lg cursor-pointer"
                                title="Revoke and permanently delete this document"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </Button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </CardContent>
          <PaginationBar
            currentPage={currentPage}
            totalPages={totalPages}
            totalItems={filteredDocs.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={setPageSize}
            pageSizeOptions={[5, 10, 25, 50]}
            itemLabel="documents"
          />
        </Card>
        )}
      </main>

      {/* Admin Letter Generate / Edit Modal */}
      <LetterGenerateModal
        isOpen={isLetterGenerateOpen}
        initialDoc={selectedDocForEdit}
        initialCustomTab={customDraftTab}
        onClose={() => {
          setIsLetterGenerateOpen(false);
          setSelectedDocForEdit(null);
          setCustomDraftTab(undefined);
        }}
        onSuccess={(updatedOrNew) => {
          handleLetterGenerated(updatedOrNew);
          setIsLetterGenerateOpen(false);
          setSelectedDocForEdit(null);
          setCustomDraftTab(undefined);
          fetchDocs();
        }}
      />

      {/* Bulk Letter Generation Studio Modal (Excel / CSV -> ZIP) */}
      <BulkLetterModal
        isOpen={isBulkLetterModalOpen}
        onClose={() => setIsBulkLetterModalOpen(false)}
        onSuccess={() => {
          fetchDocs();
          fetchEmailLogs();
        }}
      />

      {/* Admin Verification & Approval Modal */}
      {selectedPendingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 shadow-2xl border border-slate-200 space-y-4 my-6 max-h-[92vh] overflow-y-auto">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-base font-black text-slate-900 tracking-tight">
                    Verify, Select Format &amp; Approve Letter
                  </h3>
                  <p className="text-xs text-slate-500">
                    Akash Technolabs Administration Sign-Off • Choose final template &amp; verify details
                  </p>
                </div>
              </div>
              <button
                onClick={() => setSelectedPendingDoc(null)}
                className="text-slate-400 hover:text-slate-600 p-1 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <span className="font-semibold text-slate-500 block text-[10px] uppercase">Candidate</span>
                <span className="font-bold text-slate-900">{selectedPendingDoc.student}</span>
              </div>
              <div>
                <span className="font-semibold text-slate-500 block text-[10px] uppercase">Email</span>
                <span className="font-mono text-slate-700 text-[11px] break-all">
                  {selectedPendingDoc.rawDoc?.recipient_email || selectedPendingDoc.id}
                </span>
              </div>
              <div>
                <span className="font-semibold text-slate-500 block text-[10px] uppercase">Document #</span>
                <span className="font-mono text-blue-600 font-bold">{selectedPendingDoc.docNumber}</span>
              </div>
            </div>

            {approvalError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                {approvalError}
              </div>
            )}

            <div className="space-y-3 pt-1">
              {/* Format / Template Selection & University Preset */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Select Letter Format / Template *
                  </label>
                  <select
                    value={approvalTemplateKey}
                    onChange={(e) => handleApprovalFormatChange(e.target.value as LetterTemplateKey)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="AKASH_STANDARD_BOY">Akash Official Offer Letter (Standard Male)</option>
                    <option value="AKASH_STANDARD_GIRL">Akash Official Offer Letter (Standard Female)</option>
                    {LETTER_TEMPLATES.map((tmpl) => (
                      <option key={tmpl.key} value={tmpl.key}>
                        {tmpl.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    University / Affiliation Format
                  </label>
                  <select
                    value={approvalUniversity}
                    onChange={(e) => {
                      const nextUni = e.target.value;
                      setApprovalUniversity(nextUni);
                      handleApprovalFormatChange(approvalTemplateKey, { university: nextUni });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    {UNIVERSITY_PRESETS.filter((u) => u.id !== "CUSTOM").map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Salutation & Official Letter Heading */}
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Salutation
                  </label>
                  <select
                    value={approvalSalutation}
                    onChange={(e) => {
                      const nextSal = e.target.value as "Mr." | "Ms.";
                      setApprovalSalutation(nextSal);
                      handleApprovalFormatChange(approvalTemplateKey, { salutation: nextSal });
                    }}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 bg-white font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500 cursor-pointer"
                  >
                    <option value="Mr.">Mr.</option>
                    <option value="Ms.">Ms.</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Official Document Title *
                  </label>
                  <input
                    type="text"
                    value={approvalTitle}
                    onChange={(e) => setApprovalTitle(e.target.value)}
                    placeholder="e.g. OFFICIAL INTERNSHIP OFFER LETTER"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-bold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-700 block mb-1">
                  Technology / Track *
                </label>
                <input
                  type="text"
                  value={approvalTech}
                  onChange={(e) => setApprovalTech(e.target.value)}
                  placeholder="e.g. PHP / Laravel, AI & Machine Learning"
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Commencement Date *
                  </label>
                  <input
                    type="text"
                    value={approvalStartDate}
                    onChange={(e) => setApprovalStartDate(e.target.value)}
                    placeholder="e.g. 3rd July 2026"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-700 block mb-1">
                    Continue Until Date *
                  </label>
                  <input
                    type="text"
                    value={approvalEndDate}
                    onChange={(e) => setApprovalEndDate(e.target.value)}
                    placeholder="e.g. 30th April 2027"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-medium focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              {/* Editable Formatted Body Preview */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700">
                    Formatted Letter Body Preview (Editable before Approval)
                  </label>
                  <button
                    type="button"
                    onClick={() => handleApprovalFormatChange(approvalTemplateKey)}
                    className="text-[11px] font-bold text-blue-600 hover:underline cursor-pointer"
                  >
                    ↻ Regenerate from Format
                  </button>
                </div>
                <textarea
                  rows={5}
                  value={approvalLetterBody}
                  onChange={(e) => setApprovalLetterBody(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 font-sans leading-relaxed focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="p-3 rounded-2xl bg-emerald-50/70 border border-emerald-200 text-[11px] text-emerald-900 space-y-1">
                <p className="font-bold flex items-center gap-1.5 text-emerald-950">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  Official Endorsement &amp; Letterhead Release
                </p>
                <p className="text-[10.5px] leading-relaxed text-emerald-800">
                  Signatory: <strong>Akash Padhiyar (CEO, Akash Technolabs)</strong>. Upon confirmation, the letter will be issued using the selected format and unlocked for the student.
                </p>
              </div>
            </div>

            <div className="pt-2 flex items-center justify-end gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedPendingDoc(null)}
                disabled={isApproving}
                className="rounded-xl text-xs font-semibold cursor-pointer"
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleConfirmApprove}
                disabled={isApproving}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs px-5 shadow-xs cursor-pointer flex items-center gap-1"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>{isApproving ? "Approving & Issuing..." : "Confirm & Officially Issue Letter"}</span>
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Live Document Studio Modal */}
      {selectedStudioDoc && (
        <DocumentStudioModal
          isOpen={!!selectedStudioDoc}
          onClose={() => setSelectedStudioDoc(null)}
          document={selectedStudioDoc}
          organizationName="Akash Technolabs"
          isAdmin={true}
        />
      )}
    </div>
  );
}
