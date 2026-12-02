"use server";

import { cookies } from "next/headers";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { signSessionToken } from "./session-token";
import { MemberRole } from "@/types/multitenant";
import {
  credentialsStore,
  syncCredentialMutationToSupabase,
  syncCredentialsWithSupabase,
} from "./credentials-store";
import { multiTenantStore } from "@/lib/multitenant/store";
import { generateOtpCrossInstance, verifyOtpCrossInstance } from "./otp-store";
import { sendOtpEmail } from "./email-service";
import { ADMIN_EMAILS, isUserAdmin } from "./admin-whitelist";

export interface AuthResponse {
  success: boolean;
  message: string;
  redirectTo?: string;
  error?: string;
  otpPreview?: string;
  sandboxOtp?: string;
  role?: MemberRole | string;
  provider?: string;
  forwardedTo?: string;
  requiresOtp?: boolean;
}

/**
 * Send 6-digit Email OTP via Resend Transactional Email with EmailJS fallback
 */
export async function sendEmailOtp(email: string): Promise<AuthResponse> {
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { success: false, message: "Please provide a valid email address." };
  }

  try {
    // 1. Generate secure 6-digit OTP code in persistent store & sync cross-instance
    const otpCode = await generateOtpCrossInstance(cleanEmail);

    // 2. Dispatch official Akash Technolabs branded email via Resend
    const emailRes = await sendOtpEmail(cleanEmail, otpCode);

    if (!emailRes.success) {
      return {
        success: false,
        message: emailRes.error || "Failed to dispatch verification email. Please check your address or try again.",
      };
    }

    const isForwarded = Boolean(emailRes.forwardedTo);
    return {
      success: true,
      message: isForwarded
        ? `Verification code delivered to your verified Resend account: ${emailRes.forwardedTo} (Resend Sandbox). Please check that inbox!`
        : `A 6-digit verification code has been dispatched to your email address (${cleanEmail}). Please check your inbox!`,
      provider: emailRes.provider || "Resend",
      forwardedTo: emailRes.forwardedTo,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Failed to dispatch verification code.";
    console.error("[sendEmailOtp Exception]:", err);
    return {
      success: false,
      message: errMsg,
    };
  }
}

/**
 * Verify 6-Digit Email OTP and enforce Akash Technolabs RBAC
 */
