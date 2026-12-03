import { NextRequest } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "./session-token";
import { isUserAdmin } from "./admin-whitelist";

export async function resolveAdminAuth(
  req: NextRequest,
  deniedMessage: string = "Access Denied: Only Administrators can perform this action."
): Promise<{ ok: boolean; email: string; status: number; error?: string }> {
  let cookieToken =
    req.cookies.get("interndesk_user")?.value ||
    req.cookies.get("akash_user")?.value;

  if (!cookieToken) {
    try {
      const cookieStore = await cookies();
      cookieToken =
        cookieStore.get("interndesk_user")?.value ||
        cookieStore.get("akash_user")?.value;
    } catch {
      // Safe fallback when invoked directly outside Next.js AsyncLocalStorage (e.g. unit tests)
    }
  }

  const session = safeParseSession(cookieToken);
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
      error: deniedMessage,
    };
  }

  return { ok: true, email: adminEmail, status: 200 };
}
