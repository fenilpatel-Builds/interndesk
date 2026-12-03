import { NextRequest, NextResponse } from "next/server";
import { resolveAdminAuth } from "../../../../../lib/auth/admin-request-auth";
import { getStudentFullProfile } from "../../../../../lib/students/student-profile-360";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveAdminAuth(
      req,
      "Access Denied: Only Administrators can inspect complete student profiles."
    );
    if (!auth.ok) {
      return NextResponse.json({ error: auth.error }, { status: auth.status });
    }

    const { searchParams } = new URL(req.url);
    const email = searchParams.get("email") || "";
    const id = searchParams.get("id") || "";
    const name = searchParams.get("name") || "";
    const forceRefresh = searchParams.get("refresh") === "1";

    if (!email && !id) {
      return NextResponse.json(
        { error: "Student email or id is required." },
        { status: 400 }
      );
    }

    const profileData = await getStudentFullProfile({ email, id, name, forceRefresh });
    if (!profileData) {
      return NextResponse.json({ error: "Student not found." }, { status: 404 });
    }

    return NextResponse.json({
      success: true,
      ...profileData,
    });
  } catch (err: unknown) {
    const message =
      err instanceof Error ? err.message : "Failed to load complete student profile.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
