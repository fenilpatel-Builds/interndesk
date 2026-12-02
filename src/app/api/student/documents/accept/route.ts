import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import {
  documentStore,
  syncDocMutationToSupabase,
  syncDocumentsWithSupabase,
} from "@/lib/documents/document-store";

export async function POST(req: Request) {
  try {
    const cookieStore = await cookies();
    const token =
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;
    const session = safeParseSession(token);

    if (!session) {
      return NextResponse.json(
        { error: "Authentication required." },
        { status: 401 }
      );
    }

    const { documentId, candidateName } = await req.json();
    if (!documentId) {
      return NextResponse.json(
        { error: "Document ID is required." },
        { status: 400 }
      );
    }

    await syncDocumentsWithSupabase();
    const targetDoc = documentStore.getById(documentId);
    if (!targetDoc) {
      return NextResponse.json(
        { error: "Document not found." },
        { status: 404 }
      );
    }

    const sessionEmail = (session.email || "").toLowerCase().trim();
    const ownerDocs = documentStore.getForStudent(sessionEmail, session.name);
    if (!ownerDocs.some((d) => d.id === targetDoc.id)) {
      return NextResponse.json(
        { error: "Access Denied: You can only accept your own documents." },
        { status: 403 }
      );
    }

    if (targetDoc.status === "PENDING_APPROVAL" || targetDoc.approval_status === "PENDING") {
      return NextResponse.json(
        { error: "Document is locked pending administrator verification and approval." },
        { status: 403 }
      );
    }

    const acceptedDoc = documentStore.acceptDocument(
      documentId,
      candidateName || session.name
    );

    if (!acceptedDoc) {
      return NextResponse.json(
        { error: "Document not found." },
        { status: 404 }
      );
    }

    await syncDocMutationToSupabase("UPSERT", acceptedDoc);

    return NextResponse.json({
      success: true,
      message: "Offer letter accepted successfully!",
      document: acceptedDoc,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to accept document";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

