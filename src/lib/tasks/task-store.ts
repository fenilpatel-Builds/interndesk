import fs from "fs";
import path from "path";
import { isUserAdmin } from "../auth/admin-whitelist";
import { createAdminClient } from "../supabase/admin";
import { resolveDataFilePath } from "../data/storage-path";

export interface TaskHistoryEntry {
  id: string;
  timestamp: string;
  actorName: string;
  actorEmail: string;
  actorRole: "ADMIN" | "STUDENT";
  action: "ASSIGNED" | "PROGRESS_UPDATE" | "NOTE_ADDED" | "COMPLETED";
  message: string;
  progressSnapshot?: number;
  statusSnapshot?: TaskItem["status"];
  links?: string[];
}

export interface TaskItem {
  id: string;
  title: string;
  description: string;
  priority: "LOW" | "MEDIUM" | "HIGH" | "URGENT";
  status: "PENDING" | "IN_PROGRESS" | "COMPLETED" | "OVERDUE";
  dueAt: string;
  technology: string;
  assignedToEmail: string;
  assignedToName: string;
  isGroupTask: boolean;
  groupId?: string;
  groupName?: string;
  groupMembers?: string[]; // Array of emails in the group project
  progress: number; // 0 to 100%
  completionNotes?: string;
  submissionDetails?: string; // Credentials, demo accounts, deployment info or deliverable summary
  deliverableLinks?: string[]; // Student-submitted PR, live demo, drive, figma links
  referenceLinks?: string[]; // Admin-attached reference or specification links
  history?: TaskHistoryEntry[]; // Chronological assignment, progress, and notes history
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const TASKS_FILE = resolveDataFilePath(isTestEnv ? "tasks.test.json" : "tasks.json");

const ALIAS_EQUIVALENCE: Record<string, string[]> = {
  "huntarmy001@gmail.com": ["huntarmy001@gmail.com", "fenil.patel@akashtechnolabs.com"],
  "fenil.patel@akashtechnolabs.com": ["fenil.patel@akashtechnolabs.com", "huntarmy001@gmail.com"],
  "huntking002@gmail.com": ["huntking002@gmail.com", "accdummyakshat002@gmail.com"],
  "accdummyakshat002@gmail.com": ["accdummyakshat002@gmail.com", "huntking002@gmail.com"],
};

export function expandEquivalentEmails(email: string): Set<string> {
  const clean = email.toLowerCase().trim();
  return new Set(ALIAS_EQUIVALENCE[clean] || [clean]);
}

function normalizeUrlList(links?: unknown): string[] {
  if (!Array.isArray(links)) return [];
  const seen = new Set<string>();
  const clean: string[] = [];
  for (const item of links) {
    if (typeof item !== "string") continue;
    const trimmed = item.trim();
    if (!trimmed || seen.has(trimmed)) continue;
    seen.add(trimmed);
    clean.push(trimmed);
  }
  return clean;
}

function ensureDirectoryExists() {
  const dir = path.dirname(TASKS_FILE);
  if (!fs.existsSync(dir)) {
    try {
      fs.mkdirSync(dir, { recursive: true });
    } catch {
      // Ignore if exists
    }
  }
}

const INITIAL_TASKS: TaskItem[] = [
  {
    id: "tsk-akt-01",
    title: "Implement Supabase Auth with Row Level Security",
    description: "Write zero-trust PostgreSQL policies ensuring students can query only their own profile and records.",
    priority: "HIGH",
    status: "COMPLETED",
    dueAt: "2026-11-10",
    technology: "PostgreSQL & RLS",
    assignedToEmail: "huntarmy001@gmail.com",
    assignedToName: "Fenil Patel",
    isGroupTask: false,
    progress: 100,
    completionNotes: "Completed RLS migrations with policy helper functions.",
    submissionDetails: "Verified RLS isolation on staging DB; policies enforced for SELECT/INSERT/UPDATE.",
    deliverableLinks: ["https://github.com/akash-technolabs/interndesk/pull/12"],
    history: [
      {
        id: "hist-seed-1a",
        timestamp: "2026-10-28T09:00:00.000Z",
        actorName: "Akash Padhiyar (CEO)",
        actorEmail: "admin@akashtechnolabs.com",
        actorRole: "ADMIN",
        action: "ASSIGNED",
        message: "Assigned task: Implement Supabase Auth with Row Level Security.",
        progressSnapshot: 0,
        statusSnapshot: "PENDING",
      },
      {
        id: "hist-seed-1b",
        timestamp: "2026-10-30T14:00:00.000Z",
        actorName: "Fenil Patel",
        actorEmail: "huntarmy001@gmail.com",
        actorRole: "STUDENT",
        action: "COMPLETED",
        message: "Completed RLS migrations with policy helper functions.",
        progressSnapshot: 100,
        statusSnapshot: "COMPLETED",
        links: ["https://github.com/akash-technolabs/interndesk/pull/12"],
      },
    ],
    createdBy: "Akash Padhiyar (CEO)",
    createdAt: "2026-10-28T09:00:00.000Z",
    updatedAt: "2026-10-30T14:00:00.000Z",
  },
  {
    id: "tsk-akt-02",
    title: "Build Responsive Multi-Step Registration Flow",
    description: "Capture personal, academic, and internship specialization preferences with client & server Zod validation.",
    priority: "HIGH",
    status: "IN_PROGRESS",
    dueAt: "2026-11-15",
    technology: "Next.js & Zod",
    assignedToEmail: "huntarmy001@gmail.com",
    assignedToName: "Fenil Patel",
    isGroupTask: false,
    progress: 75,
    completionNotes: "Created 4-step registration flow with email OTP verification.",
    history: [
      {
        id: "hist-seed-2a",
        timestamp: "2026-10-29T10:00:00.000Z",
        actorName: "Akash Padhiyar (CEO)",
        actorEmail: "admin@akashtechnolabs.com",
        actorRole: "ADMIN",
        action: "ASSIGNED",
        message: "Assigned task: Build Responsive Multi-Step Registration Flow.",
        progressSnapshot: 0,
        statusSnapshot: "PENDING",
      },
      {
        id: "hist-seed-2b",
        timestamp: "2026-11-01T11:00:00.000Z",
        actorName: "Fenil Patel",
        actorEmail: "huntarmy001@gmail.com",
        actorRole: "STUDENT",
        action: "PROGRESS_UPDATE",
        message: "Created 4-step registration flow with email OTP verification.",
        progressSnapshot: 75,
        statusSnapshot: "IN_PROGRESS",
      },
    ],
    createdBy: "Akash Padhiyar (CEO)",
    createdAt: "2026-10-29T10:00:00.000Z",
    updatedAt: "2026-11-01T11:00:00.000Z",
  },
  {
    id: "tsk-akt-03",
    title: "AI Model Fine-Tuning & Quantization",
    description: "Quantize LLM model checkpoints to 4-bit and benchmark inference speed on local test rigs.",
    priority: "URGENT",
    status: "PENDING",
    dueAt: "2026-11-20",
    technology: "PyTorch & Transformers",
    assignedToEmail: "fenil.patel@akashtechnolabs.com",
    assignedToName: "Fenil Patel",
    isGroupTask: false,
    progress: 20,
    history: [
      {
        id: "hist-seed-3a",
        timestamp: "2026-11-01T08:30:00.000Z",
        actorName: "Akash Padhiyar (CEO)",
        actorEmail: "admin@akashtechnolabs.com",
        actorRole: "ADMIN",
        action: "ASSIGNED",
        message: "Assigned task: AI Model Fine-Tuning & Quantization.",
        progressSnapshot: 0,
        statusSnapshot: "PENDING",
      },
    ],
    createdBy: "Akash Padhiyar (CEO)",
    createdAt: "2026-11-01T08:30:00.000Z",
    updatedAt: "2026-11-01T08:30:00.000Z",
  },
  {
    id: "tsk-akt-04",
    title: "Full-Stack Enterprise Practicum Capstone — Group Project",
    description: "Collaborative project to architect a microservices-based activity system with live attendance clocking, encrypted tokens, and public cryptographic credentials.",
    priority: "URGENT",
    status: "IN_PROGRESS",
    dueAt: "2026-11-25",
    technology: "Next.js 16, TypeScript & Postgres",
    assignedToEmail: "huntarmy001@gmail.com",
    assignedToName: "Fenil Patel",
    isGroupTask: true,
    groupId: "grp-akt-fullstack",
    groupName: "Akash AI & Full-Stack Capstone Team",
    groupMembers: [
      "huntarmy001@gmail.com",
      "hellyleuva.29@gmail.com",
      "huntking001@gmail.com",
    ],
    progress: 60,
    completionNotes: "Initial modules and document generation completed. Currently completing group coordination.",
    history: [
      {
        id: "hist-seed-4a",
        timestamp: "2026-10-25T10:00:00.000Z",
        actorName: "Akash Padhiyar (CEO)",
        actorEmail: "admin@akashtechnolabs.com",
        actorRole: "ADMIN",
        action: "ASSIGNED",
        message: "Assigned group project to Akash AI & Full-Stack Capstone Team.",
        progressSnapshot: 0,
        statusSnapshot: "PENDING",
      },
      {
        id: "hist-seed-4b",
        timestamp: "2026-11-02T16:00:00.000Z",
        actorName: "Fenil Patel",
        actorEmail: "huntarmy001@gmail.com",
        actorRole: "STUDENT",
        action: "PROGRESS_UPDATE",
        message: "Initial modules and document generation completed. Currently completing group coordination.",
        progressSnapshot: 60,
        statusSnapshot: "IN_PROGRESS",
      },
    ],
    createdBy: "Akash Padhiyar (CEO)",
    createdAt: "2026-10-25T10:00:00.000Z",
    updatedAt: "2026-11-02T16:00:00.000Z",
  },
];

let memoryTasksCache: TaskItem[] | null = null;

function loadTasks(): TaskItem[] {
  ensureDirectoryExists();
  if (!fs.existsSync(TASKS_FILE)) {
    if (memoryTasksCache && memoryTasksCache.length > 0) {
      return memoryTasksCache;
    }
    saveTasks(INITIAL_TASKS);
    return INITIAL_TASKS;
  }
  try {
    const raw = fs.readFileSync(TASKS_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryTasksCache = parsed;
      return parsed;
    }
    return memoryTasksCache || INITIAL_TASKS;
  } catch {
    return memoryTasksCache || INITIAL_TASKS;
  }
}

function saveTasks(tasks: TaskItem[]) {
  memoryTasksCache = [...tasks];
  ensureDirectoryExists();
  try {
    fs.writeFileSync(TASKS_FILE, JSON.stringify(tasks, null, 2), "utf-8");
  } catch (err) {
    console.warn("[TaskStore] Failed to save tasks:", err);
  }
}

export class TaskStore {
  /**
   * Scoped Task Retrieval:
   * - Admin/HR sees all tasks
   * - Students/Employees strictly see ONLY:
   *   1. Tasks privately assigned to them
   *   2. Group tasks where they are a member of the group
   */
  public getTasksForUser(userEmail?: string, userRole?: string): TaskItem[] {
    const all = loadTasks();
    if (!userEmail) return [];

    const cleanEmail = userEmail.toLowerCase().trim();
    const equivalentSet = expandEquivalentEmails(cleanEmail);
    const isAdmin =
      isUserAdmin(cleanEmail) ||
      userRole === "ORG_ADMIN" ||
      userRole === "ADMIN" ||
      userRole === "SUPER_ADMIN" ||
      userRole === "ORG_OWNER" ||
      userRole === "HR_COORDINATOR" ||
      userRole === "TRAINER_MENTOR";

    if (isAdmin) {
      return all;
    }

    return all.filter((task) => {
      // 1. Personally assigned task
      if (equivalentSet.has(task.assignedToEmail.toLowerCase().trim())) {
        return true;
      }
      // 2. Group task where user is in groupMembers
      if (task.isGroupTask && Array.isArray(task.groupMembers)) {
        return task.groupMembers.some((m) => equivalentSet.has(m.toLowerCase().trim()));
      }
      return false;
    });
  }

