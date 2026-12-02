import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";
import {
  documentStore,
  syncDocMutationToSupabase,
  syncDocumentsWithSupabase,
} from "@/lib/documents/document-store";

export async function POST(req: NextRequest) {
  try {
    const cookieStore = await cookies();
    const token =
      req.cookies.get("interndesk_user")?.value ||
      req.cookies.get("akash_user")?.value ||
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;

    const session = safeParseSession(token);
    const headerEmail = req.headers.get("x-user-email");
    const adminEmail = session?.email || headerEmail;

    if (!adminEmail) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const roleStr = String(session?.role || "");
    const isAdmin =
      isUserAdmin(adminEmail) ||
      roleStr === "ORG_ADMIN" ||
      roleStr === "SUPER_ADMIN" ||
      roleStr === "ADMIN";

    if (!isAdmin) {
      return NextResponse.json(
        { error: "Access Denied: Only Akash Technolabs Administrators can delete documents." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const documentId = body.documentId || body.id;

    if (!documentId) {
      return NextResponse.json({ error: "Document ID is required." }, { status: 400 });
    }

    await syncDocumentsWithSupabase();
    const existing = documentStore.getById(documentId);
    const deleted = documentStore.deleteDocument(documentId, adminEmail);
    if (!deleted) {
      return NextResponse.json({ error: "Document not found or could not be deleted." }, { status: 404 });
    }

    await syncDocMutationToSupabase("DELETE", existing?.id || documentId);

    return NextResponse.json({
      success: true,
      message: "Document revoked and permanently removed from records.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete document";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

