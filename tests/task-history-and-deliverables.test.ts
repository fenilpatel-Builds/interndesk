import { describe, it, expect, afterAll } from "vitest";
import { taskStore } from "../src/lib/tasks/task-store";

describe("Task History, Bidirectional Notes, Credentials & Links", () => {
  const studentOne = `student.one.${Date.now()}@example.com`;
  const studentTwo = `student.two.${Date.now()}@example.com`;
  const studentThree = `student.three.${Date.now()}@example.com`;

  let indivTaskId = "";
  let groupTaskId = "";

  afterAll(() => {
    if (indivTaskId) taskStore.deleteTask(indivTaskId);
    if (groupTaskId) taskStore.deleteTask(groupTaskId);
  });

  it("creates tasks with reference links, initial notes, and initial ASSIGNED history entry", () => {
    const t = taskStore.createTask({
      title: "Deploy Staging Portal & Submit Test Credentials",
      description: "Deploy Next.js app to staging and share login creds & URL.",
      priority: "HIGH",
      dueAt: "2026-12-15",
      technology: "Next.js & Vercel",
      assignedToEmail: studentOne,
      assignedToName: "Student One",
      isGroupTask: false,
      referenceLinks: ["https://figma.com/file/spec-123"],
      initialNote: "Please include demo admin credentials when marking completed.",
      createdBy: "Akash Padhiyar (Admin)",
      createdByEmail: "admin@akashtechnolabs.com",
    });
    indivTaskId = t.id;

    expect(t.referenceLinks).toEqual(["https://figma.com/file/spec-123"]);
    expect(t.history).toHaveLength(1);
    expect(t.history?.[0].action).toBe("ASSIGNED");
    expect(t.history?.[0].actorRole).toBe("ADMIN");
    expect(t.history?.[0].message).toContain("demo admin credentials");
  });

  it("lets student submit credentials, deliverable links, completion notes & appends to task history", () => {
    const updated = taskStore.updateTaskProgress(indivTaskId, {
      progress: 100,
      status: "COMPLETED",
      submissionDetails: "Demo URL: https://staging.example.com\nUser: demo@example.com\nPass: Demo@123",
      completionNotes: "All modules deployed cleanly.",
      deliverableLinks: [
        "https://github.com/org/repo/pull/42",
        "https://staging.example.com",
      ],
      actorName: "Student One",
      actorEmail: studentOne,
      actorRole: "STUDENT",
    });

    expect(updated).not.toBeNull();
    expect(updated?.status).toBe("COMPLETED");
    expect(updated?.submissionDetails).toContain("demo@example.com");
    expect(updated?.deliverableLinks).toHaveLength(2);
    expect(updated?.history?.length).toBeGreaterThanOrEqual(2);
    const lastEntry = updated?.history?.[updated.history.length - 1];
    expect(lastEntry?.action).toBe("COMPLETED");
    expect(lastEntry?.actorRole).toBe("STUDENT");
  });

  it("lets admin and student exchange notes & links on group projects while keeping private isolation", () => {
    const groupTask = taskStore.createTask({
      title: "Group Capstone Microservice API",
      description: "Build shared API gateway.",
      priority: "URGENT",
      dueAt: "2026-12-20",
      assignedToEmail: studentOne,
      assignedToName: "Squad Alpha",
      isGroupTask: true,
      groupName: "Squad Alpha",
      groupMembers: [studentOne, studentTwo],
      createdBy: "Admin",
    });
    groupTaskId = groupTask.id;

    // Student Two sends a note + pasted link
    const afterStudentNote = taskStore.updateTaskProgress(groupTaskId, {
      noteMessage: "API endpoints ready for review!",
      newLinks: ["https://github.com/org/capstone/pull/8"],
      actorName: "Student Two",
      actorEmail: studentTwo,
      actorRole: "STUDENT",
    });

    expect(afterStudentNote?.deliverableLinks).toContain("https://github.com/org/capstone/pull/8");
    expect(afterStudentNote?.history?.some((h) => h.actorEmail === studentTwo && h.message.includes("ready for review"))).toBe(true);

    // Admin replies with feedback note
    const afterAdminReply = taskStore.updateTaskProgress(groupTaskId, {
      noteMessage: "Reviewed PR #8, looks good. Add rate limiting next.",
      status: "IN_PROGRESS",
      actorName: "Akash Padhiyar",
      actorEmail: "admin@akashtechnolabs.com",
      actorRole: "ADMIN",
    });

    expect(afterAdminReply?.history?.some((h) => h.actorRole === "ADMIN" && h.message.includes("rate limiting"))).toBe(true);

    // Scoping check: Student Two sees group task (NOT Student One's private task), Student Three sees neither, Admin sees both
    const twoTasks = taskStore.getTasksForUser(studentTwo, "STUDENT");
    expect(twoTasks.some((t) => t.id === groupTaskId)).toBe(true);
    expect(twoTasks.some((t) => t.id === indivTaskId)).toBe(false);

    const threeTasks = taskStore.getTasksForUser(studentThree, "STUDENT");
    expect(threeTasks.some((t) => t.id === groupTaskId)).toBe(false);
    expect(threeTasks.some((t) => t.id === indivTaskId)).toBe(false);

    const adminTasks = taskStore.getTasksForUser("admin@akashtechnolabs.com", "ORG_ADMIN");
    expect(adminTasks.some((t) => t.id === groupTaskId)).toBe(true);
    expect(adminTasks.some((t) => t.id === indivTaskId)).toBe(true);
  });
});
