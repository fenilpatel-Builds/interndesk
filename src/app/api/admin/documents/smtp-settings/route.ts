import { NextRequest, NextResponse } from "next/server";
import { resolveAdminAuth } from "@/lib/auth/admin-request-auth";
import {
  getEmailProviderStatusAsync,
  verifySmtpConnection,
} from "@/lib/auth/email-service";
import {
  clearStoredSmtpConfig,
  saveStoredSmtpConfig,
} from "@/lib/auth/smtp-settings-store";
import type { SmtpSenderOverride } from "@/lib/documents/attachment-helpers";

export async function GET(req: NextRequest) {
  const auth = await resolveAdminAuth(
    req,
    "Access Denied: Only Administrators can inspect SMTP configuration."
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const providerStatus = await getEmailProviderStatusAsync();
  return NextResponse.json({ success: true, providerStatus });
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveAdminAuth(
      req,
      "Access Denied: Only Administrators can configure portal SMTP settings."
    );
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const body = (await req.json()) as Partial<SmtpSenderOverride>;
    const user = (body.user || "").trim();
    const pass = (body.pass || "").trim();
    const host = (body.host || "smtp.gmail.com").trim();
    const port = Number(body.port) || 465;
    const fromName = (body.fromName || "Akash Technolabs").trim();

    if (!user || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) {
      return NextResponse.json(
        { error: "Enter a valid sender email address (e.g. name@gmail.com)." },
        { status: 400 }
      );
    }

    if (!pass || pass.replace(/\s+/g, "").length < 6) {
      return NextResponse.json(
        { error: "Enter a valid 16-character Google App Password or SMTP password." },
        { status: 400 }
      );
    }

    // Verify credentials live against SMTP server before saving
    const verify = await verifySmtpConnection({ host, port, user, pass, fromName });
    if (!verify.ok) {
      return NextResponse.json(
        {
          error: `SMTP login failed: ${verify.error || "Please verify your Gmail address and 16-character Google App Password."}`,
        },
        { status: 400 }
      );
    }

    const { persistedToSupabase } = await saveStoredSmtpConfig(
      { host, port, user, pass, fromName },
      auth.email
    );
    const providerStatus = await getEmailProviderStatusAsync();

    return NextResponse.json({
      success: true,
      persistedToSupabase,
      providerStatus,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save SMTP configuration.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await resolveAdminAuth(
    req,
    "Access Denied: Only Administrators can clear saved SMTP settings."
  );
  if (!auth.ok) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  await clearStoredSmtpConfig(auth.email);
  const providerStatus = await getEmailProviderStatusAsync();
  return NextResponse.json({ success: true, providerStatus });
}
