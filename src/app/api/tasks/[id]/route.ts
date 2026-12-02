import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { safeParseSession } from "@/lib/auth/session-token";
import {
  expandEquivalentEmails,
  syncTaskMutationToSupabase,
  syncTasksWithSupabase,
  taskStore,
} from "@/lib/tasks/task-store";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";

function isSessionAdmin(email?: string, role?: string): boolean {
  return Boolean(
    isUserAdmin(email) ||
      role === "ORG_ADMIN" ||
      role === "ADMIN" ||
      role === "SUPER_ADMIN" ||
      role === "ORG_OWNER" ||
      role === "HR_COORDINATOR" ||
      role === "TRAINER_MENTOR"
  );
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const token =
      req.cookies.get("interndesk_user")?.value ||
      req.cookies.get("akash_user")?.value ||
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;

    const session = safeParseSession(token);
    const body = await req.json();

    await syncTasksWithSupabase();
    const task = taskStore.getById(id);
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    const email = (session?.email || req.headers.get("x-user-email") || "").toLowerCase().trim();
    const equivalentEmails = email ? expandEquivalentEmails(email) : new Set<string>();
    const isAdmin = isSessionAdmin(email, session?.role);
    const isAssignee = Boolean(email && equivalentEmails.has(task.assignedToEmail.toLowerCase().trim()));
    const isGroupMember = Boolean(
      email &&
        task.isGroupTask &&
        Array.isArray(task.groupMembers) &&
        task.groupMembers.some((m) => equivalentEmails.has(m.toLowerCase().trim()))
    );

    // Permission check: only assigned student, group member, or admin can update task progress/notes
    if (!isAdmin && !isAssignee && !isGroupMember) {
      return NextResponse.json(
        { error: "Access Denied: You do not have permission to modify this task." },
        { status: 403 }
      );
    }

    const updated = taskStore.updateTaskProgress(id, {
      progress: body.progress,
      status: body.status,
      completionNotes: body.completionNotes,
      submissionDetails: body.submissionDetails,
      deliverableLinks: body.deliverableLinks,
      referenceLinks: isAdmin ? body.referenceLinks : undefined,
      noteMessage: body.noteMessage,
      newLinks: body.newLinks,
      actorName: session?.name || (isAdmin ? "Akash Technolabs Admin" : task.assignedToName),
      actorEmail: email || task.assignedToEmail,
      actorRole: isAdmin ? "ADMIN" : "STUDENT",
    });

    if (updated) {
      await syncTaskMutationToSupabase("UPSERT", updated);
    }

    return NextResponse.json({
      success: true,
      task: updated,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update task";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const cookieStore = await cookies();
    const token =
      req.cookies.get("interndesk_user")?.value ||
      req.cookies.get("akash_user")?.value ||
      cookieStore.get("interndesk_user")?.value ||
      cookieStore.get("akash_user")?.value;

    const session = safeParseSession(token);
    const email = (session?.email || req.headers.get("x-user-email") || "").toLowerCase().trim();
    const isAdmin = isSessionAdmin(email, session?.role);

    if (!isAdmin) {
      return NextResponse.json(
        { error: "Access Denied: Only administrators can delete tasks." },
        { status: 403 }
      );
    }

    await syncTasksWithSupabase();
    const ok = taskStore.deleteTask(id);
    if (ok) {
      await syncTaskMutationToSupabase("DELETE", id);
    }
    return NextResponse.json({ success: ok });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete task";
    return NextResponse.json({ success: false, error: message }, { status: 500 });
  }
}
