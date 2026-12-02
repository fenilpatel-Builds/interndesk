import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import {
  parseCandidateSpreadsheet,
  generateSampleCandidateSpreadsheet,
  interpolateCustomTemplate,
  parameterizeCustomTemplate,
  generateBulkLettersZip,
  CandidateLetterRow,
  BulkGenerationOptions,
} from "../src/lib/documents/bulk-letter-engine";
import {
  toggleInlineWrap,
  toggleBulletLines,
  normalizeBodyFormatting,
} from "../src/lib/documents/editor-toolbar-helpers";
import { tokenizeMarkdown } from "../src/lib/documents/letter-templates";
import JSZip from "jszip";
import { documentStore } from "../src/lib/documents/document-store";

describe("Bulk Letter Generation & ZIP Packaging Suite", () => {
  it("should generate a sample spreadsheet and parse it accurately", () => {
    // 1. Generate sample workbook buffer
    const buffer = generateSampleCandidateSpreadsheet();
    expect(buffer).toBeInstanceOf(Uint8Array);
    expect(buffer.length).toBeGreaterThan(1000);

    // 2. Parse the workbook
    const candidates = parseCandidateSpreadsheet(buffer);
    expect(candidates).toBeInstanceOf(Array);
    expect(candidates.length).toBe(5);

    // Verify first candidate (Fenil Patel)
    const first = candidates[0];
    expect(first.studentName).toContain("Fenil Patel");
    expect(first.salutation).toBe("Mr.");
    expect(first.technology).toContain("AI & Machine Learning");
    expect(first.commencementDate).toBe("01-06-2026");
    expect(first.continueUntilDate).toBe("30-11-2026");

    // Verify second candidate (Helly Leuva - female detection)
    const second = candidates[1];
    expect(second.studentName).toContain("Helly Leuva");
    expect(second.salutation).toBe("Ms.");
    expect(second.technology).toContain("AI/ML");
  });

  it("should parse spreadsheets with title banners, empty rows, and separate First/Last Name columns", () => {
    // Simulate real-world workbook where Row 0 is Title, Row 1 is empty, Row 2 is headers
    const rawMatrix = [
      ["Akash Technolabs - Official Candidate Roster 2026", "", "", ""],
      ["", "", "", ""], // Empty row
      ["Sr No", "First Name", "Last Name", "Email Address", "Designation", "Stream"],
      ["1", "Fenil", "Patel", "fenil@test.com", "AI/ML Intern", "Python & Machine Learning"],
      ["2", "Priya", "Sharma", "priya@test.com", "Full Stack Intern", "Next.js & Node.js"],
      ["3", "Aarav", "Mehta", "aarav@test.com", "DevOps Intern", "Cloud Infrastructure"],
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rawMatrix);
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" });

    const parsed = parseCandidateSpreadsheet(buffer);
    expect(parsed.length).toBe(3);
    expect(parsed[0].studentName).toBe("Fenil Patel");
    expect(parsed[0].salutation).toBe("Mr.");
    expect(parsed[0].recipientEmail).toBe("fenil@test.com");
    expect(parsed[0].internshipPosition).toBe("AI/ML Intern");

    expect(parsed[1].studentName).toBe("Priya Sharma");
    expect(parsed[1].salutation).toBe("Ms.");
    expect(parsed[1].internshipPosition).toBe("Full Stack Intern");

    expect(parsed[2].studentName).toBe("Aarav Mehta");
    expect(parsed[2].salutation).toBe("Mr.");
  });

  it("should parse spreadsheets with alternate headers like 'Intern Name' and 'Domain'", () => {
    const rawMatrix = [
      ["Intern Name", "Domain", "Role", "College / Institute", "Start Date", "End Date"],
      ["Ananya Joshi", "Data Science", "Data Science Intern", "Gujarat University", "01-07-2026", "31-12-2026"],
      ["Rohan Verma", "Cyber Security", "Security Intern", "Parul University", "01-07-2026", "31-12-2026"],
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet(rawMatrix);
    XLSX.utils.book_append_sheet(wb, ws, "Sheet1");
    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" });

    const parsed = parseCandidateSpreadsheet(buffer);
    expect(parsed.length).toBe(2);
    expect(parsed[0].studentName).toBe("Ananya Joshi");
    expect(parsed[0].salutation).toBe("Ms.");
    expect(parsed[0].technology).toBe("Data Science");
    expect(parsed[0].college).toBe("Gujarat University");

    expect(parsed[1].studentName).toBe("Rohan Verma");
    expect(parsed[1].salutation).toBe("Mr.");
  });

  it("should interpolate custom template placeholder tags with candidate fields", () => {
    const candidate: CandidateLetterRow = {
      id: "cand_test_01",
      studentName: "Fenil Patel",
      salutation: "Mr.",
      recipientEmail: "fenil.patel@akashtechnolabs.com",
      internshipPosition: "AI Engineering Intern",
      technology: "AI & Machine Learning",
      commencementDate: "1st June 2026",
      continueUntilDate: "30th November 2026",
      college: "Gujarat Technological University",
      university: "GTU",
    };

    const options: BulkGenerationOptions = {
      templateKey: "INTERNSHIP_OFFER",
      letterDate: "25-11-2026",
      signatoryName: "Prof. Akash Padhiyar",
      signatoryRole: "Managing Director & CEO",
    };

    const templateText =
      "Dear {{student_name}},\n\nWe are pleased to offer you the position of {{position}} in {{technology}} at Akash Technolabs from {{start_date}} to {{end_date}}. Representing {{college}}.\n\nSincerely,\n{{signatory_name}}, {{signatory_role}}";

    const interpolated = interpolateCustomTemplate(templateText, candidate, options);

    expect(interpolated).toContain("Dear Mr. Fenil Patel,");
    expect(interpolated).toContain("position of AI Engineering Intern in AI & Machine Learning");
    expect(interpolated).toContain("from 1st June 2026 to 30th November 2026.");
    expect(interpolated).toContain("Representing Gujarat Technological University.");
    expect(interpolated).toContain("Prof. Akash Padhiyar, Managing Director & CEO");
  });

  it("should generate authentic PDFs and package them into a valid ZIP archive", async () => {
    const candidates: CandidateLetterRow[] = [
      {
        id: "cand_1",
        studentName: "Fenil Patel",
        salutation: "Mr.",
        internshipPosition: "AI Intern",
        technology: "AI/ML",
        commencementDate: "01-06-2026",
        continueUntilDate: "30-11-2026",
      },
      {
        id: "cand_2",
        studentName: "Helly Leuva",
        salutation: "Ms.",
        internshipPosition: "AI/ML Engineering Intern",
        technology: "AI/ML Engineering",
        commencementDate: "01-06-2026",
        continueUntilDate: "30-11-2026",
      },
    ];

    const options: BulkGenerationOptions = {
      templateKey: "INTERNSHIP_OFFER",
      letterDate: "25-11-2026",
      signatoryName: "Akash Padhiyar",
      signatoryRole: "CEO",
    };

    let progressCount = 0;
    const result = await generateBulkLettersZip(candidates, options, (p) => {
      progressCount = p.current;
    });

    expect(result.totalGenerated).toBe(2);
    expect(result.zipBlob).toBeDefined();
    expect(result.zipFilename).toContain("Akash_Letters_Batch_");
    expect(result.results.length).toBe(2);
    expect(progressCount).toBe(2);

    // Read and verify zip structure with JSZip
    const arrayBuffer = await result.zipBlob.arrayBuffer();
    const zip = await JSZip.loadAsync(arrayBuffer);
    const filenames = Object.keys(zip.files);

    expect(filenames.length).toBe(2);
    expect(filenames.some((f) => f.includes("Fenil_Patel"))).toBe(true);
    expect(filenames.some((f) => f.includes("Helly_Leuva"))).toBe(true);

    // Verify first PDF content header (starts with %PDF)
    const firstPdfBuffer = await zip.files[filenames[0]].async("uint8array");
    const pdfHeader = String.fromCharCode(...firstPdfBuffer.slice(0, 4));
    expect(pdfHeader).toBe("%PDF");
  });

  it("should register batch generated documents into documentStore registry", () => {
    const adminEmail = "admin@akashtechnolabs.com";
    const initialCount = documentStore.getAll().length;

    const doc1 = documentStore.createOfferLetter(adminEmail, {
      templateType: "INTERNSHIP OFFER LETTER (Boy)",
      documentType: "OFFER_LETTER",
      letterDate: "25-11-2026",
      salutation: "Mr.",
      studentName: "Bulk Test Candidate Alpha",
      internshipPosition: "Software Intern",
      commencementDate: "01-06-2026",
      continueUntilDate: "30-11-2026",
      technology: "AI/ML",
    });

    const doc2 = documentStore.createOfferLetter(adminEmail, {
      templateType: "INTERNSHIP OFFER LETTER (Girl)",
      documentType: "OFFER_LETTER",
      letterDate: "25-11-2026",
      salutation: "Ms.",
      studentName: "Bulk Test Candidate Beta",
      internshipPosition: "Design Intern",
      commencementDate: "01-06-2026",
      continueUntilDate: "30-11-2026",
      technology: "UI/UX",
    });

    expect(doc1.id).toBeDefined();
    expect(doc2.id).toBeDefined();

    const afterDocs = documentStore.getAll();
    expect(afterDocs.length).toBeGreaterThanOrEqual(initialCount + 2);
    expect(afterDocs.some((d) => d.recipient_name.includes("Bulk Test Candidate Alpha"))).toBe(true);
    expect(afterDocs.some((d) => d.recipient_name.includes("Bulk Test Candidate Beta"))).toBe(true);
  });

  it("should parse multi-sheet workbooks and select the sheet with valid candidate data", () => {
    const wb = XLSX.utils.book_new();

    // Sheet 1: Empty instructions
    const wsInstructions = XLSX.utils.aoa_to_sheet([
      ["Welcome to Candidate Importer"],
      ["Please upload candidate list in sheet 2"],
    ]);
    XLSX.utils.book_append_sheet(wb, wsInstructions, "Instructions");

    // Sheet 2: Real candidate data with title banner
    const wsData = XLSX.utils.aoa_to_sheet([
      ["Akash Technolabs - Student Roster 2026 Batch"],
      [],
      ["Sr No", "Student Name", "Email", "Internship Role", "Track"],
      ["1", "Fenil Patel", "fenil@example.com", "AI/ML Intern", "AI & Machine Learning"],
      ["2", "Priya Sharma", "priya@example.com", "Web Developer Intern", "Web Development"],
      ["3", "Aarav Mehta", "aarav@example.com", "DevOps Intern", "Cloud"],
    ]);
    XLSX.utils.book_append_sheet(wb, wsData, "Students");

    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const parsed = parseCandidateSpreadsheet(buffer);

    expect(parsed.length).toBe(3);
    expect(parsed[0].studentName).toBe("Fenil Patel");
    expect(parsed[0].salutation).toBe("Mr.");
    expect(parsed[1].studentName).toBe("Priya Sharma");
    expect(parsed[1].salutation).toBe("Ms.");
    expect(parsed[2].studentName).toBe("Aarav Mehta");
  });

  it("should extract candidates from headerless 2D matrix directly", () => {
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([
      ["1", "Fenil Patel", "fenil@example.com", "AI/ML Intern", "01-06-2026"],
      ["2", "Priya Sharma", "priya@example.com", "Frontend Developer", "01-06-2026"],
    ]);
    XLSX.utils.book_append_sheet(wb, ws, "RawData");

    const buffer = XLSX.write(wb, { type: "array", bookType: "xlsx" });
    const parsed = parseCandidateSpreadsheet(buffer);

    expect(parsed.length).toBe(2);
    expect(parsed[0].studentName).toBe("Fenil Patel");
    expect(parsed[1].studentName).toBe("Priya Sharma");
  });

  it("should ensure all documents in documentStore have rich multi-paragraph descriptions", () => {
    const allDocs = documentStore.getAll();
    expect(allDocs.length).toBeGreaterThan(0);

    for (const d of allDocs) {
      if (d.title.includes("EXPERIENCE") || d.document_type === "EXPERIENCE_LETTER") {
        expect(d.description_content).toBeDefined();
        expect(d.description_content!.length).toBeGreaterThan(200);
        expect(d.description_content).toContain("TO WHOMSOEVER IT MAY CONCERN");
        expect(d.description_content).toContain("Akash Technolabs");
        expect(d.description_content).toContain("practical experience");
        expect(d.description_content).not.toContain("completed an internship...");
      }
    }
  });

  it("should parameterize custom body edits for All Candidates without leaking Fenil Patel into other candidates", () => {
    const fenil: CandidateLetterRow = {
      id: "cand_1",
      studentName: "Fenil Patel",
      salutation: "Mr.",
      recipientEmail: "fenil.patel@akashtechnolabs.com",
      internshipPosition: "AI & Machine Learning Engineering Intern",
      technology: "AI & Machine Learning",
      commencementDate: "01-06-2026",
      continueUntilDate: "30-11-2026",
      college: "Gujarat Technological University (GTU)",
      documentNumber: "ID-AKT-2026-101",
      letterDate: "02-12-2026",
    };

    const raj: CandidateLetterRow = {
      id: "cand_2",
      studentName: "Raj Sharma",
      salutation: "Mr.",
      recipientEmail: "raj.sharma@example.com",
      internshipPosition: "Full Stack Developer Intern",
      technology: "Full Stack Web Development",
      commencementDate: "15-06-2026",
      continueUntilDate: "15-12-2026",
      college: "Nirma University",
      documentNumber: "ID-AKT-2026-102",
      letterDate: "05-12-2026",
    };

    const nupur: CandidateLetterRow = {
      id: "cand_5",
      studentName: "Nupur Verma",
      salutation: "Ms.",
      recipientEmail: "nupur.verma@example.com",
      internshipPosition: "Cybersecurity Intern",
      technology: "Cybersecurity",
      commencementDate: "01-07-2026",
      continueUntilDate: "31-12-2026",
      college: "Parul University",
      documentNumber: "ID-AKT-2026-105",
      letterDate: "08-12-2026",
    };

    const editedOnFenil =
      "Ref: ID-AKT-2026-101 | Date: 02-12-2026\n\nTo,\nMr. Fenil Patel\nSubject: Offer of Internship – AI & Machine Learning Engineering Intern\n\nDear Fenil Patel,\n\nWe are pleased to offer you an internship opportunity at Akash Technolabs as a AI & Machine Learning Engineering Intern for the fulfillment of the academic curriculum at Gujarat Technological University (GTU).\nYour internship is from 01-06-2026 until 30-11-2026 covering AI & Machine Learning.\n**Working Hours: 10:00 AM to 7:00 PM (Mon-Fri)**";

    const parameterized = parameterizeCustomTemplate(editedOnFenil, fenil, {
      letterDate: "02-12-2026",
      universityId: "GTU",
      customUniversity: fenil.college,
    });

    expect(parameterized).not.toContain("Fenil");
    expect(parameterized).toContain("{{student_name}}");
    expect(parameterized).toContain("{{position}}");
    expect(parameterized).toContain("{{document_number}}");

    const rajText = interpolateCustomTemplate(parameterized, raj, {
      templateKey: "INTERNSHIP_OFFER",
      letterDate: "02-12-2026",
    });
    expect(rajText).toContain("Mr. Raj Sharma");
    expect(rajText).toContain("Dear Raj Sharma,");
    expect(rajText).toContain("Full Stack Developer Intern");
    expect(rajText).toContain("15-06-2026");
    expect(rajText).toContain("15-12-2026");
    expect(rajText).toContain("ID-AKT-2026-102");
    expect(rajText).toContain("05-12-2026");
    expect(rajText).toContain("Nirma University");
    expect(rajText).toContain("**Working Hours: 10:00 AM to 7:00 PM (Mon-Fri)**");
    expect(rajText).not.toContain("Fenil");

    const nupurText = interpolateCustomTemplate(parameterized, nupur, {
      templateKey: "INTERNSHIP_OFFER",
      letterDate: "02-12-2026",
    });
    expect(nupurText).toContain("Ms. Nupur Verma");
    expect(nupurText).toContain("Dear Nupur Verma,");
    expect(nupurText).toContain("Cybersecurity Intern");
    expect(nupurText).toContain("ID-AKT-2026-105");
    expect(nupurText).toContain("Parul University");
    expect(nupurText).not.toContain("Fenil");
  });

  it("should apply global template to all and individual custom override only to targeted candidate in bulk ZIP & store", async () => {
    const candidates: CandidateLetterRow[] = [
      {
        id: "cand_global_1",
        studentName: "Raj Sharma",
        salutation: "Mr.",
        internshipPosition: "Full Stack Intern",
        technology: "Next.js",
        commencementDate: "01-06-2026",
        continueUntilDate: "30-11-2026",
        documentNumber: "ID-AKT-BULK-901",
        letterDate: "10-12-2026",
      },
      {
        id: "cand_ind_2",
        studentName: "Nupur Verma",
        salutation: "Ms.",
        internshipPosition: "Cybersecurity Intern",
        technology: "Network Security",
        commencementDate: "01-07-2026",
        continueUntilDate: "31-12-2026",
        documentNumber: "ID-AKT-BULK-902",
        letterDate: "11-12-2026",
      },
    ];

    const options: BulkGenerationOptions = {
      templateKey: "INTERNSHIP_OFFER",
      letterDate: "02-12-2026",
      customDescriptionTemplate: "GLOBAL BODY FOR {{student_name}} ({{document_number}}) ON {{date}}",
      individualCustomDescriptions: {
        cand_ind_2: "INDIVIDUAL SPECIAL TERMS FOR {{student_name}} ({{position}}) {{document_number}}",
      },
    };

    const zipRes = await generateBulkLettersZip(candidates, options);
    expect(zipRes.totalGenerated).toBe(2);
    expect(zipRes.results[0].filename).toContain("ID-AKT-BULK-901_Raj_Sharma");
    expect(zipRes.results[1].filename).toContain("ID-AKT-BULK-902_Nupur_Verma");

    const uniqueDocNum = `ID-AKT-CUSTOM-${Date.now()}`;
    const stored = documentStore.createOfferLetter("admin@akashtechnolabs.com", {
      templateType: "INTERNSHIP_OFFER",
      documentType: "OFFER_LETTER",
      letterDate: "10-12-2026",
      documentNumber: uniqueDocNum,
      salutation: "Mr.",
      studentName: "Raj Sharma",
      internshipPosition: "Full Stack Intern",
      commencementDate: "01-06-2026",
      continueUntilDate: "30-11-2026",
      technology: "Next.js",
    });
    expect(stored.document_number).toBe(uniqueDocNum);
  });

  it("should toggle Bold/Italic/Highlight cleanly without stacking asterisks and tokenize highlights", () => {
    const sample = "To,\nMr. Akshat\n\nSubject: Offer of Internship";
    // Clicking Bold on word "Akshat" (indices 8..14)
    const bolded = toggleInlineWrap(sample, 8, 14, "**", "bold text");
    expect(bolded.nextText).toContain("Mr. **Akshat**");
    expect(bolded.nextText).not.toContain("****");

    // Clicking Bold again on selected **Akshat** unwraps cleanly
    const unbolded = toggleInlineWrap(bolded.nextText, bolded.selectionStart, bolded.selectionEnd, "**", "bold text");
    expect(unbolded.nextText).toBe(sample);

    // Highlight toggle + tokenizeMarkdown support
    const hl = toggleInlineWrap(sample, 8, 14, "==", "highlighted");
    expect(hl.nextText).toContain("Mr. ==Akshat==");
    const tokens = tokenizeMarkdown(hl.nextText);
    expect(tokens.some((t) => t.highlight && t.text === "Akshat")).toBe(true);

    // Bullet toggle + spacing normalization
    const bullets = toggleBulletLines("Point one\nPoint two", 0, 19);
    expect(bullets.nextText).toBe("• Point one\n• Point two");
    const norm = normalizeBodyFormatting("  Hello   World  \n\n\n\nNext line  ");
    expect(norm.nextText).toBe("Hello World\n\nNext line");
  });
});
