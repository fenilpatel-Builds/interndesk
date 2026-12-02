import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  documentStore,
  redactUnapprovedDocumentForStudent,
} from "../src/lib/documents/document-store";
import {
  inferFormatFromFilename,
  studyMaterialsStore,
} from "../src/lib/learning/materials-store";

describe("Student Offer Letter Isolation, Locking & Redaction", () => {
  const newStudentA = `new.intern.a.${Date.now()}@example.com`;
  const newStudentB = `new.intern.b.${Date.now()}@example.com`;

  beforeEach(() => {
    documentStore.deleteDocumentsForStudent(newStudentA);
    documentStore.deleteDocumentsForStudent(newStudentB);
  });

  afterEach(() => {
    documentStore.deleteDocumentsForStudent(newStudentA);
    documentStore.deleteDocumentsForStudent(newStudentB);
  });

  it("newly registered student sees 0 letters and never receives another student's offer letter", () => {
    // Request a letter for Student A
    documentStore.requestOneTimeInternshipLetter({
      studentEmail: newStudentA,
      studentName: "Aarav Patel",
      documentType: "OFFER_LETTER",
      technology: "Full Stack Web Development",
      salutation: "Mr.",
    });

    // Student A sees only their own request
    const docsA = documentStore.getForStudent(newStudentA, "Aarav Patel");
    expect(docsA).toHaveLength(1);
    expect(docsA[0].recipient_email).toBe(newStudentA);

    // Newly registered Student B sees ZERO documents
    const docsB = documentStore.getForStudent(newStudentB, "Rohan Mehta");
    expect(docsB).toHaveLength(0);

    // Empty email returns ZERO documents (no anonymous/Fenil leakage)
    expect(documentStore.getForStudent("", "Student Intern")).toHaveLength(0);
  });

  it("redacts full letter content and verification code for PENDING_APPROVAL documents", () => {
    const pending = documentStore.requestOneTimeInternshipLetter({
      studentEmail: newStudentA,
      studentName: "Aarav Patel",
      documentType: "OFFER_LETTER",
      technology: "AI & Machine Learning",
      salutation: "Mr.",
      immediateApproval: false,
    });

    const redacted = redactUnapprovedDocumentForStudent(pending);
    expect(redacted.status).toBe("PENDING_APPROVAL");
    expect(redacted.description_content).toBe("");
    expect(redacted.verification_code).toBe("LOCKED-PENDING-APPROVAL");
    expect(redacted.attached_file).toBeUndefined();

    // Once admin approves, full letter content & verification code unlock
    const approved = documentStore.approveDocument(pending.id, "Akash Padhiyar");
    expect(approved).not.toBeNull();
    const afterApproval = redactUnapprovedDocumentForStudent(approved!);
    expect(afterApproval.status).toBe("ISSUED");
    expect(afterApproval.description_content?.length).toBeGreaterThan(100);
    expect(afterApproval.verification_code).toBe(approved!.verification_code);
  });
});

describe("Admin Notes & PPT/PDF Study Materials Lifecycle", () => {
  const createdIds: string[] = [];

  afterEach(() => {
    while (createdIds.length > 0) {
      const id = createdIds.pop();
      if (id) studyMaterialsStore.deleteMaterial(id);
    }
  });

  it("infers PDF, PPT, DOC, VIDEO, and NOTES formats accurately from filenames", () => {
    expect(inferFormatFromFilename("Week1_Slides.pptx")).toBe("PPT");
    expect(inferFormatFromFilename("Deck.ppt")).toBe("PPT");
    expect(inferFormatFromFilename("Architecture_Guide.pdf")).toBe("PDF");
    expect(inferFormatFromFilename("Lab_Manual.docx")).toBe("DOC");
    expect(inferFormatFromFilename("Lecture_Notes.md")).toBe("NOTES");
    expect(inferFormatFromFilename("Demo.mp4")).toBe("VIDEO");
  });

  it("stores uploaded PPTX/PDF binary files and written notes, and deletes them cleanly", () => {
    const sampleBytes = Buffer.from("%PDF-1.4 sample test content", "utf-8");
    const uniqueFile = `test-${Date.now()}-slides.pptx`;
    studyMaterialsStore.saveLocalFile(uniqueFile, sampleBytes);

    const added = studyMaterialsStore.addMaterial({
      title: "Deep Learning Week 2 PPTX",
      description: "Transformer self-attention walkthrough slides.",
      notesContent: "## Key Points\n- Multi-head attention\n- Positional encodings",
      subjectId: "sub3",
      category: "AI",
      format: "PPT",
      fileName: "Week2_Transformers.pptx",
      fileSizeBytes: sampleBytes.length,
      mimeType: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      localFileName: uniqueFile,
      uploadedBy: "Akash Padhiyar",
    });
    createdIds.push(added.id);

    const fetched = studyMaterialsStore.getById(added.id);
    expect(fetched).not.toBeNull();
    expect(fetched?.format).toBe("PPT");
    expect(fetched?.fileName).toBe("Week2_Transformers.pptx");

    const loadedBytes = studyMaterialsStore.readLocalFile(uniqueFile);
    expect(loadedBytes?.toString("utf-8")).toBe("%PDF-1.4 sample test content");

    const removed = studyMaterialsStore.deleteMaterial(added.id);
    expect(removed?.id).toBe(added.id);
    expect(studyMaterialsStore.getById(added.id)).toBeNull();
    expect(studyMaterialsStore.readLocalFile(uniqueFile)).toBeNull();
  });
});
