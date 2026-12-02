import { describe, it, expect, beforeEach, vi } from "vitest";
import { sendOfficialLetterEmail } from "../src/lib/auth/email-service";
import {
  clearSmtpStoreForTesting,
  clearStoredSmtpConfig,
  decryptSmtpPayload,
  encryptSmtpPayload,
  getStoredSmtpConfig,
  saveStoredSmtpConfig,
} from "../src/lib/auth/smtp-settings-store";
import { emailDeliveryStore } from "../src/lib/documents/email-delivery-store";
import {
  dispatchBulkLetterEmails,
  getBulkEmailDispatchHistory,
} from "../src/lib/documents/bulk-email-dispatcher";
import {
  isValidEmailAddress,
  isPlaceholderEmailDomain,
  isDeliverableEmailAddress,
} from "../src/lib/documents/attachment-helpers";

vi.mock("../src/lib/auth/email-service", async () => {
  const actual = await vi.importActual<typeof import("../src/lib/auth/email-service")>(
    "../src/lib/auth/email-service"
  );
  return {
    ...actual,
    sendOfficialLetterEmail: vi.fn(async (opts) => {
      if (!opts.to || !opts.to.trim()) {
        return {
          success: false,
          status: "MISSING_EMAIL" as const,
          provider: "NONE" as const,
          error: "Candidate record does not have an email address.",
        };
      }
      if (opts.to.includes("bounce")) {
        return {
          success: false,
          status: "FAILED" as const,
          provider: "SMTP" as const,
          error: "Mailbox unavailable / bounced recipient.",
        };
      }
      return {
        success: true,
        status: "DELIVERED" as const,
        provider: "SMTP" as const,
        messageId: `msg_${opts.to}`,
      };
    }),
  };
});

