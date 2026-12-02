import { NextRequest, NextResponse } from "next/server";
import { resolveAdminAuth } from "@/lib/auth/admin-request-auth";
import { CandidateLetterRow, BulkGenerationOptions } from "@/lib/documents/bulk-letter-engine";
import {
  dispatchBulkLetterEmails,
  getBulkEmailDispatchHistory,
  BulkEmailOptions,
} from "@/lib/documents/bulk-email-dispatcher";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAdminAuth(
      req,
      "Access Denied: Only Administrators can view or manage official letter email dispatch."
    );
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
    const auth = await resolveAdminAuth(
      req,
      "Access Denied: Only Administrators can dispatch official letter emails."
    );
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
