/* eslint-disable @next/next/no-img-element */
"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import {
  X,
  FileSpreadsheet,
  UploadCloud,
  Download,
  FileText,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Layers,
  ArrowRight,
  ArrowLeft,
  Trash2,
  Edit3,
  Plus,
  RefreshCw,
  Search,
  Eye,
  Check,
  Calendar,
  Building2,
  ShieldCheck,
  RotateCcw,
  GraduationCap,
  Paperclip,
  Upload,
  Columns,
  FileUp,
  ClipboardPaste,
  Bold,
  Italic,
  List,
  Highlighter,
  AlignLeft,
  Table as TableIcon,
  Link as LinkIcon,
  Maximize2,
  Code2,
  HelpCircle,
  Lock,
  ChevronLeft,
  ChevronRight,
  Users,
  Loader2,
  FileCheck,
  Mail,
  Send,
  Clock,
  XCircle,
} from "lucide-react";
import type { EmailDeliveryRecord } from "@/lib/documents/email-delivery-store";
import {
  EmailProviderStatus,
  SmtpSenderOverride,
  UploadedAttachmentInfo,
  readFileBase64ForEmail,
  isValidEmailAddress,
  isPlaceholderEmailDomain,
  isDeliverableEmailAddress,
} from "@/lib/documents/attachment-helpers";
import { SmtpSenderPanel } from "./smtp-sender-panel";
import { Button } from "@/components/ui/button";
import {
  CandidateLetterRow,
  BulkGenerationOptions,
  BulkGenerationProgress,
  parseCandidateSpreadsheet,
  generateSampleCandidateSpreadsheet,
  generateBulkLettersZip,
  interpolateCustomTemplate,
  parameterizeCustomTemplate,
  resolveUniversityPresetId,
} from "@/lib/documents/bulk-letter-engine";
import {
  LETTER_TEMPLATES,
  UNIVERSITY_PRESETS,
  LetterTemplateKey,
  generateLetterContent,
  tokenizeMarkdown,
  cleanAndSanitizePastedText,
} from "@/lib/documents/letter-templates";
import {
  toggleInlineWrap,
  toggleBulletLines,
  normalizeBodyFormatting,
  insertSnippetAtCursor,
  TextEditResult,
} from "@/lib/documents/editor-toolbar-helpers";
import {
  downloadAkashOfferLetterPdf,
  isFemaleCandidate,
  deriveTrackTechnology,
} from "@/lib/documents/akash-pdf-generator";
import {
  AKASH_HEADER_BASE64,
  AKASH_FOOTER_BASE64,
  AKASH_WATERMARK_BASE64,
  AKASH_STAMP_BASE64,
} from "@/lib/documents/akash-letterhead-assets";
import {
  PREDEFINED_TRACKS,
  PredefinedTrack,
  formatOrdinalDate,
  formatStandardDate,
  getTodayFormattedDDMMYYYY,
} from "./letter-generate-modal";

interface BulkLetterModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

// Dual Input: Allows BOTH typing directly and picking from a popup calendar
interface DualDateFieldProps {
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  mode: "DD-MM-YYYY" | "ORDINAL";
  required?: boolean;
}

function DualDateField({
  label,
  value,
  onChange,
  placeholder,
  mode,
  required = true,
}: DualDateFieldProps) {
  const pickerRef = useRef<HTMLInputElement>(null);

  const handleCalendarClick = () => {
    if (pickerRef.current) {
      if ("showPicker" in HTMLInputElement.prototype) {
        try {
          pickerRef.current.showPicker();
        } catch {
          pickerRef.current.focus();
        }
      } else {
        pickerRef.current.focus();
      }
    }
  };

  const handlePickerChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.value; // "YYYY-MM-DD"
    if (!picked) return;
    if (mode === "DD-MM-YYYY") {
      onChange(formatStandardDate(picked));
    } else {
      onChange(formatOrdinalDate(picked));
    }
  };

  return (
    <div>
      <label className="block text-xs font-bold text-slate-700 mb-1">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl pl-3 pr-10 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
        />
        <button
          type="button"
          onClick={handleCalendarClick}
          title="Pick date from calendar"
          className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:text-blue-600 hover:bg-blue-50 transition-colors cursor-pointer"
        >
          <Calendar className="w-4 h-4" />
        </button>
        <input
          ref={pickerRef}
          type="date"
          onChange={handlePickerChange}
          className="absolute opacity-0 pointer-events-none w-0 h-0"
          tabIndex={-1}
          aria-hidden="true"
        />
      </div>
      <p className="text-[10px] text-slate-400 mt-1">
        Type directly or click 📅 calendar icon
      </p>
    </div>
  );
}

