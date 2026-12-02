import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import { liveAttendanceStore, loadSupabaseLiveAttendanceOverrides, DEFAULT_STUDENT_PROFILES } from "@/lib/attendance/live-attendance-store";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";

export async function GET(req: NextRequest) {
  try {
    // Load file-based records (works for local dev; may be stale on Vercel serverless)
    const list = liveAttendanceStore.getAll();

    // Load Supabase overrides: latest status per email written by any Lambda instance today
    const supabaseOverrides = await loadSupabaseLiveAttendanceOverrides();

    // Merge: Supabase wins on any overlapping email (more recent than file-based data)
    const enriched = list.map((item) => {
      const email = item.studentEmail.toLowerCase().trim();
      const override = supabaseOverrides[email];
      if (!override) return item;
      return { ...item, ...override };
    });

    // Add any Supabase-only entries not yet in the file-based list
    // (e.g. a student who clocked in on a fresh Lambda instance with empty /tmp)
    for (const [email, override] of Object.entries(supabaseOverrides)) {
      const alreadyIn = enriched.some((e) => e.studentEmail.toLowerCase().trim() === email);
      if (alreadyIn) continue;
      // Skip admins
      if (isUserAdmin(email)) continue;
      const prof = DEFAULT_STUDENT_PROFILES[email];
      if (prof) {
        enriched.push({
          studentId: `usr-live-${email.replace(/[^a-z0-9]/g, "")}`,
          studentName: prof.name,
          studentEmail: email,
          technology: override.technology || prof.technology,
          college: override.college || prof.college,
          currentTask: override.currentTask || prof.currentTask,
          shiftHours: override.shiftHours || prof.shiftHours || "10:00 AM – 07:00 PM",
          status: override.status || "NOT_CHECKED_IN",
          clockInTime: override.clockInTime ?? null,
          clockOutTime: override.clockOutTime ?? null,
          currentBreak: override.currentBreak ?? null,
          breakDurationMinutes: override.breakDurationMinutes ?? 0,
          workedMinutes: override.workedMinutes ?? 0,
          lastHeartbeat: override.lastHeartbeat || new Date().toISOString(),
          location: override.location || prof.location,
        });
      }
    }

    const summary = {
      total: enriched.length,
      working: enriched.filter((s) => s.status === "WORKING").length,
      onBreak: enriched.filter((s) => s.status === "ON_BREAK").length,
      completed: enriched.filter((s) => s.status === "COMPLETED").length,
      notCheckedIn: enriched.filter((s) => s.status === "NOT_CHECKED_IN").length,
    };

    return NextResponse.json({
      success: true,
      summary,
      students: enriched,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load live attendance";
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

    const email = body.email || session?.email;
    if (!email) {
      return NextResponse.json({ error: "Email is required" }, { status: 400 });
    }

    const updated = liveAttendanceStore.updateStudentStatus(email, {
      status: body.status,
      clockInTime: body.clockInTime,
      clockOutTime: body.clockOutTime,
      currentBreak: body.currentBreak,
      breakDurationMinutes: body.breakDurationMinutes,
      workedMinutes: body.workedMinutes,
      location: body.location,
    });

    return NextResponse.json({
      success: true,
      attendance: updated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update live attendance";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

