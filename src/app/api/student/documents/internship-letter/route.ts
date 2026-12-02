import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import {
  documentStore,
  redactUnapprovedDocumentForStudent,
  syncDocMutationToSupabase,
  syncDocumentsWithSupabase,
} from "@/lib/documents/document-store";

export async function GET(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token =
      req.cookies.get("interndesk_user")?.value ||
      req.cookies.get("akash_user")?.value ||
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;

    const session = safeParseSession(token);
    const searchParams = req.nextUrl.searchParams;
    const email = session?.email || searchParams.get("email");
    const type = searchParams.get("type") || undefined;

    if (!email) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }

    await syncDocumentsWithSupabase();
    const hasRequested = documentStore.hasStudentRequestedInternshipLetter(email, type);
    const rawDoc = documentStore.getInternshipLetterForStudent(email, type);
    const isApproved = rawDoc
      ? rawDoc.status === "ISSUED" || rawDoc.status === "ACCEPTED" || rawDoc.approval_status === "APPROVED"
      : false;
    const document = rawDoc ? redactUnapprovedDocumentForStudent(rawDoc) : null;

    return NextResponse.json({
      success: true,
      hasRequested,
      isApproved,
      canRequest: !hasRequested,
      document,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to query letter status";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token =
      req.cookies.get("interndesk_user")?.value ||
      req.cookies.get("akash_user")?.value ||
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;

    const session = safeParseSession(token);
    const body = await req.json();

    const email = session?.email || body.studentEmail;
    const name = session?.name || body.studentName || "Student Intern";
    const purpose = body.purpose || "Academic Verification & Degree Practicum Credit";
    const technology = body.technology || "AI & Full Stack Enterprise Systems";
    const salutation = body.salutation === "Ms." ? "Ms." : "Mr.";
    const commencementDate = body.commencementDate || "3rd July 2026";
    const continueUntilDate = body.continueUntilDate || "30th April 2027";

    if (!email) {
      return NextResponse.json({ error: "Student email is required" }, { status: 400 });
    }

    await syncDocumentsWithSupabase();
    const documentType = body.documentType || "OFFER_LETTER";
    const title = body.title;

    // Check if student has already requested this specific document type
    if (documentStore.hasStudentRequestedInternshipLetter(email, documentType)) {
      const existingDoc = documentStore.getInternshipLetterForStudent(email, documentType);
      return NextResponse.json({
        success: false,
        error: `Single-Issuance Policy: You have already submitted a request for this credential (${documentType}). Each student is allowed one request per document type.`,
        document: existingDoc ? redactUnapprovedDocumentForStudent(existingDoc) : null,
      }, { status: 409 });
    }

    const document = documentStore.requestOneTimeInternshipLetter({
      studentEmail: email,
      studentName: name,
      purpose,
      technology,
      salutation,
      commencementDate,
      continueUntilDate,
      documentType,
      title,
      immediateApproval: false, // Strict: Requires Admin Verification & Approval
    });

    await syncDocMutationToSupabase("UPSERT", document);

    return NextResponse.json({
      success: true,
      message: `${document.title} request submitted. Awaiting verification and sign-off by Akash Technolabs Admin.`,
      document: redactUnapprovedDocumentForStudent(document),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to process request";
    return NextResponse.json({ success: false, error: message }, { status: 400 });
  }
}

