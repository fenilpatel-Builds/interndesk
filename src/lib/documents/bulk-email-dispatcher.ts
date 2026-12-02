import {
  getEmailProviderStatusAsync,
  sendOfficialLetterEmail,
} from "../auth/email-service";
import { SmtpSenderOverride } from "./attachment-helpers";
import { generateAkashOfferLetterPdf } from "./akash-pdf-generator";
import {
  CandidateLetterRow,
  BulkGenerationOptions,
  interpolateCustomTemplate,
  resolveUniversityPresetId,
} from "./bulk-letter-engine";
import { LETTER_TEMPLATES, generateLetterContent } from "./letter-templates";
import {
  documentStore,
  syncDocMutationToSupabase,
  syncDocumentsWithSupabase,
} from "./document-store";
import {
  emailDeliveryStore,
  EmailDeliveryRecord,
  syncEmailHistoryWithSupabase,
  syncEmailRecordToSupabase,
} from "./email-delivery-store";

export interface BulkEmailOptions {
  subjectTemplate?: string;
  messageTemplate?: string;
  attachPdf?: boolean;
  includeLetterBodyInEmail?: boolean;
  extraAttachments?: Array<{
    filename: string;
    base64Content: string;
    contentType?: string;
  }>;
  smtpOverride?: SmtpSenderOverride;
}

export interface BulkEmailDispatchSummary {
  success: boolean;
  batchId: string;
  summary: {
    total: number;
    delivered: number;
    failed: number;
    missingEmail: number;
  };
  results: EmailDeliveryRecord[];
  stats: ReturnType<typeof emailDeliveryStore.getStats>;
}

export async function getBulkEmailDispatchHistory() {
  const history = await syncEmailHistoryWithSupabase();
  const stats = emailDeliveryStore.getStats();
  const providerStatus = await getEmailProviderStatusAsync();
  return {
    success: true,
    stats,
    history,
    providerStatus,
  };
}

