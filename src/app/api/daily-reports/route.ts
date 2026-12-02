import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";
import { credentialsStore } from "@/lib/auth/credentials-store";
import {
  dailyReportStore,
  syncDailyReportsWithSupabase,
  syncDailyReportToSupabase,
} from "@/lib/reports/daily-report-store";

async function resolveSession(req: NextRequest) {
  const cookieStore = await cookies();
  const token =
    req.cookies.get("interndesk_user")?.value ||
    req.cookies.get("akash_user")?.value ||
    cookieStore.get("interndesk_user")?.value ||
    cookieStore.get("akash_user")?.value;

  const session = safeParseSession(token);
  const headerEmail = req.headers.get("x-user-email");
  const email = (session?.email || headerEmail || "").toLowerCase().trim();
  const roleStr = String(session?.role || "");
  const isAdmin =
    Boolean(email && isUserAdmin(email)) ||
    roleStr === "ORG_ADMIN" ||
    roleStr === "SUPER_ADMIN" ||
    roleStr === "ADMIN" ||
    roleStr === "FACULTY";

  let name = session?.name || "";
  if ((!name || name.includes("@")) && email) {
    const acc = credentialsStore.findByEmail(email);
    if (acc?.name) name = acc.name;
  }

  return { email, name, isAdmin };
}

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveSession(req);
    if (!auth.email) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    await syncDailyReportsWithSupabase();

    if (auth.isAdmin) {
      return NextResponse.json({
        success: true,
        reports: dailyReportStore.getAllForAdmin(),
      });
    }

    return NextResponse.json({
      success: true,
      reports: dailyReportStore.getForStudent(auth.email),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load daily work reports.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveSession(req);
    if (!auth.email) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const body = await req.json();
    const { date, status, slots, studentName } = body as {
      date?: string;
      status?: "DRAFT" | "SUBMITTED";
      slots?: Array<{ id?: string; timeSlot?: string; time?: string; description?: string; desc?: string }>;
      studentName?: string;
    };

    const effectiveStatus = status === "DRAFT" ? "DRAFT" : "SUBMITTED";
    const incomingSlots = Array.isArray(slots) ? slots : [];
    const filledSlots = incomingSlots.filter(
      (s) => String(s.description ?? s.desc ?? "").trim().length > 0
    );

    if (effectiveStatus === "SUBMITTED" && filledSlots.length === 0) {
      return NextResponse.json(
        { error: "Please add at least one completed work task before submitting." },
        { status: 400 }
      );
    }

    await syncDailyReportsWithSupabase();

    const resolvedName =
      auth.name ||
      (typeof studentName === "string" ? studentName.trim() : "") ||
      auth.email.split("@")[0];

    const saved = dailyReportStore.submitOrSave({
      studentName: resolvedName,
      studentEmail: auth.email,
      date,
      status: effectiveStatus,
      entries: incomingSlots,
    });

    await syncDailyReportToSupabase(saved);

    return NextResponse.json({
      success: true,
      report: saved,
      message:
        effectiveStatus === "SUBMITTED"
          ? "Daily work report submitted to supervisor."
          : "Draft saved.",
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to save daily report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const auth = await resolveSession(req);
    if (!auth.email) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }
    if (!auth.isAdmin) {
      return NextResponse.json(
        { error: "Access Denied: Only supervisors/administrators can review daily reports." },
        { status: 403 }
      );
    }

    const body = await req.json();
    const { id, status, comment } = body as {
      id?: string;
      status?: "REVIEWED" | "NEEDS_REVISION";
      comment?: string;
    };

    if (!id || (status !== "REVIEWED" && status !== "NEEDS_REVISION")) {
      return NextResponse.json(
        { error: "Valid report id and status (REVIEWED or NEEDS_REVISION) are required." },
        { status: 400 }
      );
    }

    await syncDailyReportsWithSupabase();

    const updated = dailyReportStore.reviewReport(id, {
      status,
      comment: comment || "",
      reviewedBy: auth.name || auth.email,
    });

    if (!updated) {
      return NextResponse.json({ error: "Daily work report not found." }, { status: 404 });
    }

    await syncDailyReportToSupabase(updated);

    return NextResponse.json({
      success: true,
      report: updated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to review daily report.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