export function BulkLetterModal({ isOpen, onClose, onSuccess }: BulkLetterModalProps) {
  // Modal Stages:
  // "UPLOAD" = Dedicated Drag & Drop / File Select screen
  // "STUDIO" = Full Letter Studio (Split Studio, Editor Only, Full Letterhead, Candidate Roster)
  const [modalStage, setModalStage] = useState<"UPLOAD" | "STUDIO">("UPLOAD");

  // Studio View Modes:
  // "SPLIT"   = Left: Form Editor, Right: Live A4 Letterhead Preview
  // "FORM"    = Wide 2-Column Editor (Left: Templates & Presets, Right: Variables & Body)
  // "PREVIEW" = Full-screen A4 Letterhead for active candidate
  // "ROSTER"  = Candidate Roster Grid (Search, Inline Edit, Add/Delete, File Upload)
  const [viewMode, setViewMode] = useState<"SPLIT" | "FORM" | "PREVIEW" | "ROSTER" | "EMAIL_HISTORY">("SPLIT");

  // Candidates Spreadsheet Roster
  const [candidates, setCandidates] = useState<CandidateLetterRow[]>([]);
  const [activeCandidateIndex, setActiveCandidateIndex] = useState<number>(0);
  const [selectedFileName, setSelectedFileName] = useState<string>("");
  const [fileError, setFileError] = useState<string | null>(null);
  const [isParsing, setIsParsing] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  // Template & University Format Selection
  const [templateKey, setTemplateKey] = useState<LetterTemplateKey>("INTERNSHIP_OFFER");
  const [universityId, setUniversityId] = useState<string>("STANDARD");
  const [customUniversity, setCustomUniversity] = useState<string>("");

  // Letter Variables (Synced to Active Candidate)
  const [globalLetterDate, setGlobalLetterDate] = useState<string>(() => getTodayFormattedDDMMYYYY());
  const [letterDate, setLetterDate] = useState<string>(() => getTodayFormattedDDMMYYYY());
  const [letterTitle, setLetterTitle] = useState<string>("INTERNSHIP OFFER LETTER");
  const [salutation, setSalutation] = useState<"Mr." | "Ms.">("Mr.");
  const [studentName, setStudentName] = useState<string>("");
  const [recipientEmail, setRecipientEmail] = useState<string>("");
  const [documentNumber, setDocumentNumber] = useState<string>("");
  const [internshipPosition, setInternshipPosition] = useState<string>("");
  const [commencementDate, setCommencementDate] = useState<string>("");
  const [continueUntilDate, setContinueUntilDate] = useState<string>("");
  const [technology, setTechnology] = useState<string>("");
  const [purpose, setPurpose] = useState<string>("Academic Project & Practicum Training");

  // Signatory & Mentorship
  const [signatoryName] = useState<string>("Akash Padhiyar");
  const [signatoryRole] = useState<string>("CEO");
  const [mentorName, setMentorName] = useState<string>("");
  const [mentorDesignation, setMentorDesignation] = useState<string>("");

  // Body Text & Individual vs All Scope Customization
  const [description, setDescription] = useState<string>("");
  const [editScope, setEditScope] = useState<"ALL" | "INDIVIDUAL">("ALL");
  const [hasGlobalCustomEdit, setHasGlobalCustomEdit] = useState<boolean>(false);
  const [globalCustomTemplate, setGlobalCustomTemplate] = useState<string>("");
  const [individualCustomBodies, setIndividualCustomBodies] = useState<Record<string, string>>({});
  const [individualCustomTitles, setIndividualCustomTitles] = useState<Record<string, string>>({});
  const [isBodyExpanded, setIsBodyExpanded] = useState<boolean>(false);
  const [showVarBar, setShowVarBar] = useState<boolean>(true);
  const [showFormatHelp, setShowFormatHelp] = useState<boolean>(false);
  const skipNextBodySyncRef = useRef<boolean>(false);
  const bodyTextareaRef = useRef<HTMLTextAreaElement>(null);

  // Active candidate object
  const activeCandidate: CandidateLetterRow | undefined = candidates[activeCandidateIndex];
  const isCustomEdited = Boolean(
    (activeCandidate && individualCustomBodies[activeCandidate.id] !== undefined) ||
      hasGlobalCustomEdit
  );

  // Custom Content Source: Paste Draft or Attach File
  const [contentAssistantTab, setContentAssistantTab] = useState<"PASTE" | "ATTACH">("PASTE");
  const [pastedRawText, setPastedRawText] = useState<string>("");
  const [attachedFile, setAttachedFile] = useState<UploadedAttachmentInfo | null>(null);
  const [attachUploadedFileToEmail, setAttachUploadedFileToEmail] = useState<boolean>(true);

  // Database Synchronization Option
  const [saveToRegistry, setSaveToRegistry] = useState<boolean>(true);

  // Roster Search & Inline Editing
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [editingCandidateId, setEditingCandidateId] = useState<string | null>(null);
  const [editCandidateData, setEditCandidateData] = useState<Partial<CandidateLetterRow>>({});

  // Status & Generation Progress
  const [isDownloadingSinglePdf, setIsDownloadingSinglePdf] = useState<boolean>(false);
  const [generationProgress, setGenerationProgress] = useState<BulkGenerationProgress | null>(null);
  const [generatedZipBlob, setGeneratedZipBlob] = useState<Blob | null>(null);
  const [generatedZipFilename, setGeneratedZipFilename] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Email Dispatch & Delivery History State
  const [emailSubjectTemplate, setEmailSubjectTemplate] = useState<string>(
    "Official {{title}} – Akash Technolabs ({{student_name}})"
  );
  const [emailMessageTemplate, setEmailMessageTemplate] = useState<string>(
    "Dear {{name}},\n\nGreetings from Akash Technolabs! Please find attached your official {{title}} for the {{position}} ({{technology}}) program scheduled from {{commencement_date}} to {{continue_until_date}}.\n\nWe look forward to your valued contribution and wish you a productive journey with our team."
  );
  const [attachPdfToEmail, setAttachPdfToEmail] = useState<boolean>(true);
  const [includeLetterBodyInEmail, setIncludeLetterBodyInEmail] = useState<boolean>(false);

  const [emailProviderStatus, setEmailProviderStatus] = useState<EmailProviderStatus | null>(null);
  const [smtpOverride, setSmtpOverride] = useState<SmtpSenderOverride | null>(null);

  const validEmailCandidateCount = useMemo(
    () => candidates.filter((c) => isValidEmailAddress(c.recipientEmail)).length,
    [candidates]
  );
  const placeholderEmailCandidateCount = useMemo(
    () => candidates.filter((c) => isPlaceholderEmailDomain(c.recipientEmail)).length,
    [candidates]
  );
  const deliverableEmailCandidateCount = useMemo(
    () => candidates.filter((c) => isDeliverableEmailAddress(c.recipientEmail)).length,
    [candidates]
  );
  const [emailDispatchProgress, setEmailDispatchProgress] = useState<{
    current: number;
    total: number;
    currentCandidate: string;
    currentEmail: string;
    status: "SENDING" | "DONE" | "ERROR";
    results: EmailDeliveryRecord[];
    error?: string;
  } | null>(null);
  const [emailHistory, setEmailHistory] = useState<EmailDeliveryRecord[]>([]);
  const [isLoadingEmailHistory, setIsLoadingEmailHistory] = useState<boolean>(false);
  const [emailHistoryFilter, setEmailHistoryFilter] = useState<"ALL" | "DELIVERED" | "FAILED" | "MISSING_EMAIL">("ALL");
  const [emailHistorySearch, setEmailHistorySearch] = useState<string>("");

  // Dedicated separated refs to prevent any conflicting input clicks
  const spreadsheetInputRef = useRef<HTMLInputElement>(null);
  const spreadsheetReplaceRef = useRef<HTMLInputElement>(null);
  const attachmentInputRef = useRef<HTMLInputElement>(null);
  const prevIsOpenRef = useRef(false);
  const skipFieldReloadRef = useRef(false);

  // Build snapshot combining active candidate with current form state
  const getActiveCandidateSnapshot = (): CandidateLetterRow | undefined => {
    if (!activeCandidate) return undefined;
    const presetObj = UNIVERSITY_PRESETS.find((u) => u.id === universityId);
    const resolvedCollege =
      universityId === "CUSTOM"
        ? customUniversity.trim()
        : universityId === "STANDARD"
        ? ""
        : presetObj?.name || activeCandidate.college || "";

    return {
      ...activeCandidate,
      salutation,
      studentName: studentName || activeCandidate.studentName,
      recipientEmail: recipientEmail || activeCandidate.recipientEmail,
      documentNumber: documentNumber || activeCandidate.documentNumber,
      internshipPosition: internshipPosition || activeCandidate.internshipPosition,
      technology: technology || activeCandidate.technology,
      commencementDate: commencementDate || activeCandidate.commencementDate,
      continueUntilDate: continueUntilDate || activeCandidate.continueUntilDate,
      college: resolvedCollege || undefined,
      university: resolvedCollege || undefined,
      letterDate: activeCandidate.letterDate || letterDate,
      purpose: purpose || activeCandidate.purpose,
    };
  };

  // Resolve exact letter body & title for any candidate (respecting Individual > All > Official Template)
  const resolveLetterForCandidate = (
    cand: CandidateLetterRow,
    opts?: { universityOverrideId?: string; customUniOverride?: string; dateOverride?: string; purposeOverride?: string }
  ): { title: string; fullText: string; isCustom: boolean } => {
    const candDate = cand.letterDate || opts?.dateOverride || letterDate;
    const candCollege = cand.college || cand.university || opts?.customUniOverride || "";
    const resolvedUniId = candCollege
      ? resolveUniversityPresetId(candCollege)
      : opts?.universityOverrideId || "STANDARD";
    const templateDef = LETTER_TEMPLATES.find((t) => t.key === templateKey);
    const baseTitle =
      individualCustomTitles[cand.id] || letterTitle || templateDef?.defaultTitle || "INTERNSHIP OFFER LETTER";

    const indBody = individualCustomBodies[cand.id];
    if (indBody !== undefined) {
      return {
        title: baseTitle,
        fullText: interpolateCustomTemplate(indBody, cand, {
          templateKey,
          letterDate: candDate,
          title: baseTitle,
          signatoryName,
          signatoryRole,
          universityId: resolvedUniId,
          purpose: cand.purpose || opts?.purposeOverride || purpose,
        }),
        isCustom: true,
      };
    }

    if (hasGlobalCustomEdit && globalCustomTemplate.trim()) {
      return {
        title: baseTitle,
        fullText: interpolateCustomTemplate(globalCustomTemplate, cand, {
          templateKey,
          letterDate: candDate,
          title: baseTitle,
          signatoryName,
          signatoryRole,
          universityId: resolvedUniId,
          purpose: cand.purpose || opts?.purposeOverride || purpose,
        }),
        isCustom: true,
      };
    }

    const generated = generateLetterContent({
      templateKey,
      salutation: cand.salutation || (isFemaleCandidate(cand.studentName) ? "Ms." : "Mr."),
      studentName: cand.studentName,
      internshipPosition: cand.internshipPosition || "Software Engineering Intern",
      technology: cand.technology || deriveTrackTechnology(cand.internshipPosition),
      commencementDate: cand.commencementDate || "1st June 2026",
      continueUntilDate: cand.continueUntilDate || "30th November 2026",
      letterDate: candDate,
      universityId: resolvedUniId,
      customUniversity: candCollege,
      purpose: cand.purpose || opts?.purposeOverride || purpose,
      signatoryName,
      signatoryRole,
    });
    return {
      title: individualCustomTitles[cand.id] || generated.title,
      fullText: generated.fullText,
      isCustom: false,
    };
  };

  // Completely reset bulk modal state to fresh upload/drag & drop screen
  const handleResetToUpload = () => {
    const today = getTodayFormattedDDMMYYYY();
    setModalStage("UPLOAD");
    setCandidates([]);
    setSelectedFileName("");
    setActiveCandidateIndex(0);
    setStatusMessage(null);
    setFileError(null);
    setIsParsing(false);
    setIsDragging(false);
    setEditScope("ALL");
    setHasGlobalCustomEdit(false);
    setGlobalCustomTemplate("");
    setIndividualCustomBodies({});
    setIndividualCustomTitles({});
    setGlobalLetterDate(today);
    setLetterDate(today);
    setDocumentNumber("");
    setAttachedFile(null);
    setPastedRawText("");
    if (spreadsheetInputRef.current) spreadsheetInputRef.current.value = "";
    if (spreadsheetReplaceRef.current) spreadsheetReplaceRef.current.value = "";
  };

  const handleClose = () => {
    handleResetToUpload();
    onClose();
  };

  const fetchEmailHistory = async () => {
    setIsLoadingEmailHistory(true);
    try {
      const res = await fetch("/api/admin/documents/send-email");
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.history)) {
          setEmailHistory(data.history);
        }
        if (data.providerStatus) {
          setEmailProviderStatus(data.providerStatus);
        }
      }
    } catch {
      // Non-blocking
    } finally {
      setIsLoadingEmailHistory(false);
    }
  };

  // Reset stage to fresh UPLOAD screen whenever modal opens fresh
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      handleResetToUpload();
      fetchEmailHistory();
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  // Sync active candidate fields into form state when switching candidate or reloading roster
  useEffect(() => {
    if (!activeCandidate) return;
    if (skipFieldReloadRef.current) {
      skipFieldReloadRef.current = false;
      return;
    }

    setSalutation(activeCandidate.salutation || (isFemaleCandidate(activeCandidate.studentName) ? "Ms." : "Mr."));
    setStudentName(activeCandidate.studentName || "");
    setRecipientEmail(activeCandidate.recipientEmail || "");
    setDocumentNumber(activeCandidate.documentNumber || "");
    setInternshipPosition(activeCandidate.internshipPosition || "Software Engineering Intern");
    setTechnology(activeCandidate.technology || deriveTrackTechnology(activeCandidate.internshipPosition));
    setCommencementDate(activeCandidate.commencementDate || "1st June 2026");
    setContinueUntilDate(activeCandidate.continueUntilDate || "30th November 2026");
    setLetterDate(activeCandidate.letterDate || globalLetterDate);
    if (activeCandidate.purpose) setPurpose(activeCandidate.purpose);

    const candCol = activeCandidate.college || activeCandidate.university || "";
    const resolvedUni = resolveUniversityPresetId(candCol);
    setUniversityId(resolvedUni);
    setCustomUniversity(resolvedUni === "CUSTOM" ? candCol : "");

    if (individualCustomBodies[activeCandidate.id] !== undefined) {
      setEditScope("INDIVIDUAL");
    }
  }, [activeCandidateIndex, candidates]);

  // Synchronize live document body whenever active candidate, template, university, variables, or scope template change
  useEffect(() => {
    if (!activeCandidate) return;
    if (skipNextBodySyncRef.current) {
      skipNextBodySyncRef.current = false;
      return;
    }

    const snapshot = getActiveCandidateSnapshot() || activeCandidate;
    const resolved = resolveLetterForCandidate(snapshot, {
      universityOverrideId: universityId,
      customUniOverride: customUniversity,
      dateOverride: letterDate,
      purposeOverride: purpose,
    });
    setLetterTitle(resolved.title);
    setDescription(resolved.fullText);
  }, [
    templateKey,
    universityId,
    customUniversity,
    salutation,
    studentName,
    documentNumber,
    internshipPosition,
    technology,
    commencementDate,
    continueUntilDate,
    letterDate,
    purpose,
    activeCandidateIndex,
    activeCandidate?.id,
    hasGlobalCustomEdit,
    globalCustomTemplate,
    individualCustomBodies,
    individualCustomTitles,
    signatoryName,
    signatoryRole,
  ]);

  // Apply body edit according to selected editScope ("ALL" vs "INDIVIDUAL")
  const handleBodyEdit = (newText: string) => {
    skipNextBodySyncRef.current = true;
    setDescription(newText);

    const snapshot = getActiveCandidateSnapshot();
    if (!snapshot) return;

    if (editScope === "INDIVIDUAL") {
      setIndividualCustomBodies((prev) => ({
        ...prev,
        [snapshot.id]: newText,
      }));
    } else {
      const parameterized = parameterizeCustomTemplate(newText, snapshot, {
        letterDate,
        universityId,
        customUniversity,
        signatoryName,
        signatoryRole,
      });
      setGlobalCustomTemplate(parameterized);
      setHasGlobalCustomEdit(true);
      if (individualCustomBodies[snapshot.id] !== undefined) {
        setIndividualCustomBodies((prev) => {
          const next = { ...prev };
          delete next[snapshot.id];
          return next;
        });
      }
    }
  };

  // Switch between "For All Candidates" and "For This Individual Only"
  const handleSwitchEditScope = (nextScope: "ALL" | "INDIVIDUAL") => {
    setEditScope(nextScope);
    const snapshot = getActiveCandidateSnapshot();
    if (!snapshot) return;

    if (nextScope === "ALL") {
      const indText = individualCustomBodies[snapshot.id];
      const textToShare = indText !== undefined ? indText : description;
      if (indText !== undefined || hasGlobalCustomEdit) {
        const parameterized = parameterizeCustomTemplate(textToShare, snapshot, {
          letterDate,
          universityId,
          customUniversity,
          signatoryName,
          signatoryRole,
        });
        setGlobalCustomTemplate(parameterized);
        setHasGlobalCustomEdit(true);
        if (indText !== undefined) {
          setIndividualCustomBodies((prev) => {
            const next = { ...prev };
            delete next[snapshot.id];
            return next;
          });
        }
      }
    } else {
      if (individualCustomBodies[snapshot.id] === undefined && isCustomEdited) {
        setIndividualCustomBodies((prev) => ({
          ...prev,
          [snapshot.id]: description,
        }));
      }
    }
  };

  // Reset active individual or all templates back to official template
  const handleResetToOfficialTemplate = () => {
    if (editScope === "INDIVIDUAL" && activeCandidate && individualCustomBodies[activeCandidate.id] !== undefined) {
      setIndividualCustomBodies((prev) => {
        const next = { ...prev };
        delete next[activeCandidate.id];
        return next;
      });
      setIndividualCustomTitles((prev) => {
        const next = { ...prev };
        delete next[activeCandidate.id];
        return next;
      });
    } else {
      setHasGlobalCustomEdit(false);
      setGlobalCustomTemplate("");
      if (activeCandidate && individualCustomBodies[activeCandidate.id] !== undefined) {
        setIndividualCustomBodies((prev) => {
          const next = { ...prev };
          delete next[activeCandidate.id];
          return next;
        });
      }
    }
  };

  // Apply smart editor toolbar action and preserve selection cleanly
  const runEditorAction = (actionFn: (val: string, start: number, end: number) => TextEditResult) => {
    const el = bodyTextareaRef.current;
    const start = el?.selectionStart ?? description.length;
    const end = el?.selectionEnd ?? description.length;
    const res = actionFn(description, start, end);
    handleBodyEdit(res.nextText);
    setTimeout(() => {
      if (bodyTextareaRef.current) {
        bodyTextareaRef.current.focus();
        bodyTextareaRef.current.setSelectionRange(res.selectionStart, res.selectionEnd);
      }
    }, 0);
  };

  // Template switch handler
  const handleTemplateSelect = (key: LetterTemplateKey) => {
    setTemplateKey(key);
    const tmpl = LETTER_TEMPLATES.find((t) => t.key === key);
    if (tmpl) {
      setLetterTitle(tmpl.defaultTitle);
    }
    setHasGlobalCustomEdit(false);
    setGlobalCustomTemplate("");
    setIndividualCustomBodies({});
    setIndividualCustomTitles({});
  };

  // University switch handler
  const handleUniversitySelect = (uId: string) => {
    setUniversityId(uId);
  };

  // Predefined Track Quick Select
  const handleTrackSelect = (trk: PredefinedTrack) => {
    setInternshipPosition(trk.position);
    setTechnology(trk.technology);
    updateActiveCandidateField({
      internshipPosition: trk.position,
      technology: trk.technology,
    });
  };

  // Update current active candidate in memory without triggering full form reload
  const updateActiveCandidateField = (patch: Partial<CandidateLetterRow>) => {
    skipFieldReloadRef.current = true;
    setCandidates((prev) =>
      prev.map((c, i) => (i === activeCandidateIndex ? { ...c, ...patch } : c))
    );
  };

  // Process File Buffer for parsing
  const processSpreadsheetFile = async (file: File) => {
    setIsParsing(true);
    setFileError(null);
    setSelectedFileName(file.name);

    try {
      const buffer = await file.arrayBuffer();
      const parsedRows = parseCandidateSpreadsheet(buffer);
      if (parsedRows.length === 0) {
        throw new Error("No candidate records found in the uploaded file.");
      }
      setCandidates(parsedRows);
      setActiveCandidateIndex(0);
      setEditScope("ALL");
      setHasGlobalCustomEdit(false);
      setGlobalCustomTemplate("");
      setIndividualCustomBodies({});
      setIndividualCustomTitles({});
      setModalStage("STUDIO");
      setViewMode("SPLIT");
      setStatusMessage({
        type: "success",
        text: `Successfully imported ${parsedRows.length} candidates from "${file.name}"!`,
      });
    } catch (err: any) {
      setFileError(err.message || "Failed to parse file. Please verify column headers.");
      setStatusMessage({
        type: "error",
        text: err.message || "Error parsing spreadsheet file.",
      });
    } finally {
      setIsParsing(false);
      if (spreadsheetInputRef.current) spreadsheetInputRef.current.value = "";
      if (spreadsheetReplaceRef.current) spreadsheetReplaceRef.current.value = "";
    }
  };

  // Drag & Drop Handlers
  const handleDragEnter = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processSpreadsheetFile(file);
    }
  };

  // Download Sample Spreadsheet
  const handleDownloadSample = () => {
    const buffer = generateSampleCandidateSpreadsheet();
    const blob = new Blob([buffer as unknown as BlobPart], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "Akash_Letter_Generation_Sample_Template.xlsx";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // Load Demo / Sample Candidates Roster
  const handleLoadSampleRoster = () => {
    try {
      const sampleBuffer = generateSampleCandidateSpreadsheet();
      const sampleRows = parseCandidateSpreadsheet(sampleBuffer);
      setCandidates(sampleRows);
      setSelectedFileName("Akash_Sample_Roster.xlsx");
      setActiveCandidateIndex(0);
      setEditScope("ALL");
      setHasGlobalCustomEdit(false);
      setGlobalCustomTemplate("");
      setIndividualCustomBodies({});
      setIndividualCustomTitles({});
      setModalStage("STUDIO");
      setViewMode("SPLIT");
      setStatusMessage({
        type: "success",
        text: "Loaded 5 demo candidates for instant testing & letterhead preview!",
      });
    } catch (err: any) {
      setFileError(err.message || "Failed to load sample roster.");
    }
  };

  // Paste & Sanitize Draft Handler
  const handleApplyPastedText = (interpolate: boolean) => {
    if (!pastedRawText.trim()) return;

    if (interpolate && activeCandidate) {
      const result = cleanAndSanitizePastedText(pastedRawText, {
        salutation,
        studentName,
        internshipPosition: internshipPosition || "AI/ML Intern",
        technology: technology || "AI/ML Systems",
        commencementDate: commencementDate || "[Joining Date]",
        continueUntilDate: continueUntilDate || "[End Date]",
        letterDate,
        mentorName: mentorName || "Dr. Rajesh Vaghela (Tech Lead)",
        mentorDesignation: mentorDesignation || "Senior Technical Project Guide",
      });

      if (result.detectedTitle) setLetterTitle(result.detectedTitle.toUpperCase());
      if (result.detectedDate) setLetterDate(result.detectedDate);
      handleBodyEdit(result.cleanedText);
    } else {
      handleBodyEdit(pastedRawText.trim());
    }

    setPastedRawText("");
  };

  // File Attachment / Text Import
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isTextFile =
      file.name.endsWith(".txt") || file.name.endsWith(".md") || file.type.startsWith("text/");

    if (isTextFile) {
      const reader = new FileReader();
      reader.onload = (event) => {
        const rawText = event.target?.result as string;
        if (rawText && activeCandidate) {
          const result = cleanAndSanitizePastedText(rawText, {
            salutation,
            studentName,
            internshipPosition,
            technology,
            commencementDate,
            continueUntilDate,
            letterDate,
            mentorName,
            mentorDesignation,
          });
          if (result.detectedTitle) setLetterTitle(result.detectedTitle.toUpperCase());
          handleBodyEdit(result.cleanedText);
          setStatusMessage({
            type: "success",
            text: `Imported and sanitized text draft from "${file.name}" (${editScope === "ALL" ? "applied to all candidates" : "applied to active candidate"})!`,
          });
        }
      };
      reader.readAsText(file);
    } else {
      setStatusMessage({
        type: "success",
        text: `Attached file "${file.name}" (${(file.size / 1024).toFixed(1)} KB) to official document records.`,
      });
    }

    const uploadedAt = new Date().toISOString();
    setAttachedFile({
      name: file.name,
      size: file.size,
      type: file.type || "application/octet-stream",
      uploadedAt,
    });

    readFileBase64ForEmail(file).then(({ base64Content, exceedsLimit }) => {
      if (exceedsLimit) {
        if (!isTextFile) {
          setStatusMessage({
            type: "success",
            text: `Attached "${file.name}" to document metadata (files over 4 MB cannot be embedded directly inside bulk email payloads).`,
          });
        }
        return;
      }
      if (base64Content) {
        setAttachedFile((prev) =>
          prev && prev.name === file.name && prev.uploadedAt === uploadedAt
            ? { ...prev, base64Content }
            : prev
        );
      }
    });
  };

  // Download Single PDF for Active Candidate
  const handleDownloadSinglePdf = async () => {
    if (!activeCandidate) return;
    setIsDownloadingSinglePdf(true);
    try {
      const snapshot = getActiveCandidateSnapshot() || activeCandidate;
      await downloadAkashOfferLetterPdf({
        salutation: snapshot.salutation,
        studentName: snapshot.studentName,
        internshipPosition: snapshot.internshipPosition,
        technology: snapshot.technology,
        commencementDate: snapshot.commencementDate,
        continueUntilDate: snapshot.continueUntilDate,
        letterDate: snapshot.letterDate || letterDate,
        documentNumber: snapshot.documentNumber,
        title: letterTitle,
        customDescription: description,
        isCustomEdited,
        templateType: templateKey,
        universityId,
        customUniversity: snapshot.college || customUniversity,
        purpose: snapshot.purpose || purpose,
        signatoryName,
        signatoryRole,
        attachedFile: attachedFile ? { name: attachedFile.name, size: attachedFile.size } : undefined,
      });
    } catch (err) {
      console.error("Single PDF download failed:", err);
    } finally {
      setIsDownloadingSinglePdf(false);
    }
  };

  // Trigger Bulk Generation & ZIP Packaging
  const handleExecuteBulkGeneration = async () => {
    if (candidates.length === 0) return;

    setGenerationProgress({
      current: 0,
      total: candidates.length,
      candidateName: "Initializing Generator Engine...",
      status: "GENERATING",
    });

    try {
      const templateDef = LETTER_TEMPLATES.find((t) => t.key === templateKey);
      const options: BulkGenerationOptions = {
        templateKey,
        letterDate: globalLetterDate || letterDate,
        title: hasGlobalCustomEdit
          ? letterTitle || templateDef?.defaultTitle
          : templateDef?.defaultTitle || letterTitle,
        customDescriptionTemplate: hasGlobalCustomEdit ? globalCustomTemplate : undefined,
        individualCustomDescriptions:
          Object.keys(individualCustomBodies).length > 0 ? individualCustomBodies : undefined,
        individualCustomTitles:
          Object.keys(individualCustomTitles).length > 0 ? individualCustomTitles : undefined,
        signatoryName,
        signatoryRole,
        universityId,
        purpose,
        saveToRegistry,
      };

      const result = await generateBulkLettersZip(candidates, options, (progress) => {
        setGenerationProgress(progress);
      });

      setGeneratedZipBlob(result.zipBlob);
      setGeneratedZipFilename(result.zipFilename);

      // Trigger immediate download of the ZIP file
      const url = URL.createObjectURL(result.zipBlob);
      const a = document.createElement("a");
      a.href = url;
      a.download = result.zipFilename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 2000);

      // If saveToRegistry is enabled, register into backend store
      if (saveToRegistry) {
        try {
          await fetch("/api/admin/documents/bulk-generate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ candidates, options }),
          });
          if (onSuccess) onSuccess();
        } catch (err) {
          console.warn("Backend registration error:", err);
        }
      }
    } catch (err: any) {
      setGenerationProgress({
        current: 0,
        total: candidates.length,
        candidateName: "Generation Failed",
        status: "ERROR",
        error: err.message || "Failed to generate bulk letters.",
      });
    }
  };

  // Send customized letters + PDF attachments to each candidate's Excel email ID
  const handleSendBulkEmails = async (targetList?: CandidateLetterRow[]) => {
    const queue = targetList && targetList.length > 0 ? targetList : candidates;
    if (queue.length === 0) return;

    const batchId = `batch_${Date.now()}`;
    const templateDef = LETTER_TEMPLATES.find((t) => t.key === templateKey);
    const options: BulkGenerationOptions = {
      templateKey,
      letterDate: globalLetterDate || letterDate,
      title: hasGlobalCustomEdit
        ? letterTitle || templateDef?.defaultTitle
        : templateDef?.defaultTitle || letterTitle,
      customDescriptionTemplate: hasGlobalCustomEdit ? globalCustomTemplate : undefined,
      individualCustomDescriptions:
        Object.keys(individualCustomBodies).length > 0 ? individualCustomBodies : undefined,
      individualCustomTitles:
        Object.keys(individualCustomTitles).length > 0 ? individualCustomTitles : undefined,
      signatoryName,
      signatoryRole,
      universityId,
      purpose,
      saveToRegistry,
    };

    const collected: EmailDeliveryRecord[] = [];
    setEmailDispatchProgress({
      current: 0,
      total: queue.length,
      currentCandidate: queue[0].studentName,
      currentEmail: queue[0].recipientEmail || "No email provided",
      status: "SENDING",
      results: [],
    });

    try {
      for (let i = 0; i < queue.length; i++) {
        const cand = queue[i];
        setEmailDispatchProgress({
          current: i + 1,
          total: queue.length,
          currentCandidate: cand.studentName,
          currentEmail: cand.recipientEmail || "No email provided",
          status: "SENDING",
          results: [...collected],
        });

        try {
          const res = await fetch("/api/admin/documents/send-email", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              candidates: [cand],
              options,
              emailOptions: {
                subjectTemplate: emailSubjectTemplate,
                messageTemplate: emailMessageTemplate,
                attachPdf: attachPdfToEmail,
                includeLetterBodyInEmail,
                extraAttachments:
                  attachUploadedFileToEmail && attachedFile?.base64Content
                    ? [
                        {
                          filename: attachedFile.name,
                          base64Content: attachedFile.base64Content,
                          contentType: attachedFile.type,
                        },
                      ]
                    : undefined,
                smtpOverride: smtpOverride || undefined,
              },
              batchId,
            }),
          });

          const data = await res.json().catch(() => ({}));
          if (res.ok && Array.isArray(data.results) && data.results.length > 0) {
            collected.push(data.results[0]);
          } else {
            collected.push({
              id: `mail_err_${Date.now()}_${i}`,
              batchId,
              candidateId: cand.id,
              candidateName: `${cand.salutation} ${cand.studentName}`,
              recipientEmail: cand.recipientEmail || "",
              documentNumber: cand.documentNumber,
              documentTitle: options.title || "INTERNSHIP OFFER LETTER",
              templateType: String(templateKey),
              emailSubject: emailSubjectTemplate,
              emailMessage: emailMessageTemplate,
              status: "FAILED",
              provider: "NONE",
              errorMessage: data?.error || `HTTP ${res.status} dispatch failure.`,
              sentBy: "Admin",
              sentAt: new Date().toISOString(),
            });
          }
        } catch (netErr: any) {
          collected.push({
            id: `mail_net_${Date.now()}_${i}`,
            batchId,
            candidateId: cand.id,
            candidateName: `${cand.salutation} ${cand.studentName}`,
            recipientEmail: cand.recipientEmail || "",
            documentNumber: cand.documentNumber,
            documentTitle: options.title || "INTERNSHIP OFFER LETTER",
            templateType: String(templateKey),
            emailSubject: emailSubjectTemplate,
            emailMessage: emailMessageTemplate,
            status: "FAILED",
            provider: "NONE",
            errorMessage: netErr?.message || "Network error during dispatch.",
            sentBy: "Admin",
            sentAt: new Date().toISOString(),
          });
        }
      }

      setEmailDispatchProgress({
        current: queue.length,
        total: queue.length,
        currentCandidate: "Complete",
        currentEmail: "",
        status: "DONE",
        results: collected,
      });

      const delivered = collected.filter((r) => r.status === "DELIVERED" || r.status === "SENT").length;
      const failed = collected.length - delivered;
      setStatusMessage({
        type: failed === 0 ? "success" : "error",
        text:
          failed === 0
            ? `Successfully delivered all ${delivered} official letter email${delivered === 1 ? "" : "s"}!`
            : `Email Dispatch Finished: ${delivered} delivered, ${failed} failed or missing email. Review details in Email History.`,
      });

      await fetchEmailHistory();
      if (saveToRegistry && onSuccess) onSuccess();
    } catch (err: any) {
      setEmailDispatchProgress({
        current: collected.length,
        total: queue.length,
        currentCandidate: "Dispatch Interrupted",
        currentEmail: "",
        status: "ERROR",
        results: collected,
        error: err?.message || "Email dispatch failed.",
      });
    }
  };

  // Filtered Candidates in Roster View
  const filteredCandidates = useMemo(() => {
    if (!searchQuery.trim()) return candidates;
    const q = searchQuery.toLowerCase();
    return candidates.filter(
      (c) =>
        c.studentName.toLowerCase().includes(q) ||
        c.technology.toLowerCase().includes(q) ||
        c.internshipPosition.toLowerCase().includes(q) ||
        (c.college && c.college.toLowerCase().includes(q)) ||
        (c.recipientEmail && c.recipientEmail.toLowerCase().includes(q))
    );
  }, [candidates, searchQuery]);

  // Candidate Roster Actions
  const handleStartInlineEdit = (cand: CandidateLetterRow) => {
    setEditingCandidateId(cand.id);
    setEditCandidateData({ ...cand });
  };

  const handleSaveInlineEdit = () => {
    if (!editingCandidateId) return;
    setCandidates((prev) =>
      prev.map((c) => (c.id === editingCandidateId ? ({ ...c, ...editCandidateData } as CandidateLetterRow) : c))
    );
    setEditingCandidateId(null);
    setEditCandidateData({});
  };

  const handleDeleteCandidate = (id: string) => {
    setCandidates((prev) => {
      const next = prev.filter((c) => c.id !== id);
      if (activeCandidateIndex >= next.length) {
        setActiveCandidateIndex(Math.max(0, next.length - 1));
      }
      return next;
    });
  };

  const handleAddNewCandidate = () => {
    const newCand: CandidateLetterRow = {
      id: `cand_manual_${Date.now()}`,
      studentName: "New Candidate",
      salutation: "Mr.",
      internshipPosition: "Software Engineering Intern",
      technology: "Full Stack Web Development",
      commencementDate: "1st June 2026",
      continueUntilDate: "30th November 2026",
      college: "Gujarat Technological University",
    };
    setCandidates((prev) => [newCand, ...prev]);
    setActiveCandidateIndex(0);
    handleStartInlineEdit(newCand);
  };

  const previewKeywords = [
    `${salutation} ${studentName}`.trim(),
    studentName.trim(),
    "Akash Technolabs",
    internshipPosition.trim(),
    technology.trim(),
    commencementDate.trim(),
    continueUntilDate.trim(),
    "Internship Completion Certificate",
  ].filter(Boolean);

  // Render the authentic A4 Letterhead sheet (used in Split Studio and Full Preview)
  // FIXED: No overflow-hidden on outer card, ample bottom padding so the footer banner is 100% visible and NEVER clipped
  const renderLetterheadSheet = (isSplitView: boolean = false) => (
    <div
      id="akash-bulk-letterhead-sheet"
      className={`relative bg-white mx-auto w-full ${
        isSplitView
          ? "max-w-[720px] px-6 sm:px-10 pt-6 sm:pt-10 pb-8 sm:pb-12"
          : "max-w-[800px] px-8 sm:px-14 pt-8 sm:pt-14 pb-10 sm:pb-16"
      } shadow-xl border border-slate-300 rounded-sm text-slate-900 select-text transition-all`}
      style={{ minHeight: isSplitView ? "1060px" : "1140px" }}
    >
      {/* Center Dual-Tone Translucent Watermark matching authentic PDF */}
      <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-0 overflow-hidden">
        <img
          src={AKASH_WATERMARK_BASE64}
          alt="Akash Technolabs Official Watermark"
          className="w-[280px] max-w-[85%] object-contain select-none pointer-events-none"
          style={{ opacity: 0.12 }}
        />
      </div>

      <div
        className="relative z-10 flex flex-col justify-between"
        style={{ minHeight: isSplitView ? "980px" : "1040px" }}
      >
        <div>
          {/* Header with Official Akash Technolabs Banner */}
          <div className="pb-3">
            <img
              src={AKASH_HEADER_BASE64}
              alt="Akash Technolabs Official Banner"
              className="w-full object-contain select-none block"
            />
          </div>

          {/* Right-aligned Date */}
          <div className="text-right text-xs sm:text-sm font-medium text-slate-900 pr-1 pt-1 pb-4">
            <span>Date :{letterDate}</span>
          </div>

          {/* Centered Bold Underlined Title */}
          <div className="text-center pt-1 pb-6">
            <h1 className="text-base sm:text-lg lg:text-xl font-bold tracking-wider text-slate-900 uppercase underline underline-offset-4 decoration-slate-900 decoration-1">
              {letterTitle}
            </h1>
          </div>

          {/* Dynamic Formatted Body Text with Markdown Tokenization */}
          <div className="space-y-4 text-xs sm:text-[13px] leading-relaxed text-slate-800 font-normal text-justify">
            {description.split(/\n\s*\n/).map((para, pIdx) => {
              const trimmed = para.trim();
              if (!trimmed) return null;

              // Filter out redundant elements that are already part of official letterhead
              const cleanLine = trimmed.replace(/^\*\*|\*\*$/g, "").replace(/^<b>|<\/b>$/gi, "").trim();
              if (/^akash\s*technolabs$/i.test(cleanLine)) return null;
              if (cleanLine.toUpperCase() === letterTitle.toUpperCase()) return null;
              if (/^date\s*:/i.test(cleanLine)) return null;
              if (/^for\s*akash\s*technolabs$/i.test(cleanLine)) return null;
              if (/^authorized\s*signatory$/i.test(cleanLine)) return null;

              if (/^(\*\*)?TO WHOMSOEVER IT MAY CONCERN(\*\*)?$/i.test(trimmed)) {
                return (
                  <p key={pIdx} className="font-bold text-slate-900 tracking-wide text-sm py-1">
                    TO WHOMSOEVER IT MAY CONCERN
                  </p>
                );
              }

              if (
                /^(\*\*)?To,/i.test(trimmed) ||
                /^(\*\*)?Subject:/i.test(trimmed) ||
                /^(\*\*)?Dear\s/i.test(trimmed)
              ) {
                const lines = trimmed.split("\n");
                return (
                  <div key={pIdx} className="space-y-1 py-1">
                    {lines.map((l, lIdx) => {
                      const isSubj = l.toLowerCase().includes("subject:");
                      const isTo = l.toLowerCase().includes("to,");
                      const tokens = tokenizeMarkdown(l, previewKeywords);
                      return (
                        <p
                          key={lIdx}
                          className={isSubj || isTo ? "font-bold text-slate-900" : "text-slate-800"}
                        >
                          {tokens.map((tok, tIdx) => (
                            <span
                              key={tIdx}
                              className={
                                tok.highlight
                                  ? "bg-amber-100 text-slate-900 font-bold px-0.5 rounded-xs"
                                  : tok.bold || isSubj || isTo
                                  ? "font-bold text-slate-900"
                                  : ""
                              }
                            >
                              {tok.text}
                            </span>
                          ))}
                        </p>
                      );
                    })}
                  </div>
                );
              }

              if (trimmed.includes("• ") || trimmed.includes("- ")) {
                const lines = trimmed.split("\n");
                return (
                  <div key={pIdx} className="space-y-1.5">
                    {lines.map((l, lIdx) => {
                      const lTrim = l.trim();
                      if (lTrim.startsWith("• ") || lTrim.startsWith("- ")) {
                        const bulletText = lTrim.replace(/^[•\-]\s*/, "");
                        const bTokens = tokenizeMarkdown(bulletText, previewKeywords);
                        return (
                          <div key={lIdx} className="flex items-start gap-2 pl-4 text-slate-800">
                            <span className="font-bold text-slate-900">•</span>
                            <span>
                              {bTokens.map((tok, tIdx) =>
                                tok.highlight ? (
                                  <mark key={tIdx} className="bg-amber-100 text-slate-900 font-bold px-0.5 rounded-xs">
                                    {tok.text}
                                  </mark>
                                ) : tok.bold ? (
                                  <strong key={tIdx} className="font-bold text-slate-900">
                                    {tok.text}
                                  </strong>
                                ) : tok.italic ? (
                                  <em key={tIdx} className="italic text-slate-800">
                                    {tok.text}
                                  </em>
                                ) : (
                                  <span key={tIdx}>{tok.text}</span>
                                )
                              )}
                            </span>
                          </div>
                        );
                      }
                      const lTokens = tokenizeMarkdown(lTrim, previewKeywords);
                      return (
                        <p key={lIdx}>
                          {lTokens.map((tok, tIdx) =>
                            tok.highlight ? (
                              <mark key={tIdx} className="bg-amber-100 text-slate-900 font-bold px-0.5 rounded-xs">
                                {tok.text}
                              </mark>
                            ) : tok.bold ? (
                              <strong key={tIdx} className="font-bold text-slate-900">
                                {tok.text}
                              </strong>
                            ) : tok.italic ? (
                              <em key={tIdx} className="italic text-slate-800">
                                {tok.text}
                              </em>
                            ) : (
                              <span key={tIdx}>{tok.text}</span>
                            )
                          )}
                        </p>
                      );
                    })}
                  </div>
                );
              }

              const isIntroIndent = trimmed.startsWith("This is to inform");
              const tokens = tokenizeMarkdown(trimmed, previewKeywords);

              return (
                <p key={pIdx} className={isIntroIndent ? "indent-6" : ""}>
                  {tokens.map((tok, tIdx) =>
                    tok.highlight ? (
                      <mark key={tIdx} className="bg-amber-100 text-slate-900 font-bold px-0.5 rounded-xs">
                        {tok.text}
                      </mark>
                    ) : tok.bold ? (
                      <strong key={tIdx} className="font-bold text-slate-900">
                        {tok.text}
                      </strong>
                    ) : tok.italic ? (
                      <em key={tIdx} className="italic text-slate-800">
                        {tok.text}
                      </em>
                    ) : (
                      <span key={tIdx}>{tok.text}</span>
                    )
                  )}
                </p>
              );
            })}
          </div>

          {/* Official Attachment Badge */}
          {attachedFile && (
            <div className="mt-5 p-2.5 rounded-xl border border-dashed border-blue-300 bg-blue-50/60 flex items-center justify-between text-xs">
              <div className="flex items-center gap-2 text-slate-800">
                <Paperclip className="w-4 h-4 text-blue-600" />
                <span className="font-semibold">Official Attachment:</span>
                <span className="font-mono text-blue-700">{attachedFile.name}</span>
                <span className="text-slate-500 text-[11px]">({(attachedFile.size / 1024).toFixed(1)} KB)</span>
              </div>
              <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                Verified Attached
              </span>
            </div>
          )}

          {/* Sign-Off Block */}
          <div className="pt-8 space-y-0.5 text-xs sm:text-sm">
            <p className="text-slate-800 font-medium">Sincerely</p>
            <div className="py-1">
              <img
                src={AKASH_STAMP_BASE64}
                alt="Akash Padhiyar CEO Signature & Stamp"
                className="h-16 w-auto object-contain select-none block"
              />
            </div>
            <p className="font-bold text-slate-900 text-sm">{signatoryName}</p>
            <p className="font-medium text-slate-700 text-xs">{signatoryRole}</p>
          </div>
        </div>

        {/* Official Footer Banner - Fully padded and never cut off */}
        <div className="pt-8 mt-auto shrink-0 pb-1">
          <img
            src={AKASH_FOOTER_BASE64}
            alt="Akash Technolabs Official Footer"
            className="w-full object-contain select-none block"
          />
        </div>
      </div>
    </div>
  );



  // Left Column Controls (Streamlined for Bulk Dispatch)
  const renderLeftControls = () => (
    <div className="space-y-5">
      {/* Card 1: Document Template Selection Dropdown */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-3 shadow-2xs">
        <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <span className="w-2.5 h-2.5 rounded-full bg-[#0F4C81]" />
            <span>Select Professional Document Template</span>
          </div>
          <span className="text-[11px] font-mono text-blue-600 font-bold bg-blue-50 border border-blue-200/80 px-2.5 py-0.5 rounded-md">
            {LETTER_TEMPLATES.find((t) => t.key === templateKey)?.shortName || "Offer Letter"}
          </span>
        </div>

        <div className="relative pt-1">
          <select
            value={templateKey}
            onChange={(e) => handleTemplateSelect(e.target.value as LetterTemplateKey)}
            className="w-full text-xs font-bold text-slate-800 bg-white border border-slate-300 rounded-xl px-3 py-2.5 focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-2xs cursor-pointer"
          >
            {LETTER_TEMPLATES.map((tmpl, idx) => (
              <option key={tmpl.key} value={tmpl.key}>
                {tmpl.icon} {idx + 1}. {tmpl.label} ({tmpl.shortName})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Card 2: Spreadsheet Roster Source & Active Candidate Stepper */}
      <div className="bg-white rounded-2xl border border-blue-200/90 p-5 space-y-4 shadow-xs">
        <div className="flex items-center justify-between border-b border-blue-100 pb-2.5">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <FileSpreadsheet className="w-4 h-4 text-[#0F4C81]" />
            <span>Spreadsheet Source &amp; Active Candidate Navigator</span>
          </div>
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
            {candidates.length} Loaded Candidates
          </span>
        </div>

        {/* Candidate Switcher Stepper */}
        {candidates.length > 0 && activeCandidate && (
          <div className="bg-gradient-to-r from-blue-50/90 via-indigo-50/50 to-blue-50/90 p-3.5 rounded-xl border border-blue-200 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex items-center gap-2 w-full sm:w-auto justify-between">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={activeCandidateIndex <= 0}
                onClick={() => setActiveCandidateIndex((prev) => Math.max(0, prev - 1))}
                className="h-8 text-xs font-bold cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4 mr-0.5" /> Prev
              </Button>

              <div className="text-center sm:text-left px-2">
                <p className="text-xs font-black text-slate-900">
                  {activeCandidate.salutation} {activeCandidate.studentName}
                </p>
                <p className="text-[10px] text-slate-600 font-medium">
                  Candidate {activeCandidateIndex + 1} of {candidates.length} • {activeCandidate.internshipPosition}
                </p>
              </div>

              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={activeCandidateIndex >= candidates.length - 1}
                onClick={() => setActiveCandidateIndex((prev) => Math.min(candidates.length - 1, prev + 1))}
                className="h-8 text-xs font-bold cursor-pointer"
              >
                Next <ChevronRight className="w-4 h-4 ml-0.5" />
              </Button>
            </div>

            {/* Quick dropdown jump */}
            <div className="w-full sm:w-auto">
              <select
                value={activeCandidateIndex}
                onChange={(e) => setActiveCandidateIndex(Number(e.target.value))}
                className="w-full sm:w-48 text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                {candidates.map((c, idx) => (
                  <option key={c.id || idx} value={idx}>
                    #{idx + 1}: {c.studentName} ({c.internshipPosition})
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Upload / Replace Spreadsheet Actions with Working Drag-and-Drop */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
          <input
            ref={spreadsheetReplaceRef}
            type="file"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) processSpreadsheetFile(file);
            }}
            accept=".xlsx,.xls,.csv"
            className="hidden"
          />
          <button
            type="button"
            onClick={() => spreadsheetReplaceRef.current?.click()}
            disabled={isParsing}
            className="p-3 rounded-xl border border-dashed border-blue-400 bg-blue-50/50 hover:bg-blue-100/60 text-slate-800 transition-all cursor-pointer flex items-center justify-center gap-2 text-xs font-bold"
          >
            {isParsing ? (
              <Loader2 className="w-4 h-4 animate-spin text-blue-600" />
            ) : (
              <UploadCloud className="w-4 h-4 text-blue-600" />
            )}
            <span>Upload / Replace Excel/CSV</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadSample}
            className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 transition-all cursor-pointer flex items-center justify-center gap-2 text-xs font-bold"
          >
            <Download className="w-4 h-4 text-emerald-600" />
            <span>Download Sample Excel</span>
          </button>
        </div>

        {selectedFileName && (
          <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span>Active Roster: <strong className="text-slate-800">{selectedFileName}</strong> ({candidates.length} records)</span>
          </p>
        )}
      </div>
    </div>
  );



  // Right Column Controls (Matching Screenshots 2, 3, 4)
  const renderRightControls = () => (
    <div className="space-y-5">
      {/* Card 5: Predefined Dynamic Letter Fields */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3">
          <h3 className="text-xs font-bold text-slate-800 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-[#E52329]" />
            Candidate &amp; Practicum Variables (Full Dynamic Control)
          </h3>
          <span className="text-[11px] text-slate-400 font-mono">Official Letterhead Variables</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {/* Letter Date */}
          <DualDateField
            label="Letter Date"
            value={letterDate}
            onChange={(val) => {
              setLetterDate(val);
              setGlobalLetterDate(val);
              updateActiveCandidateField({ letterDate: val });
            }}
            placeholder="DD-MM-YYYY (e.g. 04-11-2026)"
            mode="DD-MM-YYYY"
          />

          {/* Salutation / Gender Selection */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Gender &amp; Salutation <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSalutation("Mr.");
                  updateActiveCandidateField({ salutation: "Mr." });
                }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                  salutation === "Mr."
                    ? "bg-blue-600 text-white border-blue-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span>👨 Male (Mr.)</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSalutation("Ms.");
                  updateActiveCandidateField({ salutation: "Ms." });
                }}
                className={`py-2 px-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 border ${
                  salutation === "Ms."
                    ? "bg-pink-600 text-white border-pink-600 shadow-xs"
                    : "bg-white text-slate-700 border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span>👩 Female (Ms.)</span>
              </button>
            </div>
          </div>

          {/* Student Name */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Student Full Name <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={studentName}
              onChange={(e) => {
                const val = e.target.value;
                const nextSal = isFemaleCandidate(val) ? "Ms." : salutation;
                setStudentName(val);
                if (isFemaleCandidate(val)) setSalutation("Ms.");
                updateActiveCandidateField({ studentName: val, salutation: nextSal });
              }}
              placeholder="e.g. Fenil Patel"
              required
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Recipient Email */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Recipient Student Email
            </label>
            <input
              type="email"
              value={recipientEmail}
              onChange={(e) => {
                setRecipientEmail(e.target.value);
                updateActiveCandidateField({ recipientEmail: e.target.value });
              }}
              placeholder="e.g. fenil.patel@akashtechnolabs.com"
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Document / Reference Number (from Excel or manual) */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Document / Ref No
            </label>
            <input
              type="text"
              value={documentNumber}
              onChange={(e) => {
                setDocumentNumber(e.target.value);
                updateActiveCandidateField({ documentNumber: e.target.value });
              }}
              placeholder="e.g. ID-AKT-2026-01"
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Internship Position */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Internship Position / Role <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={internshipPosition}
              onChange={(e) => {
                const val = e.target.value;
                setInternshipPosition(val);
                const derived = deriveTrackTechnology(val);
                if (derived) setTechnology(derived);
                updateActiveCandidateField({ internshipPosition: val, technology: derived || technology });
              }}
              placeholder="e.g. AI/ML Intern or Python Intern"
              required
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Technology */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Technology Domain <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={technology}
              onChange={(e) => {
                setTechnology(e.target.value);
                updateActiveCandidateField({ technology: e.target.value });
              }}
              placeholder="e.g. AI/ML, Python, PHP / Laravel..."
              required
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* Internship Start Date */}
          <DualDateField
            label="Internship Start Date"
            value={commencementDate}
            onChange={(val) => {
              setCommencementDate(val);
              updateActiveCandidateField({ commencementDate: val });
            }}
            placeholder="Pick date (e.g. 1st June 2026)"
            mode="ORDINAL"
          />

          {/* Internship End Date */}
          <DualDateField
            label="Internship End Date"
            value={continueUntilDate}
            onChange={(val) => {
              setContinueUntilDate(val);
              updateActiveCandidateField({ continueUntilDate: val });
            }}
            placeholder="Pick date (e.g. 30th November 2026)"
            mode="ORDINAL"
          />

          {/* Purpose / Academic Activity */}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Purpose / Academic Activity
            </label>
            <input
              type="text"
              value={purpose}
              onChange={(e) => {
                setPurpose(e.target.value);
                updateActiveCandidateField({ purpose: e.target.value });
              }}
              placeholder="e.g. Semester Practicum & Degree Project"
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          {/* University / College Preset */}
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs font-bold text-slate-700 mb-1">
              College / University Format
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <select
                value={universityId}
                onChange={(e) => {
                  const uId = e.target.value;
                  handleUniversitySelect(uId);
                  const preset = UNIVERSITY_PRESETS.find((u) => u.id === uId);
                  const uniVal = uId === "STANDARD" ? "" : uId === "CUSTOM" ? customUniversity : preset?.name || "";
                  updateActiveCandidateField({ college: uniVal, university: uniVal });
                }}
                className="w-full sm:w-64 text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
              >
                {UNIVERSITY_PRESETS.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.badge} — {u.name}
                  </option>
                ))}
              </select>
              {universityId === "CUSTOM" && (
                <input
                  type="text"
                  value={customUniversity}
                  onChange={(e) => {
                    setCustomUniversity(e.target.value);
                    updateActiveCandidateField({ college: e.target.value, university: e.target.value });
                  }}
                  placeholder="Enter College / University name..."
                  className="flex-1 text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Card 6: Letter Title, Custom Content Source (Paste/Attach), & Mentor Assignment */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Official Document Title <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={letterTitle}
              onChange={(e) => {
                const nextTitle = e.target.value;
                setLetterTitle(nextTitle);
                if (editScope === "INDIVIDUAL" && activeCandidate) {
                  setIndividualCustomTitles((prev) => ({
                    ...prev,
                    [activeCandidate.id]: nextTitle,
                  }));
                }
              }}
              required
              className="w-full text-xs font-bold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Authorized Signatory
            </label>
            <div className="w-full text-xs font-semibold text-slate-700 border border-slate-200 rounded-xl px-3 py-2 bg-slate-50 flex items-center justify-between">
              <span>{signatoryName} ({signatoryRole})</span>
              <span className="text-[10px] text-emerald-600 font-bold bg-emerald-50 px-2 py-0.5 rounded-md">
                Digital Signature &amp; Stamp Attached
              </span>
            </div>
          </div>
        </div>

        {/* Custom Content Source: Dual Switcher (Screenshot 4) */}
        <div className="p-4 sm:p-5 rounded-2xl border-2 border-indigo-200 bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/40 space-y-3.5 shadow-xs transition-all">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-blue-200/70 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <FileUp className="w-4 h-4 text-blue-700" />
                <h4 className="text-xs font-bold text-slate-900">
                  Custom Content Source: Attach Document File or Paste Draft
                </h4>
              </div>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Choose either option: paste custom draft text or upload a document file (.txt, .md, .pdf, .docx)
              </p>
            </div>

            <div className="flex items-center gap-1 bg-white p-1 rounded-xl border border-blue-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setContentAssistantTab("PASTE")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  contentAssistantTab === "PASTE"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>📋 Paste Draft Text</span>
              </button>

              <button
                type="button"
                onClick={() => setContentAssistantTab("ATTACH")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  contentAssistantTab === "ATTACH"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                }`}
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>📎 Attach File / Upload</span>
              </button>
            </div>
          </div>

          {/* TAB 1: PASTE DRAFT TEXT */}
          {contentAssistantTab === "PASTE" && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 bg-white p-3 rounded-xl border border-slate-200">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Mentor Name (for Mentor Assignment Letters)
                  </label>
                  <input
                    type="text"
                    value={mentorName}
                    onChange={(e) => setMentorName(e.target.value)}
                    placeholder="e.g. Dr. Rajesh Vaghela"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 mb-1">
                    Mentor Designation
                  </label>
                  <input
                    type="text"
                    value={mentorDesignation}
                    onChange={(e) => setMentorDesignation(e.target.value)}
                    placeholder="e.g. Senior Technical Lead"
                    className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-300 bg-white text-slate-900 focus:ring-1 focus:ring-blue-500"
                  />
                </div>
              </div>

              <textarea
                rows={5}
                value={pastedRawText}
                onChange={(e) => setPastedRawText(e.target.value)}
                placeholder="Paste your custom letter draft, NOC text, or university format here..."
                className="w-full p-3 text-xs font-sans text-slate-900 bg-white border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 leading-relaxed"
              />

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  disabled={!pastedRawText.trim()}
                  onClick={() => handleApplyPastedText(true)}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 mr-1 text-amber-300" />
                  Apply &amp; Auto-Replace Placeholders
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!pastedRawText.trim()}
                  onClick={() => handleApplyPastedText(false)}
                  className="text-xs font-bold rounded-xl cursor-pointer"
                >
                  Paste Raw Draft (As-Is)
                </Button>

                {pastedRawText && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPastedRawText("")}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    Clear
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: ATTACH FILE / DOCUMENT */}
          {contentAssistantTab === "ATTACH" && (
            <div className="space-y-3 pt-1">
              <input
                ref={attachmentInputRef}
                type="file"
                onChange={handleFileUpload}
                accept=".txt,.md,.doc,.docx,.pdf,image/*"
                className="hidden"
              />

              <div
                onClick={() => attachmentInputRef.current?.click()}
                className="border-2 border-dashed border-blue-300 hover:border-blue-500 bg-white hover:bg-blue-50/50 rounded-2xl p-6 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2"
              >
                <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center shadow-2xs">
                  <Upload className="w-5 h-5" />
                </div>
                <div>
                  <p className="text-xs font-bold text-slate-800">
                    Click to Browse or Drag &amp; Drop Document File
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Supports .txt, .md (auto-imported into letter body), .pdf, .docx, and images
                  </p>
                </div>
              </div>

              {attachedFile && (
                <div className="p-3 bg-white rounded-xl border border-slate-200 shadow-2xs flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center">
                      <Paperclip className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs font-bold text-slate-900">{attachedFile.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {(attachedFile.size / 1024).toFixed(1)} KB • Uploaded just now
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setAttachedFile(null)}
                    className="text-red-500 hover:text-red-700 p-1 rounded-md text-xs font-semibold cursor-pointer"
                    title="Remove attachment"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Card 7: Document Body & Terms (Full Editable Text) with crisp aligned Individual vs For All header */}
        <div className="space-y-2.5">
          <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-2.5 space-y-2">
            {/* Row 1: Title + Status Badges on Left | Reset Action on Right */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0 flex-wrap">
                <label className="text-xs font-bold text-slate-800">
                  Document Body &amp; Terms (Full Editable Text)
                </label>
                {Object.keys(individualCustomBodies).length > 0 && (
                  <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-2 py-0.5 rounded-full">
                    {Object.keys(individualCustomBodies).length} Individual
                  </span>
                )}
                {hasGlobalCustomEdit && (
                  <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full">
                    Global Format
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleResetToOfficialTemplate}
                className="text-[11px] font-semibold text-blue-600 hover:text-blue-700 cursor-pointer flex items-center gap-1 shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5 text-blue-500" />
                <span>
                  {editScope === "INDIVIDUAL" && activeCandidate && individualCustomBodies[activeCandidate.id] !== undefined
                    ? "Reset Individual"
                    : "Reset to Official Template"}
                </span>
              </button>
            </div>

            {/* Row 2: Aligned Scope Segmented Switch + Helper Text */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
              <div
                role="group"
                aria-label="Apply custom body edits scope"
                className="inline-flex items-center bg-white border border-slate-300 rounded-xl p-0.5 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => handleSwitchEditScope("ALL")}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    editScope === "ALL"
                      ? "bg-[#0F4C81] text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>For All ({candidates.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchEditScope("INDIVIDUAL")}
                  className={`px-3 py-1 rounded-lg text-[11px] font-bold transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                    editScope === "INDIVIDUAL"
                      ? "bg-indigo-600 text-white shadow-xs"
                      : "text-slate-600 hover:text-slate-900 hover:bg-slate-50"
                  }`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Individual ({activeCandidate?.studentName?.split(" ")[0] || "Active"})</span>
                </button>
              </div>

              <span className="text-[11px] text-slate-500 font-medium">
                {editScope === "ALL"
                  ? "Edits dynamically sync across all Excel candidates"
                  : `Edits apply only to ${activeCandidate?.studentName || "this candidate"}`}
              </span>
            </div>
          </div>

          <div className="border border-slate-300 rounded-xl overflow-hidden shadow-2xs">
            {/* Full Functional WYSIWYG Markdown Toolbar */}
            <div className="bg-slate-100/90 px-3 py-1.5 border-b border-slate-200 flex flex-wrap items-center gap-1 text-slate-600">
              <button
                type="button"
                onClick={() => runEditorAction((v, s, e) => toggleInlineWrap(v, s, e, "**", "bold text"))}
                title="Bold selected text or word (**text**)"
                className="p-1.5 hover:bg-slate-200 rounded font-bold text-slate-800 text-xs cursor-pointer"
              >
                <Bold className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => runEditorAction((v, s, e) => toggleInlineWrap(v, s, e, "*", "italic text"))}
                title="Italic selected text or word (*text*)"
                className="p-1.5 hover:bg-slate-200 rounded italic text-slate-800 text-xs cursor-pointer"
              >
                <Italic className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => runEditorAction((v, s, e) => toggleBulletLines(v, s, e))}
                title="Toggle bullet points on selected lines"
                className="p-1.5 hover:bg-slate-200 rounded cursor-pointer"
              >
                <List className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-slate-300 mx-1" />
              <button
                type="button"
                onClick={() => runEditorAction((v, s, e) => toggleInlineWrap(v, s, e, "==", "highlighted text"))}
                title="Highlight selected text (==text==)"
                className="p-1.5 hover:bg-slate-200 rounded text-amber-600 cursor-pointer"
              >
                <Highlighter className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => runEditorAction((v) => normalizeBodyFormatting(v))}
                title="Clean & align paragraphs and spacing"
                className="p-1.5 hover:bg-slate-200 rounded cursor-pointer"
              >
                <AlignLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  runEditorAction((v, s, e) =>
                    insertSnippetAtCursor(
                      v,
                      s,
                      e,
                      editScope === "ALL"
                        ? "\n• Role: {{position}} | Track: {{technology}}\n• Duration: {{commencement_date}} to {{continue_until_date}}\n• Reference No: {{document_number}}\n"
                        : `\n• Role: ${internshipPosition || "Intern"} | Track: ${technology || "Technology"}\n• Duration: ${commencementDate} to ${continueUntilDate}\n`
                    )
                  )
                }
                title="Insert structured internship details summary"
                className="p-1.5 hover:bg-slate-200 rounded cursor-pointer"
              >
                <TableIcon className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  runEditorAction((v, s, e) =>
                    insertSnippetAtCursor(v, s, e, "www.akashtechnolabs.com")
                  )
                }
                title="Insert official portal/company link"
                className="p-1.5 hover:bg-slate-200 rounded cursor-pointer"
              >
                <LinkIcon className="w-3.5 h-3.5" />
              </button>
              <span className="w-px h-4 bg-slate-300 mx-1" />
              <button
                type="button"
                onClick={() => setIsBodyExpanded((prev) => !prev)}
                title={isBodyExpanded ? "Collapse editor height" : "Expand editor height"}
                className={`p-1.5 rounded cursor-pointer ${
                  isBodyExpanded ? "bg-blue-100 text-blue-700" : "hover:bg-slate-200"
                }`}
              >
                <Maximize2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowVarBar((prev) => !prev)}
                title="Toggle Excel dynamic field placeholders bar"
                className={`p-1.5 rounded cursor-pointer ${
                  showVarBar ? "bg-blue-100 text-blue-700" : "hover:bg-slate-200"
                }`}
              >
                <Code2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setShowFormatHelp((prev) => !prev)}
                title="Formatting & placeholder guide"
                className={`p-1.5 rounded cursor-pointer ${
                  showFormatHelp ? "bg-blue-100 text-blue-700" : "hover:bg-slate-200"
                }`}
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Excel Dynamic Variable Placeholders Bar */}
            {showVarBar && (
              <div className="bg-slate-50/90 px-3 py-1.5 border-b border-slate-200 flex flex-wrap items-center gap-1">
                <span className="text-[10px] font-bold text-slate-500 mr-1">Insert Excel Field:</span>
                {[
                  { label: "Name", token: "{{student_name}}" },
                  { label: "Role", token: "{{position}}" },
                  { label: "Tech", token: "{{technology}}" },
                  { label: "Start", token: "{{commencement_date}}" },
                  { label: "End", token: "{{continue_until_date}}" },
                  { label: "Doc #", token: "{{document_number}}" },
                  { label: "Date", token: "{{date}}" },
                  { label: "College", token: "{{university}}" },
                ].map((chip) => (
                  <button
                    key={chip.token}
                    type="button"
                    onClick={() =>
                      runEditorAction((v, s, e) => insertSnippetAtCursor(v, s, e, chip.token))
                    }
                    title={`Insert ${chip.token}`}
                    className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-white border border-slate-300 text-slate-700 hover:bg-blue-50 hover:border-blue-300 hover:text-blue-700 cursor-pointer"
                  >
                    +{chip.label}
                  </button>
                ))}
              </div>
            )}

            {/* Quick Guide Banner */}
            {showFormatHelp && (
              <div className="bg-blue-50/80 px-3 py-2 border-b border-blue-200 text-[11px] text-blue-950 flex flex-wrap items-center justify-between gap-2">
                <span>
                  Select text &amp; click <strong>B</strong> (<code>**bold**</code>), <em>I</em> (<code>*italic*</code>), highlight (<code>==text==</code>), or use <strong>For All</strong> to apply formatting across every Excel candidate.
                </span>
                <button
                  type="button"
                  onClick={() => setShowFormatHelp(false)}
                  className="text-[10px] font-bold text-blue-700 hover:underline cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            {/* Textarea for Description */}
            <textarea
              ref={bodyTextareaRef}
              rows={isBodyExpanded ? 20 : 11}
              value={description}
              onChange={(e) => handleBodyEdit(e.target.value)}
              className="w-full p-4 text-xs sm:text-sm font-sans text-slate-800 bg-white leading-relaxed focus:outline-hidden"
              placeholder="Type, edit or paste your letter body here..."
            />
          </div>
        </div>

        {/* Company Letterhead Elements locked note */}
        <div className="bg-slate-50 border border-slate-200/80 rounded-xl p-3 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-slate-600">
            <Lock className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-[11px] font-semibold">
              Company Letterhead Elements locked: Official Banner, Center Watermark, Aligned Right Date, Digital Signature &amp; Corporate Address &amp; Contact Footer.
            </span>
          </div>
          <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full shrink-0">
            Akash Technolabs Authentic
          </span>
        </div>
      </div>

      {/* Card 8: Direct Email Dispatch & Custom Cover Paragraph (Per-Candidate Excel Email IDs) */}
      <div className="bg-white rounded-2xl border border-emerald-200/90 p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-emerald-100 pb-3">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Mail className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-xs font-bold text-slate-900">
                Email Dispatch &amp; Custom Message (Send to Excel Email IDs)
              </h3>
              <p className="text-[11px] text-slate-500">
                Sends each candidate&apos;s own PDF letter &amp; personalized message directly to their Excel email address.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">
              {deliverableEmailCandidateCount} / {candidates.length} Deliverable Emails
            </span>
            {placeholderEmailCandidateCount > 0 && (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                {placeholderEmailCandidateCount} Placeholder (@example.com)
              </span>
            )}
            {candidates.some((c) => !c.recipientEmail || !c.recipientEmail.includes("@")) && (
              <span className="text-[10px] font-bold bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                {candidates.filter((c) => !c.recipientEmail || !c.recipientEmail.includes("@")).length} Missing Email
              </span>
            )}
          </div>
        </div>

        <SmtpSenderPanel
          providerStatus={emailProviderStatus}
          smtpOverride={smtpOverride}
          onSmtpOverrideChange={setSmtpOverride}
          onProviderStatusChange={setEmailProviderStatus}
          placeholderCount={placeholderEmailCandidateCount}
        />

        <div className="space-y-3">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Email Subject Line (Dynamic per candidate)
            </label>
            <input
              type="text"
              value={emailSubjectTemplate}
              onChange={(e) => setEmailSubjectTemplate(e.target.value)}
              placeholder="e.g. Official {{title}} – Akash Technolabs ({{student_name}})"
              className="w-full text-xs font-semibold text-slate-900 border border-slate-300 rounded-xl px-3 py-2 bg-white focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
              <label className="text-xs font-bold text-slate-700">
                Email Body / Paragraph Sent with Letter
              </label>
              <div className="flex flex-wrap items-center gap-1">
                {[
                  { label: "Name", token: "{{name}}" },
                  { label: "Title", token: "{{title}}" },
                  { label: "Role", token: "{{position}}" },
                  { label: "Tech", token: "{{technology}}" },
                  { label: "Doc #", token: "{{document_number}}" },
                ].map((chip) => (
                  <button
                    key={chip.token}
                    type="button"
                    onClick={() =>
                      setEmailMessageTemplate((prev) => `${prev}${prev.endsWith(" ") || prev.endsWith("\n") ? "" : " "}${chip.token}`)
                    }
                    className="px-1.5 py-0.5 text-[10px] font-bold rounded bg-slate-100 border border-slate-200 text-slate-700 hover:bg-emerald-50 hover:border-emerald-300 hover:text-emerald-700 cursor-pointer"
                  >
                    +{chip.label}
                  </button>
                ))}
              </div>
            </div>
            <textarea
              rows={4}
              value={emailMessageTemplate}
              onChange={(e) => setEmailMessageTemplate(e.target.value)}
              placeholder="Write the email greeting or custom paragraph to send along with each candidate's official PDF letter..."
              className="w-full p-3 text-xs font-sans text-slate-800 bg-white border border-slate-300 rounded-xl leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700 font-semibold">
              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={attachPdfToEmail}
                  onChange={(e) => setAttachPdfToEmail(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-emerald-600 border-slate-300"
                />
                <span>Attach Signed Official PDF Letter</span>
              </label>

              <label className="flex items-center gap-1.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeLetterBodyInEmail}
                  onChange={(e) => setIncludeLetterBodyInEmail(e.target.checked)}
                  className="w-3.5 h-3.5 rounded text-emerald-600 border-slate-300"
                />
                <span>Also include full letter text inside email</span>
              </label>

              {attachedFile?.base64Content && (
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={attachUploadedFileToEmail}
                    onChange={(e) => setAttachUploadedFileToEmail(e.target.checked)}
                    className="w-3.5 h-3.5 rounded text-emerald-600 border-slate-300"
                  />
                  <span>Also attach &ldquo;{attachedFile.name}&rdquo;</span>
                </label>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {activeCandidate && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={Boolean(emailDispatchProgress && emailDispatchProgress.status === "SENDING")}
                  onClick={() => handleSendBulkEmails([getActiveCandidateSnapshot() || activeCandidate])}
                  className="text-xs font-bold rounded-xl border-emerald-300 text-emerald-800 hover:bg-emerald-50 cursor-pointer flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Send to {activeCandidate.studentName.split(" ")[0]}</span>
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                disabled={candidates.length === 0 || Boolean(emailDispatchProgress && emailDispatchProgress.status === "SENDING")}
                onClick={() => handleSendBulkEmails(candidates)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 px-3.5"
              >
                <Mail className="w-3.5 h-3.5" />
                <span>Send Letters via Email ({candidates.length})</span>
              </Button>
            </div>
          </div>
        </div>
      </div>

      {/* Database registry checkbox & Action Buttons */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-2xs">
        <label className="flex items-center gap-2 text-xs font-bold text-slate-800 cursor-pointer select-none">
          <input
            type="checkbox"
            checked={saveToRegistry}
            onChange={(e) => setSaveToRegistry(e.target.checked)}
            className="w-4 h-4 rounded text-blue-600 focus:ring-blue-500 border-slate-300"
          />
          <span>Register generated records in Supabase &amp; Candidate Document Portal</span>
        </label>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            onClick={() => setViewMode("PREVIEW")}
            className="text-xs font-bold rounded-xl cursor-pointer bg-white"
          >
            <Eye className="w-3.5 h-3.5 mr-1 text-blue-600" />
            <span>Preview Active Letter</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadSinglePdf}
            disabled={isDownloadingSinglePdf}
            className="text-xs font-bold rounded-xl cursor-pointer bg-white"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-[#0F4C81]" />
            <span>Download Single PDF</span>
          </Button>

          <Button
            type="button"
            onClick={() => handleSendBulkEmails(candidates)}
            disabled={candidates.length === 0}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 px-3.5 py-2"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send Emails ({candidates.length})</span>
          </Button>

          <Button
            type="button"
            onClick={handleExecuteBulkGeneration}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 px-4 py-2"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Generate All ({candidates.length}) &amp; Download ZIP</span>
          </Button>
        </div>
      </div>
    </div>
  );



  // Wide 2-Column or Single-Column Form Renderer
  const renderEditorForm = (isWideTwoColumn: boolean = false) => (
    <div className="w-full">
      {isWideTwoColumn ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6">{renderLeftControls()}</div>
          <div className="lg:col-span-6">{renderRightControls()}</div>
        </div>
      ) : (
        <div className="space-y-5">
          {renderLeftControls()}
          {renderRightControls()}
        </div>
      )}
    </div>
  );

  // Candidate Roster View (`viewMode === "ROSTER"`)
  const renderCandidateRoster = () => (
    <div className="space-y-4">
      {/* Top Roster Header Controls */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3 w-full sm:w-auto">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, role, tech, or college..."
              className="w-full text-xs font-semibold pl-9 pr-3 py-2 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
            />
          </div>
          <span className="text-xs font-bold text-slate-500 whitespace-nowrap">
            Showing {filteredCandidates.length} of {candidates.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto justify-end">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleDownloadSample}
            className="text-xs font-bold rounded-xl cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
            Sample Excel
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleResetToUpload}
            className="text-xs font-bold rounded-xl cursor-pointer"
          >
            <UploadCloud className="w-3.5 h-3.5 mr-1 text-blue-600" />
            Upload / Replace File
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={handleAddNewCandidate}
            className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white text-xs font-bold rounded-xl cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 mr-1" />
            Add Candidate
          </Button>
        </div>
      </div>

      {/* Roster Table */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200 text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                <th className="py-3 px-3 w-12 text-center">#</th>
                <th className="py-3 px-4">Candidate Name</th>
                <th className="py-3 px-4">Salutation</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Position / Role</th>
                <th className="py-3 px-4">Technology Track</th>
                <th className="py-3 px-4">Internship Dates</th>
                <th className="py-3 px-4">College / University</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {filteredCandidates.map((cand, idx) => {
                const isEditing = editingCandidateId === cand.id;
                const isSelectedActive = candidates[activeCandidateIndex]?.id === cand.id;

                if (isEditing) {
                  return (
                    <tr key={cand.id || idx} className="bg-blue-50/40">
                      <td className="py-3 px-3 text-center font-bold text-slate-500">{idx + 1}</td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={editCandidateData.studentName || ""}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, studentName: e.target.value })}
                          className="w-full text-xs font-bold p-1.5 border border-blue-400 rounded-lg bg-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <select
                          value={editCandidateData.salutation || "Mr."}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, salutation: e.target.value as "Mr." | "Ms." })}
                          className="text-xs font-semibold p-1.5 border border-blue-400 rounded-lg bg-white"
                        >
                          <option value="Mr.">Mr.</option>
                          <option value="Ms.">Ms.</option>
                        </select>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="email"
                          value={editCandidateData.recipientEmail || ""}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, recipientEmail: e.target.value })}
                          className="w-full text-xs p-1.5 border border-blue-400 rounded-lg bg-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={editCandidateData.internshipPosition || ""}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, internshipPosition: e.target.value })}
                          className="w-full text-xs p-1.5 border border-blue-400 rounded-lg bg-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={editCandidateData.technology || ""}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, technology: e.target.value })}
                          className="w-full text-xs p-1.5 border border-blue-400 rounded-lg bg-white"
                        />
                      </td>
                      <td className="py-2 px-2">
                        <div className="flex gap-1">
                          <input
                            type="text"
                            placeholder="Start"
                            value={editCandidateData.commencementDate || ""}
                            onChange={(e) => setEditCandidateData({ ...editCandidateData, commencementDate: e.target.value })}
                            className="w-24 text-[11px] p-1 border border-blue-400 rounded-lg bg-white"
                          />
                          <input
                            type="text"
                            placeholder="End"
                            value={editCandidateData.continueUntilDate || ""}
                            onChange={(e) => setEditCandidateData({ ...editCandidateData, continueUntilDate: e.target.value })}
                            className="w-24 text-[11px] p-1 border border-blue-400 rounded-lg bg-white"
                          />
                        </div>
                      </td>
                      <td className="py-2 px-2">
                        <input
                          type="text"
                          value={editCandidateData.college || editCandidateData.university || ""}
                          onChange={(e) => setEditCandidateData({ ...editCandidateData, college: e.target.value, university: e.target.value })}
                          className="w-full text-xs p-1.5 border border-blue-400 rounded-lg bg-white"
                        />
                      </td>
                      <td className="py-2 px-4 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="sm"
                            onClick={handleSaveInlineEdit}
                            className="h-7 text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg px-2.5"
                          >
                            Save
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => setEditingCandidateId(null)}
                            className="h-7 text-xs text-slate-600"
                          >
                            Cancel
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                }

                return (
                  <tr
                    key={cand.id || idx}
                    className={`hover:bg-slate-50/80 transition-colors ${
                      isSelectedActive ? "bg-blue-50/50 font-semibold" : ""
                    }`}
                  >
                    <td className="py-3 px-3 text-center text-slate-400 font-mono text-[11px]">{idx + 1}</td>
                    <td className="py-3 px-4 font-bold text-slate-900 flex items-center gap-1.5">
                      <span>{cand.studentName}</span>
                      {isSelectedActive && (
                        <span className="text-[9px] bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded font-bold">Active</span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{cand.salutation}</td>
                    <td className="py-3 px-4 text-slate-600 font-mono text-[11px]">{cand.recipientEmail || "—"}</td>
                    <td className="py-3 px-4 text-slate-800 font-medium">{cand.internshipPosition}</td>
                    <td className="py-3 px-4">
                      <span className="bg-slate-100 text-slate-700 font-medium px-2 py-0.5 rounded text-[11px]">
                        {cand.technology}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-slate-600 text-[11px]">
                      {cand.commencementDate} → {cand.continueUntilDate}
                    </td>
                    <td className="py-3 px-4 text-slate-600 max-w-[200px] truncate">
                      {cand.college || cand.university || "—"}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => {
                            const realIdx = candidates.findIndex((c) => c.id === cand.id);
                            if (realIdx !== -1) {
                              setActiveCandidateIndex(realIdx);
                              setViewMode("PREVIEW");
                            }
                          }}
                          className="h-7 text-xs bg-blue-50/80 hover:bg-blue-100 text-blue-700 border border-blue-200 font-bold px-2.5 rounded-lg flex items-center gap-1 cursor-pointer"
                          title="Preview live A4 letterhead on screen"
                        >
                          <Eye className="w-3.5 h-3.5 text-blue-600" />
                          <span>Preview</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const realIdx = candidates.findIndex((c) => c.id === cand.id);
                            if (realIdx !== -1) {
                              setActiveCandidateIndex(realIdx);
                              setViewMode("SPLIT");
                            }
                          }}
                          className="h-7 text-xs text-slate-700 hover:text-slate-900 hover:bg-slate-100 font-semibold px-2 rounded-lg flex items-center gap-1 cursor-pointer"
                          title="Open in split studio editor"
                        >
                          <Columns className="w-3.5 h-3.5" />
                          <span>Studio</span>
                        </Button>

                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          onClick={async () => {
                            const realIdx = candidates.findIndex((c) => c.id === cand.id);
                            if (realIdx !== -1) {
                              setActiveCandidateIndex(realIdx);
                              const resolved = resolveLetterForCandidate(cand);
                              await downloadAkashOfferLetterPdf({
                                salutation: cand.salutation,
                                studentName: cand.studentName,
                                internshipPosition: cand.internshipPosition,
                                technology: cand.technology,
                                commencementDate: cand.commencementDate,
                                continueUntilDate: cand.continueUntilDate,
                                letterDate: cand.letterDate || letterDate,
                                documentNumber: cand.documentNumber,
                                title: resolved.title,
                                customDescription: resolved.isCustom ? resolved.fullText : undefined,
                                isCustomEdited: resolved.isCustom,
                                templateType: templateKey,
                                universityId: (cand.college || cand.university)
                                  ? resolveUniversityPresetId(cand.college || cand.university)
                                  : universityId,
                                customUniversity: cand.college || cand.university,
                                purpose: cand.purpose || purpose,
                                signatoryName,
                                signatoryRole,
                              });
                            }
                          }}
                          className="h-7 text-xs text-slate-500 hover:text-[#0F4C81] hover:bg-blue-50 font-semibold px-2 rounded-lg flex items-center gap-1 cursor-pointer"
                          title="Download this candidate's PDF file"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </Button>

                        <button
                          type="button"
                          onClick={() => handleStartInlineEdit(cand)}
                          className="p-1 rounded text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer"
                          title="Edit candidate"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        <button
                          type="button"
                          onClick={() => handleDeleteCandidate(cand.id)}
                          className="p-1 rounded text-red-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          title="Delete candidate"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );

  // Email Delivery History & Live Status View (`viewMode === "EMAIL_HISTORY"`)
  const renderEmailHistoryView = () => {
    const filteredHistory = emailHistory.filter((item) => {
      const matchesFilter =
        emailHistoryFilter === "ALL" ||
        (emailHistoryFilter === "DELIVERED" && (item.status === "DELIVERED" || item.status === "SENT")) ||
        (emailHistoryFilter === "FAILED" && item.status === "FAILED") ||
        (emailHistoryFilter === "MISSING_EMAIL" &&
          (item.status === "MISSING_EMAIL" || item.status === "INVALID_EMAIL"));

      const q = emailHistorySearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        item.candidateName.toLowerCase().includes(q) ||
        item.recipientEmail.toLowerCase().includes(q) ||
        item.documentTitle.toLowerCase().includes(q) ||
        (item.documentNumber && item.documentNumber.toLowerCase().includes(q)) ||
        (item.errorMessage && item.errorMessage.toLowerCase().includes(q));

      return matchesFilter && matchesSearch;
    });

    const deliveredTotal = emailHistory.filter(
      (r) => r.status === "DELIVERED" || r.status === "SENT"
    ).length;
    const failedTotal = emailHistory.filter((r) => r.status === "FAILED").length;
    const missingTotal = emailHistory.filter(
      (r) => r.status === "MISSING_EMAIL" || r.status === "INVALID_EMAIL"
    ).length;

    return (
      <div className="space-y-4">
        {/* Summary Stat Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-slate-500 uppercase">Total Dispatched</p>
            <p className="text-2xl font-black text-slate-900 mt-1">{emailHistory.length}</p>
          </div>
          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-emerald-700 uppercase">Delivered / Sent</p>
            <p className="text-2xl font-black text-emerald-800 mt-1">{deliveredTotal}</p>
          </div>
          <div className="bg-red-50/70 rounded-2xl border border-red-200 p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-red-700 uppercase">Failed / Delivery Issue</p>
            <p className="text-2xl font-black text-red-800 mt-1">{failedTotal}</p>
          </div>
          <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-2xs">
            <p className="text-[11px] font-bold text-amber-700 uppercase">Missing / Invalid Email</p>
            <p className="text-2xl font-black text-amber-800 mt-1">{missingTotal}</p>
          </div>
        </div>

        {/* Search & Status Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="relative w-full sm:w-80">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={emailHistorySearch}
              onChange={(e) => setEmailHistorySearch(e.target.value)}
              placeholder="Search student, email, doc #, or error..."
              className="w-full text-xs font-semibold pl-9 pr-3 py-2 border border-slate-300 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-blue-500 bg-slate-50"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto justify-end">
            {(
              [
                { id: "ALL", label: `All (${emailHistory.length})` },
                { id: "DELIVERED", label: `Delivered (${deliveredTotal})` },
                { id: "FAILED", label: `Failed (${failedTotal})` },
                { id: "MISSING_EMAIL", label: `No Email (${missingTotal})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setEmailHistoryFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                  emailHistoryFilter === tab.id
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={fetchEmailHistory}
              disabled={isLoadingEmailHistory}
              className="text-xs font-bold rounded-xl cursor-pointer ml-1"
            >
              <RefreshCw className={`w-3.5 h-3.5 mr-1 ${isLoadingEmailHistory ? "animate-spin" : ""}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* History Table */}
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/90 border-b border-slate-200 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                  <th className="py-3 px-4">Candidate &amp; Document</th>
                  <th className="py-3 px-4">Recipient Email</th>
                  <th className="py-3 px-4">Subject &amp; Message</th>
                  <th className="py-3 px-4">Delivery Status</th>
                  <th className="py-3 px-4">Error / Diagnostic</th>
                  <th className="py-3 px-4">Sent Time</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="text-center py-10 text-slate-400">
                      No email dispatch history found for the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredHistory.map((item) => {
                    const isDelivered = item.status === "DELIVERED" || item.status === "SENT";
                    const isMissing = item.status === "MISSING_EMAIL" || item.status === "INVALID_EMAIL";
                    const matchedCand = candidates.find(
                      (c) =>
                        (item.candidateId && c.id === item.candidateId) ||
                        (item.recipientEmail &&
                          c.recipientEmail?.toLowerCase().trim() === item.recipientEmail.toLowerCase().trim())
                    );
                    return (
                      <tr key={item.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4">
                          <span className="font-bold text-slate-900 block">{item.candidateName}</span>
                          <span className="text-[10px] font-mono text-slate-500">
                            {item.documentNumber || "Official Letter"} • {item.documentTitle}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px] text-slate-700">
                          {item.recipientEmail || <span className="text-amber-600 font-semibold">— Missing —</span>}
                        </td>
                        <td className="py-3 px-4 max-w-[240px]">
                          <p className="font-semibold text-slate-800 truncate">{item.emailSubject}</p>
                          <p className="text-[11px] text-slate-500 line-clamp-1">{item.emailMessage}</p>
                        </td>
                        <td className="py-3 px-4">
                          {isDelivered ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" />
                              {item.status} ({item.provider})
                            </span>
                          ) : isMissing ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <AlertCircle className="w-3 h-3" />
                              {item.status === "MISSING_EMAIL" ? "No Email ID" : "Invalid Email"}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[10px]">
                              <XCircle className="w-3 h-3" />
                              FAILED ({item.provider})
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 max-w-[230px]">
                          {isDelivered ? (
                            <span className="text-[10px] font-mono text-emerald-700">
                              {item.providerMessageId ? `ID: ${item.providerMessageId}` : "Accepted by mail server"}
                            </span>
                          ) : (
                            <span className="text-[11px] text-red-700 font-medium leading-snug block">
                              {item.errorMessage || "Delivery rejected by provider."}
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-slate-500 whitespace-nowrap font-mono">
                          {new Date(item.sentAt).toLocaleString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          {matchedCand && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => handleSendBulkEmails([matchedCand])}
                              className="h-7 text-[11px] font-bold rounded-lg cursor-pointer"
                            >
                              <Send className="w-3 h-3 mr-1 text-emerald-600" />
                              Resend
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  };

  // Dedicated Drag & Drop / File Select Screen (Step 1)
  const renderUploadScreen = () => (
    <div className="flex-1 overflow-y-auto px-4 sm:px-8 py-6 bg-slate-50/70">
      <div className="max-w-4xl mx-auto w-full space-y-6 pb-20">
        {/* Upload Screen Banner */}
        <div className="text-center space-y-2 pt-2">
          <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-[#0F4C81] to-[#00A8CC] flex items-center justify-center text-white mx-auto shadow-lg">
            <FileSpreadsheet className="w-8 h-8" />
          </div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
            Select or Drag &amp; Drop Candidate Spreadsheet
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 max-w-lg mx-auto">
            Upload your Excel (.xlsx, .xls) or CSV (.csv) file to generate authentic corporate letters in bulk with live letterhead preview and 1-click ZIP export.
          </p>
        </div>

        {/* Actionable Error Banner with 1-click solutions */}
        {fileError && (
          <div className="p-4 rounded-2xl bg-amber-50/90 border border-amber-300 text-xs text-amber-950 space-y-2.5 shadow-xs animate-in fade-in">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-bold text-amber-950">{fileError}</p>
                <p className="text-[11px] text-amber-800 leading-relaxed">
                  Supported candidate name columns: <strong>Candidate Name</strong>, <strong>Student Name</strong>, <strong>Intern Name</strong>, <strong>Full Name</strong>, or separate <strong>First Name + Last Name</strong> columns.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1 pl-7">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownloadSample}
                className="h-8 text-xs font-bold bg-white text-emerald-700 border-emerald-300 hover:bg-emerald-50 rounded-xl cursor-pointer shadow-2xs"
              >
                <Download className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                Download Ready Template (.xlsx)
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handleLoadSampleRoster}
                className="h-8 text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl cursor-pointer shadow-2xs"
              >
                <Sparkles className="w-3.5 h-3.5 mr-1 text-amber-300" />
                Open Studio with 5 Demo Candidates
              </Button>
            </div>
          </div>
        )}

      {/* Main Drag & Drop Zone */}
      <div
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => spreadsheetInputRef.current?.click()}
        className={`border-3 border-dashed rounded-3xl p-8 sm:p-12 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-4 ${
          isDragging
            ? "border-blue-600 bg-blue-100/70 scale-[1.01] shadow-xl ring-4 ring-blue-400/30"
            : "border-blue-300 hover:border-blue-500 bg-white hover:bg-blue-50/40 shadow-xs"
        }`}
      >
        <input
          ref={spreadsheetInputRef}
          type="file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              processSpreadsheetFile(file);
              e.target.value = "";
            }
          }}
          accept=".xlsx,.xls,.csv"
          className="hidden"
        />

        <div className="w-16 h-16 rounded-2xl bg-blue-50 text-[#0F4C81] flex items-center justify-center shadow-inner">
          {isParsing ? (
            <Loader2 className="w-8 h-8 animate-spin" />
          ) : (
            <UploadCloud className="w-8 h-8" />
          )}
        </div>

        <div className="space-y-1">
          <p className="text-base font-bold text-slate-900">
            {isParsing
              ? "Parsing spreadsheet data..."
              : isDragging
              ? "Drop candidate spreadsheet here..."
              : "Click to Browse or Drag & Drop File Here"}
          </p>
          <p className="text-xs text-slate-500">
            Supports Microsoft Excel (.xlsx, .xls) and CSV (.csv) spreadsheets
          </p>
        </div>

        <Button
          type="button"
          disabled={isParsing}
          onClick={(e) => {
            e.stopPropagation();
            spreadsheetInputRef.current?.click();
          }}
          className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs rounded-xl px-5 py-2.5 shadow-md mt-1 cursor-pointer"
        >
          <FileUp className="w-4 h-4 mr-1.5" />
          Select File from Device
        </Button>
      </div>

      {/* Action Cards Below Dropzone */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Card 1: Sample Template */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Download className="w-4 h-4 text-emerald-600" />
              <span>Need a Ready-Made Template?</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Download our official sample spreadsheet pre-populated with standard columns: Candidate Name, Salutation, Email, Role, Technology, Commencement Date, Continue Until Date, and College.
            </p>
          </div>
          <Button
            type="button"
            variant="outline"
            onClick={handleDownloadSample}
            className="w-full text-xs font-bold rounded-xl cursor-pointer bg-slate-50 hover:bg-slate-100"
          >
            <Download className="w-3.5 h-3.5 mr-1.5 text-emerald-600" />
            Download Sample Excel (.xlsx)
          </Button>
        </div>

        {/* Card 2: Demo Roster */}
        <div className="bg-white p-5 rounded-2xl border border-blue-200 shadow-2xs space-y-3 flex flex-col justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
              <Sparkles className="w-4 h-4 text-amber-500" />
              <span>Explore Instant Demo Roster (5 Candidates)</span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Test &amp; preview the letter studio immediately using 5 pre-configured demo candidates (Fenil Patel, Aarav Mehta, Ananya Joshi, Helly Leuva, Rohan Verma) without preparing a file.
            </p>
          </div>
          <Button
            type="button"
            onClick={handleLoadSampleRoster}
            className="w-full text-xs font-bold rounded-xl cursor-pointer bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-xs"
          >
            <Sparkles className="w-3.5 h-3.5 mr-1.5 text-amber-300" />
            Open Studio with Sample Roster
          </Button>
        </div>
      </div>

      {/* If Candidates were already loaded in session, option to jump back to studio */}
      {candidates.length > 0 && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-emerald-900 font-semibold">
            <FileCheck className="w-4 h-4 text-emerald-600" />
            <span>Currently loaded: <strong>{selectedFileName || "Active Roster"}</strong> ({candidates.length} candidates)</span>
          </div>
          <Button
            size="sm"
            onClick={() => setModalStage("STUDIO")}
            className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs px-4"
          >
            Return to Studio ➔
          </Button>
        </div>
      )}
      </div>
    </div>
  );



  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950/85 backdrop-blur-sm p-1 sm:p-2.5 overflow-hidden">
      <div className="relative w-full h-full bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Top brand line: Cyan, Navy, Red */}
        <div className="h-1.5 w-full bg-gradient-to-r from-[#00A8CC] via-[#0F4C81] to-[#E52329] shrink-0" />

        {/* Top Navigation Bar */}
        <div className="px-4 sm:px-6 py-2.5 sm:py-3 border-b border-slate-200 bg-slate-50/90 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-[#0F4C81] to-[#00A8CC] flex items-center justify-center text-white shadow-xs">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm sm:text-base font-black text-slate-900 tracking-tight">
                  Official Bulk Document Dispatch &amp; Letter Studio
                </h2>
                <span className="hidden sm:inline-block text-[10px] font-bold px-2.5 py-0.5 rounded-full border bg-blue-100 text-blue-800 border-blue-200">
                  Akash Technolabs Enterprise
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium">
                {modalStage === "UPLOAD"
                  ? "Select or drag & drop Excel / CSV candidate spreadsheet to initialize letter dispatch"
                  : "Full-screen studio with live A4 letterhead sync, spreadsheet roster binding, university presets & bulk ZIP package"}
              </p>
            </div>
          </div>

          {/* Mode Switcher Tabs (Only shown when in STUDIO stage) */}
          {modalStage === "STUDIO" && (
            <div className="flex items-center bg-white p-1 rounded-xl border border-slate-200 shadow-2xs">
              <button
                type="button"
                onClick={() => setViewMode("SPLIT")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "SPLIT"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Columns className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">⚡ Split Studio</span>
                <span className="sm:hidden">Split</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("FORM")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "FORM"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">📝 Editor Only</span>
                <span className="sm:hidden">Edit</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("PREVIEW")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "PREVIEW"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">📄 Full Letterhead</span>
                <span className="sm:hidden">Letterhead</span>
              </button>

              <button
                type="button"
                onClick={() => setViewMode("ROSTER")}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "ROSTER"
                    ? "bg-[#0F4C81] text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">👥 Roster ({candidates.length})</span>
                <span className="sm:hidden">Roster ({candidates.length})</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setViewMode("EMAIL_HISTORY");
                  fetchEmailHistory();
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                  viewMode === "EMAIL_HISTORY"
                    ? "bg-emerald-700 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                }`}
              >
                <Mail className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">📧 Email History ({emailHistory.length})</span>
                <span className="sm:hidden">Emails ({emailHistory.length})</span>
              </button>
            </div>
          )}

          {/* Action buttons on top bar */}
          <div className="flex items-center gap-2">
            {modalStage === "STUDIO" && (
              <>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleResetToUpload}
                  className="text-xs font-bold rounded-xl cursor-pointer bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
                  title="Upload or drop another candidate spreadsheet"
                >
                  <UploadCloud className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden md:inline">Change Spreadsheet</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => setViewMode("PREVIEW")}
                  className="bg-blue-50/90 hover:bg-blue-100 text-[#0F4C81] border border-blue-200 font-bold text-xs rounded-xl shadow-2xs cursor-pointer flex items-center gap-1.5 px-3 py-1.5"
                  title="Preview active candidate's A4 letterhead on screen (no download)"
                >
                  <Eye className="w-3.5 h-3.5 text-blue-600" />
                  <span className="hidden sm:inline">Preview Letter</span>
                  <span className="sm:hidden">Preview</span>
                </Button>

                <Button
                  type="button"
                  size="sm"
                  disabled={isDownloadingSinglePdf}
                  onClick={handleDownloadSinglePdf}
                  className="bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-bold text-xs rounded-xl shadow-2xs cursor-pointer flex items-center gap-1.5 px-3 py-1.5"
                >
                  {isDownloadingSinglePdf ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span className="hidden md:inline">Generating PDF...</span>
                    </>
                  ) : (
                    <>
                      <Download className="w-3.5 h-3.5 text-[#0F4C81]" />
                      <span className="hidden md:inline">Download Single PDF</span>
                    </>
                  )}
                </Button>

                <Button
                  type="button"
                  onClick={() => handleSendBulkEmails(candidates)}
                  disabled={candidates.length === 0}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 px-3 py-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span className="hidden md:inline">Send Emails ({candidates.length})</span>
                  <span className="md:hidden">Email All</span>
                </Button>

                <Button
                  type="button"
                  onClick={handleExecuteBulkGeneration}
                  disabled={candidates.length === 0}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5 px-3.5 py-1.5"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>Generate All ({candidates.length}) &amp; ZIP</span>
                </Button>
              </>
            )}

            <button
              type="button"
              onClick={handleClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition-colors cursor-pointer ml-1"
              title="Close (Esc)"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Feedback message banner */}
        {statusMessage && (modalStage === "STUDIO" || statusMessage.type === "success") && (
          <div
            className={`px-6 py-2.5 text-xs font-semibold flex items-center justify-between border-b shrink-0 ${
              statusMessage.type === "success"
                ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                : "bg-red-50 text-red-800 border-red-200"
            }`}
          >
            <div className="flex items-center gap-2">
              {statusMessage.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{statusMessage.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setStatusMessage(null)}
              className="text-slate-400 hover:text-slate-600 text-xs font-bold"
            >
              ✕
            </button>
          </div>
        )}

        {/* STAGE 1: DEDICATED DRAG & DROP SPREADSHEET SCREEN */}
        {modalStage === "UPLOAD" && renderUploadScreen()}

        {/* STAGE 2: FULL LETTER STUDIO (MATCHING SINGLE LETTER STUDIO LAYOUT) */}
        {modalStage === "STUDIO" && (
          <div className="flex-1 min-h-0 overflow-hidden flex flex-col">
            {viewMode === "SPLIT" && (
              <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-0 overflow-hidden">
                {/* Left Column: Form Editor (Scrollable) */}
                <div className="lg:col-span-6 xl:col-span-6 h-full overflow-y-auto p-4 sm:p-6 bg-slate-50/60 border-r border-slate-200">
                  {renderEditorForm(false)}
                </div>

                {/* Right Column: Live Letterhead Sheet Preview (Scrollable with ample bottom space) */}
                <div className="lg:col-span-6 xl:col-span-6 h-full overflow-y-auto p-4 sm:p-6 pb-24 bg-slate-200/70 flex flex-col items-center">
                  <div className="w-full max-w-[720px] flex items-center justify-between pb-3 text-xs font-bold text-slate-700">
                    <div className="flex items-center gap-1.5 text-slate-800">
                      <ShieldCheck className="w-4 h-4 text-emerald-600" />
                      <span>Live A4 Letterhead Preview</span>
                      {activeCandidate && (
                        <span className="text-[10px] font-normal text-slate-500">
                          (Active: {activeCandidate.studentName})
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setViewMode("PREVIEW")}
                        className="h-7 text-[11px] font-bold bg-white text-blue-700 hover:bg-blue-50 border-blue-200 cursor-pointer"
                        title="View full A4 letterhead on screen"
                      >
                        <Eye className="w-3 h-3 mr-1 text-blue-600" />
                        Fullscreen
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={isDownloadingSinglePdf}
                        onClick={handleDownloadSinglePdf}
                        className="h-7 text-[11px] font-bold bg-white text-slate-700 hover:bg-slate-50 cursor-pointer"
                        title="Download PDF file for this candidate"
                      >
                        <Download className="w-3 h-3 mr-1 text-[#0F4C81]" />
                        PDF
                      </Button>
                    </div>
                  </div>
                  {renderLetterheadSheet(true)}
                </div>
              </div>
            )}

            {viewMode === "FORM" && (
              <div className="flex-1 overflow-y-auto p-3 sm:p-5 lg:p-6 bg-slate-50/60">
                <div className="w-full max-w-[1750px] mx-auto px-1 sm:px-2">
                  {renderEditorForm(true)}
                </div>
              </div>
            )}

            {viewMode === "PREVIEW" && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 pb-24 bg-slate-200/80 flex flex-col items-center">
                {/* Candidate Navigation & Action Bar for Preview Mode */}
                <div className="w-full max-w-[800px] mb-3 bg-white p-3 rounded-2xl border border-slate-200/90 shadow-2xs flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={activeCandidateIndex <= 0}
                      onClick={() => setActiveCandidateIndex((prev) => Math.max(0, prev - 1))}
                      className="h-8 text-xs font-bold cursor-pointer"
                    >
                      <ChevronLeft className="w-4 h-4 mr-0.5" /> Prev
                    </Button>
                    <div className="text-center sm:text-left px-2">
                      <span className="text-xs font-black text-slate-900 block">
                        #{activeCandidateIndex + 1} of {candidates.length}: {activeCandidate?.salutation} {activeCandidate?.studentName}
                      </span>
                      <span className="text-[10px] text-slate-500 font-medium">
                        {activeCandidate?.internshipPosition} • {activeCandidate?.technology}
                      </span>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={activeCandidateIndex >= candidates.length - 1}
                      onClick={() => setActiveCandidateIndex((prev) => Math.min(candidates.length - 1, prev + 1))}
                      className="h-8 text-xs font-bold cursor-pointer"
                    >
                      Next <ChevronRight className="w-4 h-4 ml-0.5" />
                    </Button>
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <select
                      value={activeCandidateIndex}
                      onChange={(e) => setActiveCandidateIndex(Number(e.target.value))}
                      className="text-xs font-semibold text-slate-800 bg-white border border-slate-300 rounded-xl px-2.5 py-1.5 focus:outline-hidden"
                    >
                      {candidates.map((c, idx) => (
                        <option key={c.id || idx} value={idx}>
                          #{idx + 1}: {c.studentName} ({c.internshipPosition})
                        </option>
                      ))}
                    </select>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setViewMode("ROSTER")}
                      className="h-8 text-xs font-bold bg-white text-slate-700 hover:bg-slate-50 rounded-xl cursor-pointer"
                    >
                      <Users className="w-3.5 h-3.5 mr-1" />
                      Roster
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setViewMode("SPLIT")}
                      className="h-8 text-xs font-bold bg-white text-slate-700 hover:bg-slate-50 rounded-xl cursor-pointer"
                    >
                      <Columns className="w-3.5 h-3.5 mr-1" />
                      Split Studio
                    </Button>
                    <Button
                      size="sm"
                      disabled={isDownloadingSinglePdf}
                      onClick={handleDownloadSinglePdf}
                      className="h-8 bg-[#0F4C81] hover:bg-[#0C3D68] text-white font-bold text-xs rounded-xl shadow-xs cursor-pointer flex items-center gap-1.5"
                    >
                      {isDownloadingSinglePdf ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <>
                          <Download className="w-3.5 h-3.5" />
                          <span>Download PDF</span>
                        </>
                      )}
                    </Button>
                  </div>
                </div>
                {renderLetterheadSheet(false)}
              </div>
            )}

            {viewMode === "ROSTER" && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/70">
                <div className="max-w-[1600px] mx-auto">
                  {renderCandidateRoster()}
                </div>
              </div>
            )}

            {viewMode === "EMAIL_HISTORY" && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-slate-50/70">
                <div className="max-w-[1600px] mx-auto">
                  {renderEmailHistoryView()}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Email Dispatch Progress & Per-Candidate Status Report Modal */}
      {emailDispatchProgress && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 w-full max-w-2xl space-y-4 max-h-[88vh] flex flex-col">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  {emailDispatchProgress.status === "SENDING" ? (
                    <Loader2 className="w-6 h-6 animate-spin text-emerald-600" />
                  ) : emailDispatchProgress.results.some((r) => r.status !== "DELIVERED" && r.status !== "SENT") ? (
                    <AlertCircle className="w-6 h-6 text-amber-600" />
                  ) : (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600" />
                  )}
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    {emailDispatchProgress.status === "SENDING"
                      ? "Dispatching Letters via Email..."
                      : "Email Dispatch Report"}
                  </h3>
                  <p className="text-xs text-slate-500 font-medium">
                    {emailDispatchProgress.status === "SENDING"
                      ? `Sending ${emailDispatchProgress.current} of ${emailDispatchProgress.total}: ${emailDispatchProgress.currentCandidate} (${emailDispatchProgress.currentEmail})`
                      : `${emailDispatchProgress.results.filter((r) => r.status === "DELIVERED" || r.status === "SENT").length} delivered • ${emailDispatchProgress.results.filter((r) => r.status !== "DELIVERED" && r.status !== "SENT").length} failed or missing email`}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEmailDispatchProgress(null)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Progress bar */}
            <div className="space-y-1">
              <div className="w-full bg-slate-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-emerald-600 h-2 rounded-full transition-all duration-300"
                  style={{
                    width: `${
                      emailDispatchProgress.total > 0
                        ? Math.round((emailDispatchProgress.current / emailDispatchProgress.total) * 100)
                        : 0
                    }%`,
                  }}
                />
              </div>
              <div className="flex justify-between text-[11px] font-bold text-slate-500">
                <span>
                  {emailDispatchProgress.current} of {emailDispatchProgress.total} processed
                </span>
                <span>
                  {emailDispatchProgress.total > 0
                    ? Math.round((emailDispatchProgress.current / emailDispatchProgress.total) * 100)
                    : 0}
                  %
                </span>
              </div>
            </div>

            {/* Per-candidate status list */}
            {emailDispatchProgress.results.length > 0 && (
              <div className="flex-1 overflow-y-auto border border-slate-200 rounded-xl divide-y divide-slate-100 text-xs">
                {emailDispatchProgress.results.map((r) => {
                  const ok = r.status === "DELIVERED" || r.status === "SENT";
                  return (
                    <div key={r.id} className="p-3 flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-bold text-slate-900">{r.candidateName}</p>
                        <p className="text-[11px] font-mono text-slate-600 truncate">
                          {r.recipientEmail || "No recipient email"}
                        </p>
                        {!ok && r.errorMessage && (
                          <p className="text-[11px] text-red-700 font-medium mt-1">
                            Issue: {r.errorMessage}
                          </p>
                        )}
                      </div>
                      <span
                        className={`shrink-0 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          ok
                            ? "bg-emerald-100 text-emerald-800"
                            : r.status === "MISSING_EMAIL" || r.status === "INVALID_EMAIL"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-red-100 text-red-800"
                        }`}
                      >
                        {ok ? `✓ ${r.status} (${r.provider})` : r.status}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}

            {emailDispatchProgress.status !== "SENDING" &&
              emailDispatchProgress.results.some(
                (r) =>
                  r.status === "FAILED" &&
                  (r.errorMessage?.includes("SMTP") ||
                    r.errorMessage?.includes("Connect Gmail"))
              ) && (
                <SmtpSenderPanel
                  providerStatus={emailProviderStatus}
                  smtpOverride={smtpOverride}
                  onSmtpOverrideChange={setSmtpOverride}
                  onProviderStatusChange={setEmailProviderStatus}
                  placeholderCount={placeholderEmailCandidateCount}
                  compact
                />
              )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              {emailDispatchProgress.status !== "SENDING" &&
                emailDispatchProgress.results.some((r) => r.status === "FAILED") && (
                  <Button
                    size="sm"
                    onClick={() => {
                      const failedIds = new Set(
                        emailDispatchProgress.results
                          .filter((r) => r.status === "FAILED")
                          .map((r) => r.candidateId)
                      );
                      const failedCandidates = candidates.filter((c) => failedIds.has(c.id));
                      if (failedCandidates.length > 0) {
                        handleSendBulkEmails(failedCandidates);
                      }
                    }}
                    className="bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5 mr-1" />
                    Retry Failed Emails
                  </Button>
                )}

              {emailDispatchProgress.status !== "SENDING" && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setEmailDispatchProgress(null);
                    setViewMode("EMAIL_HISTORY");
                    fetchEmailHistory();
                  }}
                  className="text-xs font-bold rounded-xl cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                  Open Full Email History
                </Button>
              )}

              <Button
                size="sm"
                variant="outline"
                onClick={() => setEmailDispatchProgress(null)}
                className="text-xs font-bold rounded-xl cursor-pointer"
              >
                {emailDispatchProgress.status === "SENDING" ? "Hide Progress" : "Done"}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Generation Progress Modal / Overlay */}
      {generationProgress && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm animate-in fade-in overflow-y-auto">
          <div
            className={`bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 w-full space-y-5 my-auto ${
              generationProgress.status === "DONE" ? "max-w-lg" : "max-w-md"
            }`}
          >
            <div className="text-center space-y-2">
              <div className="w-12 h-12 rounded-full bg-blue-50 text-[#0F4C81] flex items-center justify-center mx-auto shadow-inner">
                {generationProgress.status === "DONE" ? (
                  <CheckCircle2 className="w-7 h-7 text-emerald-600 animate-in zoom-in" />
                ) : generationProgress.status === "ERROR" ? (
                  <AlertCircle className="w-7 h-7 text-red-600" />
                ) : (
                  <Sparkles className="w-6 h-6 animate-spin text-[#0F4C81]" />
                )}
              </div>
              <h3 className="text-base font-bold text-slate-900">
                {generationProgress.status === "DONE"
                  ? "Bulk Letters Generated & Packaged!"
                  : generationProgress.status === "ERROR"
                  ? "Generation Interrupted"
                  : "Generating Official Candidate Letters..."}
              </h3>
              <p className="text-xs text-slate-500 font-medium">
                {generationProgress.status === "DONE"
                  ? `Successfully produced ${generationProgress.total} letters in a clean ZIP bundle.`
                  : generationProgress.candidateName}
              </p>
            </div>

            {/* Progress Bar */}
            {generationProgress.status !== "ERROR" && (
              <div className="space-y-1.5">
                <div className="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    className="bg-[#0F4C81] h-2.5 rounded-full transition-all duration-300"
                    style={{
                      width: `${
                        generationProgress.total > 0
                          ? Math.round((generationProgress.current / generationProgress.total) * 100)
                          : 0
                      }%`,
                    }}
                  />
                </div>
                <div className="flex justify-between text-[11px] font-bold text-slate-500">
                  <span>
                    {generationProgress.current} of {generationProgress.total} candidates
                  </span>
                  <span>
                    {generationProgress.total > 0
                      ? Math.round((generationProgress.current / generationProgress.total) * 100)
                      : 0}
                    %
                  </span>
                </div>
              </div>
            )}

            {/* Optional Post-Generation Email Dispatch Section */}
            {generationProgress.status === "DONE" && candidates.length > 0 && (
              <div className="bg-slate-50/90 border border-slate-200 rounded-xl p-4 space-y-3 text-left">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Mail className="w-4 h-4 text-[#0F4C81]" />
                    <span className="text-xs font-bold text-slate-900">
                      Send Each Letter to Student&apos;s Excel Email
                    </span>
                  </div>
                  <span
                    className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                      validEmailCandidateCount > 0
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    {validEmailCandidateCount} of {candidates.length} Excel Email IDs Ready
                  </span>
                </div>

                {validEmailCandidateCount === 0 && (
                  <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 font-medium">
                    No valid email addresses found in the Excel roster. Add emails to candidates or check the spreadsheet column before sending.
                  </p>
                )}

                <SmtpSenderPanel
                  providerStatus={emailProviderStatus}
                  smtpOverride={smtpOverride}
                  onSmtpOverrideChange={setSmtpOverride}
                  onProviderStatusChange={setEmailProviderStatus}
                  placeholderCount={placeholderEmailCandidateCount}
                  compact
                />

                <div className="space-y-2">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                      Email Subject
                    </label>
                    <input
                      type="text"
                      value={emailSubjectTemplate}
                      onChange={(e) => setEmailSubjectTemplate(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
                      placeholder="Official {{title}} – Akash Technolabs ({{student_name}})"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-600 uppercase tracking-wide mb-1">
                      Email Paragraph / Cover Message
                    </label>
                    <textarea
                      rows={3}
                      value={emailMessageTemplate}
                      onChange={(e) => setEmailMessageTemplate(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white border border-slate-200 rounded-lg text-slate-800 leading-relaxed focus:outline-hidden focus:ring-2 focus:ring-[#0F4C81]/30"
                      placeholder="Write a custom message for every candidate (use {{name}}, {{title}}, {{position}})..."
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-700 pt-0.5">
                  <label className="flex items-center gap-1.5 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={attachPdfToEmail}
                      onChange={(e) => setAttachPdfToEmail(e.target.checked)}
                      className="w-3.5 h-3.5 rounded text-[#0F4C81] border-slate-300"
                    />
                    <span>Attach Signed PDF Letter</span>
                  </label>
                  {attachedFile?.base64Content && (
                    <label className="flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={attachUploadedFileToEmail}
                        onChange={(e) => setAttachUploadedFileToEmail(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-[#0F4C81] border-slate-300"
                      />
                      <span className="truncate max-w-44">Attach &ldquo;{attachedFile.name}&rdquo;</span>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* Actions on Finish / Error */}
            <div className="pt-2 flex flex-wrap items-center justify-end gap-2">
              {generationProgress.status === "DONE" && generatedZipBlob && (
                <Button
                  size="sm"
                  onClick={() => {
                    const url = URL.createObjectURL(generatedZipBlob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = generatedZipFilename;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 2000);
                  }}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 mr-1" />
                  Download ZIP Again
                </Button>
              )}

              {generationProgress.status === "DONE" && candidates.length > 0 && (
                <Button
                  size="sm"
                  disabled={validEmailCandidateCount === 0}
                  onClick={() => {
                    setGenerationProgress(null);
                    handleSendBulkEmails(candidates);
                  }}
                  className="bg-[#0F4C81] hover:bg-[#0C3D68] disabled:opacity-50 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  <Mail className="w-3.5 h-3.5 mr-1" />
                  Send Letters in Mail ({validEmailCandidateCount})
                </Button>
              )}

              <Button
                size="sm"
                variant={generationProgress.status === "DONE" ? "outline" : "primary"}
                onClick={() => setGenerationProgress(null)}
                className="text-xs font-bold rounded-xl cursor-pointer"
              >
                {generationProgress.status === "DONE" ? "Close" : "Dismiss"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
