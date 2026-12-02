import { NextRequest, NextResponse } from "next/server";
import { verifyOtpCrossInstance } from "@/lib/auth/otp-store";
import {
  credentialsStore,
  syncCredentialMutationToSupabase,
  syncCredentialsWithSupabase,
} from "@/lib/auth/credentials-store";
import { createAdminClient } from "@/lib/supabase/admin";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { email, otp, password } = body;

    if (!email || !otp || !password) {
      return NextResponse.json(
        { success: false, message: "Email, OTP code, and new password are required." },
        { status: 400 }
      );
    }

    if (typeof password !== "string" || password.length < 6) {
      return NextResponse.json(
        { success: false, message: "Password must be at least 6 characters long." },
        { status: 400 }
      );
    }

    const cleanEmail = String(email).toLowerCase().trim();
    const cleanOtp = String(otp).trim();

    // 1. Verify OTP across serverless instances
    const otpResult = await verifyOtpCrossInstance(cleanEmail, cleanOtp);
    if (!otpResult.valid) {
      return NextResponse.json(
        { success: false, message: otpResult.error || "Invalid or expired verification code." },
        { status: 401 }
      );
    }

    // 2. Sync remote credentials and resolve account metadata
    await syncCredentialsWithSupabase();
    let account = credentialsStore.findByEmail(cleanEmail);
    let resolvedName = account?.name || "";
    const resolvedRole = account?.role || (isUserAdmin(cleanEmail) ? "ORG_ADMIN" : "STUDENT");

    // 3. Update password in Supabase Auth using Admin API (or create if user only existed locally)
    try {
      const adminClient = createAdminClient();
      const { data: users } = await adminClient.auth.admin.listUsers({ perPage: 1000 });
      const existingAuthUser = users?.users?.find((u) => u.email?.toLowerCase() === cleanEmail);

      if (existingAuthUser) {
        if (!resolvedName || resolvedName.includes("@")) {
          resolvedName =
            existingAuthUser.user_metadata?.full_name ||
            existingAuthUser.user_metadata?.name ||
            cleanEmail.split("@")[0];
        }
        await adminClient.auth.admin.updateUserById(existingAuthUser.id, {
          password,
          email_confirm: true,
        });
      }
    } catch {
      // Non-blocking fallback if Supabase Admin API is unavailable
    }

    if (!resolvedName) {
      const rawName = cleanEmail.split("@")[0].replace(/[^a-zA-Z0-9]/g, " ");
      resolvedName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    }

    // 4. Update password hash in local store & persist to Supabase audit_logs for cross-instance login
    account = credentialsStore.register({
      email: cleanEmail,
      password,
      name: resolvedName,
      role: resolvedRole,
      organizationId: account?.organizationId || "org-akash-01",
      organizationName: account?.organizationName || "Akash Technolabs",
      organizationType: account?.organizationType || "CORPORATE",
    });

    await syncCredentialMutationToSupabase("ACCOUNT_UPSERT", account);

    return NextResponse.json({
      success: true,
      message: "Password updated successfully.",
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Password reset failed.";
    return NextResponse.json({ success: false, message: msg }, { status: 500 });
  }
}