describe("Bulk Letter Email Dispatch & Delivery History", () => {
  beforeEach(() => {
    emailDeliveryStore.clearForTesting();
    clearSmtpStoreForTesting();
    vi.clearAllMocks();
  });

  it("validates missing and malformed recipient emails honestly without faking delivery", async () => {
    const realService = await vi.importActual<typeof import("../src/lib/auth/email-service")>(
      "../src/lib/auth/email-service"
    );
    const missing = await realService.sendOfficialLetterEmail({
      to: "",
      candidateName: "No Email Student",
      subject: "Offer Letter",
      customMessage: "Hello",
      documentTitle: "INTERNSHIP OFFER LETTER",
    });
    expect(missing.success).toBe(false);
    expect(missing.status).toBe("MISSING_EMAIL");

    const invalid = await realService.sendOfficialLetterEmail({
      to: "not-an-email",
      candidateName: "Bad Email Student",
      subject: "Offer Letter",
      customMessage: "Hello",
      documentTitle: "INTERNSHIP OFFER LETTER",
    });
    expect(invalid.success).toBe(false);
    expect(invalid.status).toBe("INVALID_EMAIL");
  });

  it("dispatches each candidate's personalized letter + PDF to their own Excel email and logs Delivered/Failed/Missing in history", async () => {
    const data = await dispatchBulkLetterEmails({
      adminEmail: "akash@akashtechnolabs.com",
      candidates: [
        {
          id: "c1",
          studentName: "Fenil Patel",
          salutation: "Mr.",
          recipientEmail: "fenil.patel@akashtechnolabs.com",
          internshipPosition: "AI/ML Intern",
          technology: "AI/ML",
          commencementDate: "01-06-2026",
          continueUntilDate: "30-11-2026",
          documentNumber: "ID-AKT-101",
        },
        {
          id: "c2",
          studentName: "Raj Sharma",
          salutation: "Mr.",
          recipientEmail: "raj.bounce@example.com",
          internshipPosition: "Full Stack Intern",
          technology: "Next.js",
          commencementDate: "15-06-2026",
          continueUntilDate: "15-12-2026",
          documentNumber: "ID-AKT-102",
        },
        {
          id: "c3",
          studentName: "Nupur Verma",
          salutation: "Ms.",
          recipientEmail: "",
          internshipPosition: "Cybersecurity Intern",
          technology: "Cybersecurity",
          commencementDate: "01-07-2026",
          continueUntilDate: "31-12-2026",
          documentNumber: "ID-AKT-103",
        },
      ],
      options: {
        templateKey: "INTERNSHIP_OFFER",
        letterDate: "02-12-2026",
        saveToRegistry: false,
      },
      emailOptions: {
        subjectTemplate: "Offer Letter for {{student_name}} ({{document_number}})",
        messageTemplate: "Hello {{name}}, welcome to {{position}} track.",
        attachPdf: true,
      },
    });

    expect(data.success).toBe(true);
    expect(data.summary).toEqual({
      total: 3,
      delivered: 1,
      failed: 1,
      missingEmail: 1,
    });

    // Verify Fenil received Fenil's subject, message, and PDF attachment
    expect(data.results[0].recipientEmail).toBe("fenil.patel@akashtechnolabs.com");
    expect(data.results[0].emailSubject).toBe("Offer Letter for Mr. Fenil Patel (ID-AKT-101)");
    expect(data.results[0].emailMessage).toBe("Hello Fenil Patel, welcome to AI/ML Intern track.");
    expect(data.results[0].status).toBe("DELIVERED");
    expect(data.results[0].pdfFilename).toContain("ID-AKT-101_Fenil_Patel");

    // Verify Raj's failed bounce was accurately recorded with error reason
    expect(data.results[1].status).toBe("FAILED");
    expect(data.results[1].errorMessage).toContain("bounced");
    expect(data.results[1].emailMessage).toBe("Hello Raj Sharma, welcome to Full Stack Intern track.");

    // Verify Nupur's missing email was caught honestly
    expect(data.results[2].status).toBe("MISSING_EMAIL");

    // Verify persisted history + stats
    const historyPayload = await getBulkEmailDispatchHistory();
    expect(historyPayload.stats.total).toBe(3);
    expect(historyPayload.stats.delivered).toBe(1);
    expect(historyPayload.stats.failed).toBe(1);
    expect(historyPayload.stats.missingOrInvalid).toBe(1);

    expect(sendOfficialLetterEmail).toHaveBeenCalledTimes(3);
  });

  it("forwards custom uploaded extraAttachments alongside signed PDF for single and bulk dispatches", async () => {
    const sampleBase64 = Buffer.from("Hello Akash Syllabus").toString("base64");
    const result = await dispatchBulkLetterEmails({
      adminEmail: "admin@akashtechnolabs.com",
      candidates: [
        {
          id: "single_1",
          studentName: "Dev Pawar",
          salutation: "Mr.",
          recipientEmail: "dev.pawar@example.com",
          internshipPosition: "Full Stack Intern",
          technology: "Next.js & PostgreSQL",
          commencementDate: "01-06-2026",
          continueUntilDate: "30-11-2026",
          documentNumber: "ID-AKT-555",
        },
      ],
      options: {
        templateKey: "INTERNSHIP_OFFER",
        letterDate: "02-12-2026",
        saveToRegistry: false,
      },
      emailOptions: {
        subjectTemplate: "Welcome {{name}} - {{title}}",
        messageTemplate: "Please find your offer letter and onboarding syllabus attached.",
        attachPdf: true,
        extraAttachments: [
          {
            filename: "Onboarding_Syllabus.pdf",
            base64Content: sampleBase64,
            contentType: "application/pdf",
          },
        ],
      },
    });

    expect(result.summary.delivered).toBe(1);
    expect(result.results[0].pdfFilename).toContain("ID-AKT-555_Dev_Pawar");
    expect(result.results[0].pdfFilename).toContain("Onboarding_Syllabus.pdf");

    expect(sendOfficialLetterEmail).toHaveBeenCalledTimes(1);
    const callArg = vi.mocked(sendOfficialLetterEmail).mock.calls[0][0];
    expect(callArg.pdfAttachment?.filename).toContain("ID-AKT-555_Dev_Pawar");
    expect(callArg.extraAttachments).toHaveLength(1);
    expect(callArg.extraAttachments?.[0]).toMatchObject({
      filename: "Onboarding_Syllabus.pdf",
      base64Content: sampleBase64,
      contentType: "application/pdf",
    });

    expect(isValidEmailAddress("dev.pawar@example.com")).toBe(true);
    expect(isPlaceholderEmailDomain("dev.pawar@example.com")).toBe(true);
    expect(isDeliverableEmailAddress("dev.pawar@example.com")).toBe(false);
    expect(isDeliverableEmailAddress("dev.pawar@akashtechnolabs.com")).toBe(true);
    expect(isValidEmailAddress("bad-email")).toBe(false);
    expect(isValidEmailAddress("")).toBe(false);
  });

  it("blocks @example.com placeholder recipients upfront and forwards smtpOverride when provided", async () => {
    const realService = await vi.importActual<typeof import("../src/lib/auth/email-service")>(
      "../src/lib/auth/email-service"
    );
    const placeholder = await realService.sendOfficialLetterEmail({
      to: "aarav.mehta@example.com",
      candidateName: "Aarav Mehta",
      subject: "Offer Letter",
      customMessage: "Hello",
      documentTitle: "INTERNSHIP OFFER LETTER",
    });
    expect(placeholder.success).toBe(false);
    expect(placeholder.status).toBe("INVALID_EMAIL");
    expect(placeholder.error).toContain("Placeholder domain");

    const status = realService.getEmailProviderStatus();
    expect(typeof status.smtpConfigured).toBe("boolean");
    expect(typeof status.emailjsConfigured).toBe("boolean");
    expect(typeof status.canSendToExternalRecipients).toBe("boolean");

    const historyBefore = await getBulkEmailDispatchHistory();
    expect(historyBefore.providerStatus).toBeDefined();

    await dispatchBulkLetterEmails({
      adminEmail: "admin@akashtechnolabs.com",
      candidates: [
        {
          id: "smtp_1",
          studentName: "Fenil Patel",
          salutation: "Mr.",
          recipientEmail: "fenil.patel@akashtechnolabs.com",
          internshipPosition: "AI/ML Intern",
          technology: "AI/ML",
          commencementDate: "01-06-2026",
          continueUntilDate: "30-11-2026",
        },
      ],
      options: {
        templateKey: "INTERNSHIP_OFFER",
        letterDate: "02-12-2026",
        saveToRegistry: false,
      },
      emailOptions: {
        subjectTemplate: "Offer Letter",
        messageTemplate: "Attached.",
        smtpOverride: {
          host: "smtp.gmail.com",
          port: 465,
          user: "sender@gmail.com",
          pass: "abcd efgh ijkl mnop",
          fromName: "Akash Technolabs",
        },
      },
    });

    const callArg = vi.mocked(sendOfficialLetterEmail).mock.calls[0][0];
    expect(callArg.smtpOverride).toEqual({
      host: "smtp.gmail.com",
      port: 465,
      user: "sender@gmail.com",
      pass: "abcd efgh ijkl mnop",
      fromName: "Akash Technolabs",
    });
  });

  it("encrypts, saves, exposes masked status, and clears persisted SMTP settings", async () => {
    const { saved } = await saveStoredSmtpConfig(
      {
        host: "smtp.gmail.com",
        port: 465,
        user: "institute.sender@gmail.com",
        pass: "aaaa bbbb cccc dddd",
        fromName: "Akash Technolabs",
      },
      "admin@akashtechnolabs.com"
    );

    expect(saved.pass).toBe("aaaabbbbccccdddd");

    const encrypted = encryptSmtpPayload(saved);
    expect(encrypted).not.toContain("aaaabbbbccccdddd");
    const decrypted = decryptSmtpPayload(encrypted);
    expect(decrypted?.user).toBe("institute.sender@gmail.com");
    expect(decrypted?.pass).toBe("aaaabbbbccccdddd");
    expect(decryptSmtpPayload("corrupted:token:value")).toBeNull();

    const loaded = await getStoredSmtpConfig();
    expect(loaded?.user).toBe("institute.sender@gmail.com");

    const prevEnvUser = process.env.SMTP_USER;
    const prevEnvPass = process.env.SMTP_PASS;
    delete process.env.SMTP_USER;
    delete process.env.SMTP_PASS;
    try {
      const realService = await vi.importActual<typeof import("../src/lib/auth/email-service")>(
        "../src/lib/auth/email-service"
      );
      const statusSaved = await realService.getEmailProviderStatusAsync();
      expect(statusSaved.smtpConfigured).toBe(true);
      expect(statusSaved.smtpUserMasked).toBe("in***@gmail.com");
      expect(statusSaved.canSendToExternalRecipients).toBe(true);
      expect(statusSaved.source).toBe("SAVED");

      await clearStoredSmtpConfig("admin@akashtechnolabs.com");
      const statusCleared = await realService.getEmailProviderStatusAsync();
      expect(statusCleared.smtpConfigured).toBe(false);
      expect(statusCleared.source).toBe("NONE");
    } finally {
      if (prevEnvUser !== undefined) process.env.SMTP_USER = prevEnvUser;
      if (prevEnvPass !== undefined) process.env.SMTP_PASS = prevEnvPass;
    }
  });
});