  public getAll(): TaskItem[] {
    return loadTasks();
  }

  public getById(id: string): TaskItem | null {
    const all = loadTasks();
    return all.find((t) => t.id === id) || null;
  }

  public createTask(params: {
    title: string;
    description: string;
    priority?: TaskItem["priority"];
    dueAt: string;
    technology?: string;
    assignedToEmail: string;
    assignedToName: string;
    isGroupTask?: boolean;
    groupName?: string;
    groupMembers?: string[];
    referenceLinks?: string[];
    initialNote?: string;
    createdBy?: string;
    createdByEmail?: string;
  }): TaskItem {
    const all = loadTasks();

    const isGroup = Boolean(params.isGroupTask);
    const members = isGroup && Array.isArray(params.groupMembers) ? params.groupMembers : [params.assignedToEmail];
    const refLinks = normalizeUrlList(params.referenceLinks);
    const nowIso = new Date().toISOString();
    const creatorLabel = params.createdBy || "Akash Padhiyar (CEO)";

    const initialHistory: TaskHistoryEntry[] = [
      {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        actorName: creatorLabel,
        actorEmail: (params.createdByEmail || "admin@akashtechnolabs.com").toLowerCase().trim(),
        actorRole: "ADMIN",
        action: "ASSIGNED",
        message: params.initialNote?.trim()
          ? params.initialNote.trim()
          : isGroup
          ? `Assigned group project to ${params.groupName?.trim() || "Team"} (${members.length} members).`
          : `Assigned individual task to ${params.assignedToName.trim()}.`,
        progressSnapshot: 0,
        statusSnapshot: "PENDING",
        links: refLinks.length > 0 ? refLinks : undefined,
      },
    ];

    const newTask: TaskItem = {
      id: `tsk-akt-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5)}`,
      title: params.title.trim(),
      description: params.description.trim(),
      priority: params.priority || "MEDIUM",
      status: "PENDING",
      dueAt: params.dueAt,
      technology: params.technology?.trim() || "Full Stack & AI",
      assignedToEmail: params.assignedToEmail.trim().toLowerCase(),
      assignedToName: params.assignedToName.trim(),
      isGroupTask: isGroup,
      groupId: isGroup ? `grp-akt-${Date.now().toString().slice(-4)}` : undefined,
      groupName: isGroup ? params.groupName?.trim() || "Collaborative Project Team" : undefined,
      groupMembers: members.map((m) => m.toLowerCase().trim()),
      progress: 0,
      referenceLinks: refLinks.length > 0 ? refLinks : undefined,
      deliverableLinks: [],
      history: initialHistory,
      createdBy: creatorLabel,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    all.unshift(newTask);
    saveTasks(all);
    return newTask;
  }

  public updateTaskProgress(
    id: string,
    updates: {
      progress?: number;
      status?: TaskItem["status"];
      completionNotes?: string;
      submissionDetails?: string;
      deliverableLinks?: string[];
      referenceLinks?: string[];
      noteMessage?: string;
      newLinks?: string[];
      actorName?: string;
      actorEmail?: string;
      actorRole?: "ADMIN" | "STUDENT";
    }
  ): TaskItem | null {
    const all = loadTasks();
    const idx = all.findIndex((t) => t.id === id);
    if (idx === -1) return null;

    const task = { ...all[idx] };
    const prevProgress = task.progress;
    const prevStatus = task.status;

    if (typeof updates.progress === "number") {
      task.progress = Math.min(100, Math.max(0, updates.progress));
      if (task.progress === 100) {
        task.status = "COMPLETED";
      } else if (task.progress > 0 && task.status === "PENDING") {
        task.status = "IN_PROGRESS";
      }
    }
    if (updates.status) {
      task.status = updates.status;
      if (updates.status === "COMPLETED" && task.progress < 100) {
        task.progress = 100;
      }
    }
    if (updates.completionNotes !== undefined) {
      task.completionNotes = updates.completionNotes;
    }
    if (updates.submissionDetails !== undefined) {
      task.submissionDetails = updates.submissionDetails;
    }
    if (updates.deliverableLinks !== undefined) {
      task.deliverableLinks = normalizeUrlList(updates.deliverableLinks);
    }
    if (updates.referenceLinks !== undefined) {
      task.referenceLinks = normalizeUrlList(updates.referenceLinks);
    }

    const addedLinks = normalizeUrlList(updates.newLinks);
    if (addedLinks.length > 0) {
      if (updates.actorRole === "ADMIN") {
        task.referenceLinks = normalizeUrlList([...(task.referenceLinks || []), ...addedLinks]);
      } else {
        task.deliverableLinks = normalizeUrlList([...(task.deliverableLinks || []), ...addedLinks]);
      }
    }

    const nowIso = new Date().toISOString();
    task.updatedAt = nowIso;

    // Record history entry whenever status/progress changed or a note/link was sent
    const actorRole: "ADMIN" | "STUDENT" = updates.actorRole || "STUDENT";
    const actorName =
      updates.actorName?.trim() ||
      (actorRole === "ADMIN" ? "Akash Technolabs Admin" : task.assignedToName);
    const actorEmail = (updates.actorEmail || task.assignedToEmail).toLowerCase().trim();

    const messageText =
      updates.noteMessage?.trim() ||
      (updates.completionNotes && updates.completionNotes.trim() !== (all[idx].completionNotes || "").trim()
        ? updates.completionNotes.trim()
        : updates.submissionDetails && updates.submissionDetails.trim() !== (all[idx].submissionDetails || "").trim()
        ? updates.submissionDetails.trim()
        : task.status === "COMPLETED" && prevStatus !== "COMPLETED"
        ? `Marked task 100% completed.`
        : task.progress !== prevProgress || task.status !== prevStatus
        ? `Updated progress to ${task.progress}% (${task.status.replace("_", " ")}).`
        : addedLinks.length > 0
        ? `Attached ${addedLinks.length} link(s).`
        : "");

    if (
      messageText ||
      task.progress !== prevProgress ||
      task.status !== prevStatus ||
      addedLinks.length > 0
    ) {
      const actionType: TaskHistoryEntry["action"] =
        task.status === "COMPLETED" && prevStatus !== "COMPLETED"
          ? "COMPLETED"
          : task.progress !== prevProgress || task.status !== prevStatus
          ? "PROGRESS_UPDATE"
          : "NOTE_ADDED";

      const entry: TaskHistoryEntry = {
        id: `hist-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: nowIso,
        actorName,
        actorEmail,
        actorRole,
        action: actionType,
        message: messageText || `Updated progress to ${task.progress}%`,
        progressSnapshot: task.progress,
        statusSnapshot: task.status,
        links: addedLinks.length > 0 ? addedLinks : undefined,
      };
      task.history = [...(task.history || []), entry];
    }

    all[idx] = task;
    saveTasks(all);
    return task;
  }

  public deleteTask(id: string): boolean {
    const all = loadTasks();
    const filtered = all.filter((t) => t.id !== id);
    if (filtered.length === all.length) return false;
    saveTasks(filtered);
    return true;
  }

  public deleteTasksForStudent(email: string): number {
    const all = loadTasks();
    const cleanEmail = email.toLowerCase().trim();
    const filtered = all.filter((t) => t.assignedToEmail.toLowerCase().trim() !== cleanEmail);
    if (filtered.length === all.length) return 0;
    saveTasks(filtered);
    return all.length - filtered.length;
  }
}

export const taskStore = new TaskStore();

function isSupabaseConfigured(): boolean {
  if (isTestEnv) return false;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const hasKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY);
  return Boolean(supabaseUrl && !supabaseUrl.includes("dummy.supabase.co") && hasKey);
}

let taskSyncLastAt = 0;
let taskSyncInFlight: Promise<TaskItem[]> | null = null;
const TASK_SYNC_TTL_MS = 10_000;

/**
 * Persists a single task mutation (UPSERT / DELETE) to Supabase audit_logs
 * so admin assignments and student deliverables/notes survive across Vercel Lambdas.
 */
export async function syncTaskMutationToSupabase(
  op: "UPSERT" | "DELETE",
  taskOrId: TaskItem | string
): Promise<void> {
  taskSyncLastAt = 0;
  if (!isSupabaseConfigured()) return;
  try {
    const supabase = createAdminClient();
    const entityId = typeof taskOrId === "string" ? taskOrId : taskOrId.id;
    await supabase.from("audit_logs").insert({
      actor_role: "SYSTEM",
      action: op === "UPSERT" ? "TASK_UPSERT" : "TASK_DELETE",
      entity_type: "PROJECT_TASK",
      entity_id: entityId,
      new_status: op === "UPSERT" && typeof taskOrId !== "string" ? taskOrId.status : "DELETED",
      metadata:
        op === "UPSERT" && typeof taskOrId !== "string"
          ? { task: taskOrId }
          : { deletedId: entityId },
    });
  } catch {
    // Non-blocking
  }
}

/**
 * Replays Supabase PROJECT_TASK events onto the local/tmp task store so Admin and Students
 * always see the latest tasks, notes, credentials/links, and chronological history.
 */
export async function syncTasksWithSupabase(
  forceRefresh: boolean = false
): Promise<TaskItem[]> {
  const current = loadTasks();
  if (!isSupabaseConfigured()) return current;
  if (!forceRefresh && Date.now() - taskSyncLastAt < TASK_SYNC_TTL_MS) {
    return current;
  }
  if (!forceRefresh && taskSyncInFlight) {
    return taskSyncInFlight;
  }

  const run = async (): Promise<TaskItem[]> => {
    try {
      const supabase = createAdminClient();
      const { data, error } = await supabase
        .from("audit_logs")
        .select("action, entity_id, metadata, created_at")
        .eq("entity_type", "PROJECT_TASK")
        .order("created_at", { ascending: true });

      taskSyncLastAt = Date.now();
      if (error || !data || data.length === 0) return current;

      const taskMap = new Map<string, TaskItem>();
      for (const t of current) {
        taskMap.set(t.id, t);
      }

      for (const row of data) {
        const meta = (row.metadata || {}) as { task?: TaskItem };
        if (row.action === "TASK_DELETE") {
          taskMap.delete(row.entity_id);
        } else if (row.action === "TASK_UPSERT" && meta.task) {
          taskMap.set(meta.task.id, meta.task);
        }
      }

      const merged = Array.from(taskMap.values()).sort((a, b) =>
        (b.updatedAt || b.createdAt || "").localeCompare(a.updatedAt || a.createdAt || "")
      );
      saveTasks(merged);
      return merged;
    } catch {
      return current;
    }
  };

  taskSyncInFlight = run().finally(() => {
    taskSyncInFlight = null;
  });
  return taskSyncInFlight;
}
