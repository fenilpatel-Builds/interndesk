import { NextRequest, NextResponse } from "next/server";
import { credentialsStore } from "../../../../lib/auth/credentials-store";
import { liveAttendanceStore } from "../../../../lib/attendance/live-attendance-store";
import { taskStore } from "../../../../lib/tasks/task-store";
import { activityStore } from "../../../../lib/institute/activity-store";
import { documentStore } from "../../../../lib/documents/document-store";
import { createAdminClient } from "../../../../lib/supabase/admin";
import { isUserAdmin } from "../../../../lib/auth/admin-whitelist";
import { getUnifiedStudentList, invalidateRosterCache } from "../../../../lib/students/student-roster";

export async function GET(request?: NextRequest) {
  try {
    const forceRefresh = request?.nextUrl?.searchParams?.get("refresh") === "1";
    const students = await getUnifiedStudentList({ forceRefresh });
    return NextResponse.json({ students });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load students";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const body = await request.json().catch(() => ({}));
    const { id, email, ids, emails } = body as {
      id?: string;
      email?: string;
      ids?: string[];
      emails?: string[];
    };

    // Aggregate all target identifiers
    const targetIds = new Set<string>();
    const targetEmails = new Set<string>();

    if (id) targetIds.add(id);
    if (email) targetEmails.add(email.toLowerCase().trim());
    if (Array.isArray(ids)) {
      ids.forEach((i) => i && targetIds.add(i));
    }
    if (Array.isArray(emails)) {
      emails.forEach((e) => e && targetEmails.add(e.toLowerCase().trim()));
    }

    if (targetIds.size === 0 && targetEmails.size === 0) {
      return NextResponse.json(
        { error: "Please provide valid student id(s) or email(s) to delete." },
        { status: 400 }
      );
    }

    // Resolve accounts to delete
    const allAccounts = credentialsStore.getAll();
    const studentsToDelete = allAccounts.filter(
      (a) =>
        a.role === "STUDENT" &&
        (targetIds.has(a.id) || targetEmails.has(a.email.toLowerCase().trim()))
    );

    // If specific emails/IDs were provided, ensure they are also cleaned up even if not in credentialsStore
    targetEmails.forEach((e) => {
      if (!studentsToDelete.some((s) => s.email.toLowerCase().trim() === e)) {
        studentsToDelete.push({
          id: `usr-del-${Date.now()}`,
          name: e.split("@")[0],
          email: e,
          role: "STUDENT",
          createdAt: new Date().toISOString(),
        });
      }
    });

    let deletedCount = 0;

    for (const student of studentsToDelete) {
      const cleanEmail = student.email.toLowerCase().trim();

      // 1. Delete credentials and account
      credentialsStore.delete(cleanEmail);
      if (student.id) {
        credentialsStore.deleteByIdOrEmail(student.id);
      }

      // 2. Delete live attendance records
      liveAttendanceStore.deleteStudent(cleanEmail);

      // 3. Delete tasks assigned to this student
      taskStore.deleteTasksForStudent(cleanEmail);

      // 4. Delete student activity submissions
      activityStore.deleteSubmissionsForStudent(cleanEmail);

      // 5. Delete student documents/certificates
      documentStore.deleteDocumentsForStudent(cleanEmail);

      // 6. Supabase permanent deletion (Auth + DB)
      if (process.env.NODE_ENV !== "test" && process.env.VITEST !== "true") {
        try {
          const adminClient = createAdminClient();
          if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
            // Delete from Supabase Auth
            let authUserId = student.id && student.id.length > 20 && !student.id.startsWith("usr-") ? student.id : null;
            if (!authUserId) {
              const { data: usersData } = await adminClient.auth.admin.listUsers();
              const found = usersData?.users?.find(
                (u) => u.email?.toLowerCase().trim() === cleanEmail
              );
              if (found) authUserId = found.id;
            }

            if (authUserId) {
              await adminClient.auth.admin.deleteUser(authUserId).catch(() => {});
            }

            // Delete from DB tables
            await Promise.allSettled([
              adminClient.from("student_profiles").delete().eq("user_id", authUserId || student.id),
              adminClient.from("profiles").delete().eq("email", cleanEmail),
              adminClient.from("registrations").delete().eq("student_id", student.id),
            ]);
          }
        } catch {
          // Non-blocking
        }
      }

      deletedCount++;
    }

    invalidateRosterCache();

    return NextResponse.json({
      success: true,
      deletedCount,
      message: `Successfully deleted ${deletedCount} student(s) and associated records from the database.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete student(s)";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