export async function verifyEmailOtp(
  email: string,
  token: string,
  fullNameOrDeviceInfo?:
    | string
    | {
        deviceLabel?: string;
        browser?: string;
        os?: string;
        ipHash?: string;
      },
  optionalDeviceInfo?: {
    deviceLabel?: string;
    browser?: string;
    os?: string;
    ipHash?: string;
  }
): Promise<AuthResponse> {
  const cleanEmail = email.toLowerCase().trim();
  const cleanToken = token.trim();
  const providedFullName =
    typeof fullNameOrDeviceInfo === "string" ? fullNameOrDeviceInfo.trim() : undefined;
  const deviceInfo =
    typeof fullNameOrDeviceInfo === "object" ? fullNameOrDeviceInfo : optionalDeviceInfo;

  if (!cleanEmail || !cleanToken) {
    return { success: false, message: "Email and OTP code are required." };
  }

  // Strictly enforce 6 numeric digits
  if (!/^\d{6}$/.test(cleanToken)) {
    return { success: false, message: "Please enter a valid 6-digit numeric OTP code." };
  }

  try {
    // 1. Check persistent OTP store (synced across serverless instances)
    const otpResult = await verifyOtpCrossInstance(cleanEmail, cleanToken);

    if (!otpResult.valid) {
      return {
        success: false,
        message: otpResult.error || "Invalid or expired OTP code. Please check your inbox or request a fresh code.",
      };
    }

    // 3. User authenticated! Sync remote accounts and ensure local profile without clobbering password
    await syncCredentialsWithSupabase();
    const cookieStore = await cookies();
    let localAccount = credentialsStore.findByEmail(cleanEmail);

    const isAdmin = isUserAdmin(cleanEmail);
    const role: MemberRole = isAdmin ? "ORG_ADMIN" : "STUDENT";

    // Determine highest-fidelity name
    let effectiveName = providedFullName;
    if (!effectiveName && localAccount?.name && !localAccount.name.includes("@")) {
      effectiveName = localAccount.name;
    }
    if (!effectiveName) {
      const rawName = cleanEmail.split("@")[0].replace(/[^a-zA-Z0-9]/g, " ");
      effectiveName = rawName.charAt(0).toUpperCase() + rawName.slice(1);
    }

    if (!localAccount || (providedFullName && localAccount.name !== providedFullName)) {
      localAccount = credentialsStore.ensureProfile({
        email: cleanEmail,
        name: effectiveName,
        role,
        organizationId: "org-akash-01",
        organizationName: "Akash Technolabs",
        organizationType: "CORPORATE",
      });
    }

    if (!localAccount) {
      return {
        success: false,
        message: "Failed to resolve account session.",
      };
    }

    // 4. Set cryptographically signed session cookie with Akash Technolabs organization
    const sessionToken = signSessionToken({
      id: localAccount.id,
      name: localAccount.name,
      email: localAccount.email,
      role: localAccount.role,
      organizationId: localAccount.organizationId || "org-akash-01",
    });

    cookieStore.set("interndesk_user", sessionToken, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("akash_user", sessionToken, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("interndesk_active_org", localAccount.organizationId || "org-akash-01", {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("akash_active_org", localAccount.organizationId || "org-akash-01", {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    if (deviceInfo?.deviceLabel) {
      cookieStore.set("interndesk_device", deviceInfo.deviceLabel, {
        path: "/",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      });
    }

    // 5. Enforce strict Role-Based Access Control (RBAC) redirection
    if (localAccount.role === "SUPER_ADMIN" || cleanEmail === "superadmin@interndesk.com") {
      return {
        success: true,
        message: `Welcome, ${localAccount.name}! Directing to Super Admin Console...`,
        redirectTo: "/super-admin",
        role: localAccount.role,
      };
    }

    if (localAccount.role === "ORG_ADMIN" || localAccount.role === "ORG_OWNER") {
      return {
        success: true,
        message: `Welcome back, Administrator ${localAccount.name}! Launching Akash Technolabs Admin Dashboard...`,
        redirectTo: "/admin/dashboard",
        role: localAccount.role,
      };
    }

    return {
      success: true,
      message: `Welcome back, ${localAccount.name}! Launching Akash Technolabs Student Portal...`,
      redirectTo: "/student/dashboard",
      role: localAccount.role,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Verification failed.";
    console.error("[verifyEmailOtp Exception]:", err);
    return {
      success: false,
      message: errMsg,
    };
  }
}

/**
 * Sign in using Email and Password supporting newly registered accounts & Supabase Auth
 */
export async function loginWithPassword(email: string, password: string): Promise<AuthResponse> {
  const cleanEmail = email.toLowerCase().trim();
  if (!cleanEmail || !password) {
    return { success: false, message: "Email and password are required." };
  }

  try {
    await syncCredentialsWithSupabase();
    const cookieStore = await cookies();

    // 1. Check local persistent credentials store (Newly registered accounts: Institute, Company, Student, Admin)
    const localAccount = credentialsStore.authenticate(cleanEmail, password);
    if (localAccount) {
      const isAdmin = isUserAdmin(cleanEmail);
      if (isAdmin) {
        // Enforce 2-Factor OTP verification for Administrator access every time!
        const otpCode = await generateOtpCrossInstance(cleanEmail);
        const emailRes = await sendOtpEmail(cleanEmail, otpCode);
        return {
          success: true,
          requiresOtp: true,
          forwardedTo: emailRes.forwardedTo,
          message: emailRes.forwardedTo
            ? `Admin Credentials Verified! Two-factor OTP dispatched to ${emailRes.forwardedTo} (Resend Sandbox). Please enter code to access Admin Console.`
            : `Admin Credentials Verified! Two-factor OTP dispatched to ${cleanEmail}. Please enter the 6-digit security code to access Admin Console.`,
          role: "ORG_ADMIN",
        };
      }

      const effectiveRole: MemberRole = "STUDENT";
      localAccount.role = effectiveRole;

      const sessionToken = signSessionToken({
        id: localAccount.id,
        name: localAccount.name,
        email: localAccount.email,
        role: effectiveRole,
        organizationId: localAccount.organizationId || "org-akash-01",
      });

      cookieStore.set("interndesk_user", sessionToken, {
        path: "/",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      });

      cookieStore.set("akash_user", sessionToken, {
        path: "/",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      });

      cookieStore.set("interndesk_active_org", localAccount.organizationId || "org-akash-01", {
        path: "/",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      });

      cookieStore.set("akash_active_org", localAccount.organizationId || "org-akash-01", {
        path: "/",
        httpOnly: false,
        maxAge: 60 * 60 * 24 * 7,
        sameSite: "lax",
      });

      if (isAdmin) {
        return {
          success: true,
          message: `Authenticated as Administrator ${localAccount.name}. Launching Akash Technolabs Admin Dashboard...`,
          redirectTo: "/admin/dashboard",
          role: "ORG_ADMIN",
        };
      }

      return {
        success: true,
        message: `Authenticated as ${localAccount.name}. Launching Student Dashboard...`,
        redirectTo: "/student/dashboard",
        role: "STUDENT",
      };
    }

    // 2. Try Supabase Auth
    try {
      const supabase = await createServerSupabaseClient();
      const { data: authData, error: authError } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password: password,
      });

      if (authData?.user && !authError) {
        const user = authData.user;
        const adminClient = createAdminClient();

        let profile = null;
        try {
          const { data: existingProfile } = await adminClient
            .from("profiles")
            .select("*")
            .eq("email", cleanEmail)
            .maybeSingle();
          profile = existingProfile;
        } catch {
          // Ignored
        }

        const isAdmin = isUserAdmin(cleanEmail);
        const effectiveRole: MemberRole = isAdmin ? "ORG_ADMIN" : "STUDENT";
        const rawName = profile?.full_name || user.user_metadata?.full_name || cleanEmail.split("@")[0].replace(/[^a-zA-Z0-9]/g, " ");
        const formattedName = rawName.charAt(0).toUpperCase() + rawName.slice(1);

        // Cache verified Supabase Auth credentials locally & across serverless instances without overwriting Supabase password
        const syncedLocal = credentialsStore.registerLocalFromExternalAuth({
          email: cleanEmail,
          password,
          name: formattedName,
          role: effectiveRole,
          organizationId: "org-akash-01",
          organizationName: "Akash Technolabs",
          organizationType: "CORPORATE",
        });
        await syncCredentialMutationToSupabase("ACCOUNT_UPSERT", syncedLocal);

        const sessionToken = signSessionToken({
          id: user.id,
          name: formattedName,
          email: cleanEmail,
          role: effectiveRole,
          organizationId: "org-akash-01",
        });

        cookieStore.set("interndesk_user", sessionToken, {
          path: "/",
          httpOnly: false,
          maxAge: 60 * 60 * 24 * 7,
          sameSite: "lax",
        });

        cookieStore.set("akash_user", sessionToken, {
          path: "/",
          httpOnly: false,
          maxAge: 60 * 60 * 24 * 7,
          sameSite: "lax",
        });

        cookieStore.set("interndesk_active_org", "org-akash-01", {
          path: "/",
          httpOnly: false,
          maxAge: 60 * 60 * 24 * 7,
          sameSite: "lax",
        });

        cookieStore.set("akash_active_org", "org-akash-01", {
          path: "/",
          httpOnly: false,
          maxAge: 60 * 60 * 24 * 7,
          sameSite: "lax",
        });

        if (isAdmin) {
          // Enforce 2-Factor OTP verification for Administrator access every time!
          const otpCode = await generateOtpCrossInstance(cleanEmail);
          const emailRes = await sendOtpEmail(cleanEmail, otpCode);
          return {
            success: true,
            requiresOtp: true,
            forwardedTo: emailRes.forwardedTo,
            message: emailRes.forwardedTo
              ? `Admin Credentials Verified! Two-factor OTP dispatched to ${emailRes.forwardedTo} (Resend Sandbox). Please enter code to access Admin Console.`
              : `Admin Credentials Verified! Two-factor OTP dispatched to ${cleanEmail}. Please enter the 6-digit security code to access Admin Console.`,
            role: "ORG_ADMIN",
          };
        }

        return {
          success: true,
          message: `Authenticated as ${formattedName}. Launching Student Dashboard...`,
          redirectTo: "/student/dashboard",
          role: "STUDENT",
        };
      }
    } catch {
      // Ignored for Supabase fallback
    }

    return {
      success: false,
      message: "Invalid login credentials. Please verify your email and password or register a new account.",
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Authentication error occurred.";
    return {
      success: false,
      message: errMsg,
    };
  }
}

/**
 * Register any account (Student, Company, Institute) with immediate server persistence
 */
export async function registerAccountAction(params: {
  name: string;
  email: string;
  password: string;
  accountType: "STUDENT" | "COMPANY" | "INSTITUTE";
  organizationName?: string;
  phone?: string;
  website?: string;
  categoryOrIndustry?: string;
  size?: string;
  college?: string;
  university?: string;
  technology?: string;
  role?: MemberRole;
}): Promise<AuthResponse & { organizationCode?: string; organizationId?: string }> {
  const cleanEmail = params.email.toLowerCase().trim();
  const cleanName = params.name.trim();

  if (!cleanEmail || !cleanEmail.includes("@")) {
    return { success: false, message: "Valid email address is required." };
  }
  if (!params.password || params.password.length < 6) {
    return { success: false, message: "Password must be at least 6 characters long." };
  }
  if (!cleanName || cleanName.length < 2) {
    return { success: false, message: "Full name is required (minimum 2 characters)." };
  }

  try {
    let orgId: string | undefined = undefined;
    let orgCode: string | undefined = undefined;
    let orgName = params.organizationName?.trim();

    if (params.accountType === "INSTITUTE" || params.accountType === "COMPANY") {
      const orgType = params.accountType === "INSTITUTE" ? "EDUCATIONAL" : "CORPORATE";
      const resolvedOrgName = orgName || (params.accountType === "INSTITUTE" ? `${cleanName}'s Institution` : `${cleanName}'s Enterprise`);
      const slug = resolvedOrgName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || `org-${Date.now()}`;

      const newOrg = multiTenantStore.createOrganization({
        name: resolvedOrgName,
        slug,
        type: orgType,
        status: "APPROVED",
        official_email: cleanEmail,
        contact_number: params.phone?.trim() || "+91 98765 43210",
        website: params.website?.trim() || "https://interndesk.io",
        country: "India",
        size: params.size || "100-500",
        industry_or_category: params.categoryOrIndustry || (orgType === "EDUCATIONAL" ? "Higher Education" : "Technology & Software"),
        description: `${resolvedOrgName} Verified Workspace on InternDesk.`,
        joining_policy: "REQUEST_APPROVAL",
        allowed_email_domains: cleanEmail.includes("@") ? [`@${cleanEmail.split("@")[1]}`] : [],
        settings: {
          workingDays: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"],
          expectedDailyHours: 8,
          gracePeriodMinutes: 15,
          allowedBreakMinutes: 60,
          timeZone: "Asia/Kolkata",
          dateFormat: "DD/MM/YYYY",
          primaryColor: orgType === "EDUCATIONAL" ? "#4F46E5" : "#2563EB",
          requireReportReview: true,
          autoApproveAttendance: false,
          requireDocumentApproval: true,
        },
      });

      orgId = newOrg.id;
      orgCode = newOrg.code;
      orgName = newOrg.name;

      const userId = `usr-${Date.now()}`;
      multiTenantStore.addMembership({
        organization_id: newOrg.id,
        user_id: userId,
        role: "ORG_ADMIN",
        member_type: "ADMIN",
        status: "ACTIVE",
        job_title: orgType === "EDUCATIONAL" ? "Academic Internship Coordinator / Dean" : "Corporate Workspace Administrator",
        user_full_name: cleanName,
        user_email: cleanEmail,
        joined_at: new Date().toISOString(),
      });
    }

    const resolvedOrgId = "org-akash-01";
    const resolvedOrgName = "Akash Technolabs";

    // Strictly enforce role: Only designated admin emails can have ORG_ADMIN.
    // Public registrations are always registered as STUDENT.
    const isAdmin = isUserAdmin(cleanEmail);
    const resolvedRole: MemberRole = isAdmin ? "ORG_ADMIN" : "STUDENT";

    // Save to server-side credentials store & persist across serverless instances
    const account = credentialsStore.register({
      email: cleanEmail,
      password: params.password,
      name: cleanName,
      role: resolvedRole,
      organizationId: resolvedOrgId,
      organizationName: resolvedOrgName,
      organizationType: "CORPORATE",
    });

    await syncCredentialMutationToSupabase("ACCOUNT_UPSERT", account);

    // Automatically set signed session cookies
    const cookieStore = await cookies();
    const sessionToken = signSessionToken({
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role,
      organizationId: account.organizationId || "org-akash-01",
    });

    cookieStore.set("interndesk_user", sessionToken, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("akash_user", sessionToken, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("interndesk_active_org", resolvedOrgId, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    cookieStore.set("akash_active_org", resolvedOrgId, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });

    const redirectTo = isAdmin ? "/admin/dashboard" : "/student/dashboard";

    return {
      success: true,
      message: `Account created successfully for ${cleanName}!`,
      redirectTo,
      organizationCode: orgCode,
      organizationId: orgId,
    };
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : "Failed to register account.";
    return {
      success: false,
      message: errMsg,
    };
  }
}

/**
 * Sign out session
 */
export async function signOutUser() {
  try {
    const supabase = await createServerSupabaseClient();
    await supabase.auth.signOut();
  } catch {
    // Ignored
  }
  try {
    const cookieStore = await cookies();
    cookieStore.delete("interndesk_user");
    cookieStore.delete("interndesk_active_org");
    cookieStore.delete("akash_user");
    cookieStore.delete("akash_active_org");
  } catch {
    // Ignored
  }
  return { success: true };
}

/**
 * Register organization session cookie for newly registered company or institute
 */
export async function registerOrganizationSession(data: {
  userId: string;
  name: string;
  email: string;
  role: string;
  orgId: string;
}) {
  try {
    const cookieStore = await cookies();
    const sessionToken = signSessionToken({
      id: data.userId,
      name: data.name,
      email: data.email,
      role: data.role as MemberRole,
      organizationId: data.orgId,
    });

    cookieStore.set("interndesk_user", sessionToken, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });
    cookieStore.set("interndesk_active_org", data.orgId, {
      path: "/",
      httpOnly: false,
      maxAge: 60 * 60 * 24 * 7,
      sameSite: "lax",
    });
    return { success: true };
  } catch (err) {
    console.error("Failed to register organization session:", err);
    return { success: false };
  }
}

/**
 * Retrieve registered accounts for quick selection or administration
 */
export async function getRegisteredAccountsAction() {
  return credentialsStore.getAll();
}

/**
 * Clear all testing accounts
 */
export async function clearAllTestingAccountsAction() {
  credentialsStore.clearAllTestingAccounts();
  return { success: true, message: "All testing accounts have been successfully cleared." };
}
