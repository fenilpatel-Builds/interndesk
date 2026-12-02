import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";
import { CandidateLetterRow, BulkGenerationOptions } from "@/lib/documents/bulk-letter-engine";
import {
  dispatchBulkLetterEmails,
  getBulkEmailDispatchHistory,
  BulkEmailOptions,
} from "@/lib/documents/bulk-email-dispatcher";

async function resolveAdminAuth(
  req: NextRequest
): Promise<{ ok: boolean; email: string; status: number; error?: string }> {
  const cookieStore = await cookies();
  const token =
    req.cookies.get("interndesk_user")?.value ||
    req.cookies.get("akash_user")?.value ||
    cookieStore.get("interndesk_user")?.value ||
    cookieStore.get("akash_user")?.value;

  const session = safeParseSession(token);
  const headerEmail = req.headers.get("x-user-email");
  const adminEmail = session?.email || headerEmail || "";

  if (!adminEmail) {
    return { ok: false, email: "", status: 401, error: "Authentication required." };
  }

  const roleStr = String(session?.role || "");
  const isAdmin =
    isUserAdmin(adminEmail) ||
    roleStr === "ORG_ADMIN" ||
    roleStr === "SUPER_ADMIN" ||
    roleStr === "ADMIN";

  if (!isAdmin) {
    return {
      ok: false,
      email: adminEmail,
      status: 403,
      error: "Access Denied: Only Administrators can dispatch official letter emails.",
    };
  }

  return { ok: true, email: adminEmail, status: 200 };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAdminAuth(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }
    const payload = await getBulkEmailDispatchHistory();
    return NextResponse.json(payload);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load email delivery history.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAdminAuth(req);
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = await req.json();
    const { candidates, options, emailOptions, batchId } = body as {
      candidates: CandidateLetterRow[];
      options: BulkGenerationOptions;
      emailOptions?: BulkEmailOptions;
      batchId?: string;
    };

    if (!Array.isArray(candidates) || candidates.length === 0) {
      return NextResponse.json(
        { error: "At least one candidate is required for email dispatch." },
        { status: 400 }
      );
    }

    const result = await dispatchBulkLetterEmails({
      adminEmail: auth.email,
      candidates,
      options,
      emailOptions,
      batchId,
    });

    return NextResponse.json(result);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to dispatch emails.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