export async function dispatchBulkLetterEmails(params: {
  adminEmail: string;
  candidates: CandidateLetterRow[];
  options: BulkGenerationOptions;
  emailOptions?: BulkEmailOptions;
  batchId?: string;
}): Promise<BulkEmailDispatchSummary> {
  const { adminEmail, candidates, options, emailOptions } = params;
  const batchId = params.batchId || `batch_${Date.now()}`;
  const templateDef = LETTER_TEMPLATES.find((t) => t.key === options?.templateKey);
  const documentType = templateDef?.documentType || "OFFER_LETTER";
  const defaultTitle = options?.title || templateDef?.defaultTitle || "INTERNSHIP OFFER LETTER";
  const defaultDate = options?.letterDate || new Date().toLocaleDateString("en-GB").replace(/\//g, "-");

  const attachPdf = emailOptions?.attachPdf !== false;
  const includeLetterBodyInEmail = Boolean(emailOptions?.includeLetterBodyInEmail);
  const subjectTemplate =
    emailOptions?.subjectTemplate?.trim() ||
    "Official {{title}} – Akash Technolabs ({{student_name}})";
  const messageTemplate =
    emailOptions?.messageTemplate?.trim() ||
    "Dear {{name}},\n\nGreetings from Akash Technolabs! Please find attached your official {{title}} for the {{position}} ({{technology}}) program scheduled from {{commencement_date}} to {{continue_until_date}}.\n\nWe look forward to your valued contribution and wish you a rewarding journey with our engineering team.";

  if (options?.saveToRegistry) {
    await syncDocumentsWithSupabase();
  }

  const results: EmailDeliveryRecord[] = [];

  for (let i = 0; i < candidates.length; i++) {
    const cand = candidates[i];
    const candTitle = options?.individualCustomTitles?.[cand.id] || defaultTitle;
    const candDate = cand.letterDate || defaultDate;
    const candUni = cand.college || cand.university;
    const candUniId = candUni
      ? resolveUniversityPresetId(candUni)
      : options?.universityId || "STANDARD";

    // Resolve candidate letter body (Individual Override > All-Candidates Custom > Official Template)
    let resolvedBodyText = "";
    let isCustomEdited = false;
    const indDesc = options?.individualCustomDescriptions?.[cand.id];
    if (indDesc && indDesc.trim()) {
      resolvedBodyText = interpolateCustomTemplate(indDesc, cand, { ...options, letterDate: candDate });
      isCustomEdited = true;
    } else if (options?.customDescriptionTemplate && options.customDescriptionTemplate.trim()) {
      resolvedBodyText = interpolateCustomTemplate(options.customDescriptionTemplate, cand, {
        ...options,
        letterDate: candDate,
      });
      isCustomEdited = true;
    } else {
      resolvedBodyText = generateLetterContent({
        templateKey: options?.templateKey || "INTERNSHIP_OFFER",
        salutation: cand.salutation || "Mr.",
        studentName: cand.studentName,
        internshipPosition: cand.internshipPosition || "Software Engineering Intern",
        technology: cand.technology || "Full Stack Web Development",
        commencementDate: cand.commencementDate || "1st June 2026",
        continueUntilDate: cand.continueUntilDate || "30th November 2026",
        letterDate: candDate,
        universityId: candUniId,
        customUniversity: candUni,
        purpose: cand.purpose || options?.purpose,
        signatoryName: options?.signatoryName || "Akash Padhiyar",
        signatoryRole: options?.signatoryRole || "CEO",
      }).fullText;
    }

    // Optionally register/save in Academic Document Registry
    let effectiveDocNum = cand.documentNumber;
    if (options?.saveToRegistry) {
      const storedDoc = documentStore.createOfferLetter(adminEmail, {
        templateType: options?.templateKey || "INTERNSHIP_OFFER",
        documentType,
        letterDate: candDate,
        documentNumber: cand.documentNumber,
        title: candTitle,
        salutation: cand.salutation || "Mr.",
        studentName: cand.studentName,
        recipientEmail: cand.recipientEmail,
        internshipPosition: cand.internshipPosition || "Software Engineering Intern",
        commencementDate: cand.commencementDate || "1st June 2026",
        continueUntilDate: cand.continueUntilDate || "30th November 2026",
        technology: cand.technology || "Full Stack Web Development",
        descriptionContent: resolvedBodyText,
        university: candUni,
        universityId: candUniId,
        purpose: cand.purpose || options?.purpose || "Academic Internship Fulfillment",
      });
      effectiveDocNum = storedDoc.document_number;
      await syncDocMutationToSupabase("UPSERT", storedDoc);
    }

    const candWithDoc: CandidateLetterRow = {
      ...cand,
      documentNumber: effectiveDocNum,
      letterDate: candDate,
    };

    const interpolatedSubject = interpolateCustomTemplate(
      subjectTemplate.replace(/\{\{title\}\}/gi, candTitle),
      candWithDoc,
      { ...options, letterDate: candDate }
    );
    const interpolatedMessage = interpolateCustomTemplate(
      messageTemplate.replace(/\{\{title\}\}/gi, candTitle),
      candWithDoc,
      { ...options, letterDate: candDate }
    );

    const safeName = cand.studentName.replace(/[^a-zA-Z0-9]/g, "_");
    const safeDocNum = (effectiveDocNum || `CAND${i + 1}`).replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeTitle = candTitle.replace(/[^a-zA-Z0-9]/g, "_");
    const pdfFilename = `${safeDocNum}_${safeName}_${safeTitle}.pdf`;

    let pdfAttachment: { filename: string; base64Content: string } | undefined = undefined;
    if (attachPdf && cand.recipientEmail?.trim()) {
      const pdfBytes = await generateAkashOfferLetterPdf({
        salutation: cand.salutation || "Mr.",
        studentName: cand.studentName,
        internshipPosition: cand.internshipPosition || "Software Engineering Intern",
        technology: cand.technology || "Full Stack Web Development",
        commencementDate: cand.commencementDate || "1st June 2026",
        continueUntilDate: cand.continueUntilDate || "30th November 2026",
        letterDate: candDate,
        documentNumber: effectiveDocNum,
        title: candTitle,
        customDescription: isCustomEdited ? resolvedBodyText : undefined,
        isCustomEdited,
        templateType: options?.templateKey,
        universityId: candUniId,
        customUniversity: candUni,
        purpose: cand.purpose || options?.purpose,
        signatoryName: options?.signatoryName || "Akash Padhiyar",
        signatoryRole: options?.signatoryRole || "CEO",
      });
      pdfAttachment = {
        filename: pdfFilename,
        base64Content: Buffer.from(pdfBytes).toString("base64"),
      };
    }

    const extraAttachments = Array.isArray(emailOptions?.extraAttachments)
      ? emailOptions.extraAttachments.filter((att) => att?.filename && att?.base64Content)
      : [];

    const sendResult = await sendOfficialLetterEmail({
      to: cand.recipientEmail || "",
      candidateName: `${cand.salutation || "Mr."} ${cand.studentName}`.trim(),
      subject: interpolatedSubject,
      customMessage: interpolatedMessage,
      documentTitle: candTitle,
      documentNumber: effectiveDocNum,
      issuedDate: candDate,
      internshipPosition: cand.internshipPosition,
      technology: cand.technology,
      commencementDate: cand.commencementDate,
      continueUntilDate: cand.continueUntilDate,
      letterBodyText: includeLetterBodyInEmail ? resolvedBodyText : undefined,
      pdfAttachment,
      extraAttachments: extraAttachments.length > 0 ? extraAttachments : undefined,
      smtpOverride: emailOptions?.smtpOverride,
    });

    const attachedNames: string[] = [];
    if (pdfAttachment?.filename) attachedNames.push(pdfAttachment.filename);
    for (const att of extraAttachments) attachedNames.push(att.filename);

    const savedRecord = emailDeliveryStore.record({
      batchId,
      candidateId: cand.id,
      candidateName: `${cand.salutation || "Mr."} ${cand.studentName}`.trim(),
      recipientEmail: cand.recipientEmail || "",
      documentNumber: effectiveDocNum,
      documentTitle: candTitle,
      templateType: String(options?.templateKey || "INTERNSHIP_OFFER"),
      emailSubject: interpolatedSubject,
      emailMessage: interpolatedMessage,
      pdfFilename: attachedNames.length > 0 ? attachedNames.join(" + ") : pdfFilename,
      status: sendResult.status,
      provider: sendResult.provider,
      providerMessageId: sendResult.messageId,
      errorMessage: sendResult.error,
      sentBy: adminEmail,
    });

    await syncEmailRecordToSupabase(savedRecord);
    results.push(savedRecord);
  }

  const deliveredCount = results.filter((r) => r.status === "DELIVERED" || r.status === "SENT").length;
  const failedCount = results.filter((r) => r.status === "FAILED").length;
  const missingEmailCount = results.filter(
    (r) => r.status === "MISSING_EMAIL" || r.status === "INVALID_EMAIL"
  ).length;

  return {
    success: true,
    batchId,
    summary: {
      total: results.length,
      delivered: deliveredCount,
      failed: failedCount,
      missingEmail: missingEmailCount,
    },
    results,
    stats: emailDeliveryStore.getStats(),
  };
}
