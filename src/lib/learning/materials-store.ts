import fs from "fs";
import path from "path";
import { resolveDataFilePath } from "../data/storage-path";
import { createAdminClient } from "../supabase/admin";

export type MaterialFormat = "PDF" | "PPT" | "DOC" | "NOTES" | "VIDEO" | "LINK";
export type MaterialCategory =
  | "WEB"
  | "PYTHON"
  | "AI"
  | "ML"
  | "DATA"
  | "CLOUD"
  | "DB"
  | "OTHER";

export interface SubjectTrack {
  id: string;
  name: string;
  category: MaterialCategory;
  categoryLabel: string;
  technology: string;
}

export interface StudyMaterial {
  id: string;
  title: string;
  description: string;
  notesContent?: string;
  subjectId: string;
  subjectName: string;
  category: MaterialCategory;
  format: MaterialFormat;
  fileName?: string;
  fileSizeBytes?: number;
  sizeLabel: string;
  mimeType?: string;
  storagePath?: string;
  localFileName?: string;
  externalUrl?: string;
  uploadedBy: string;
  createdAt: string;
}

export const DEFAULT_SUBJECTS: SubjectTrack[] = [
  {
    id: "sub1",
    name: "Modern Fullstack Web Development",
    category: "WEB",
    categoryLabel: "Web Development",
    technology: "Next.js & TypeScript",
  },
  {
    id: "sub2",
    name: "Python for Enterprise & Automation",
    category: "PYTHON",
    categoryLabel: "Python",
    technology: "Python 3 & FastAPI",
  },
  {
    id: "sub3",
    name: "Artificial Intelligence & LLM Systems",
    category: "AI",
    categoryLabel: "AI",
    technology: "LLMs, RAG & Vector Search",
  },
  {
    id: "sub4",
    name: "Machine Learning Engineering",
    category: "ML",
    categoryLabel: "Machine Learning",
    technology: "PyTorch, Scikit-Learn & XGBoost",
  },
  {
    id: "sub5",
    name: "Data Science & Analytics",
    category: "DATA",
    categoryLabel: "Data Science",
    technology: "Pandas, Polars & Analytics",
  },
  {
    id: "sub6",
    name: "Cloud Computing & DevOps",
    category: "CLOUD",
    categoryLabel: "Cloud",
    technology: "Docker, AWS & CI/CD",
  },
  {
    id: "sub7",
    name: "Database & PostgreSQL Engineering",
    category: "DB",
    categoryLabel: "Database",
    technology: "PostgreSQL, RLS & Indexing",
  },
];

export const INITIAL_MATERIALS: StudyMaterial[] = [
  {
    id: "mat-seed-1",
    title: "Next.js 16 App Router & Server Components",
    description:
      "Comprehensive guide to React Server Components, server actions, caching, and stream hydration.",
    notesContent:
      "# Next.js 16 App Router & Server Components\n\n## Core Concepts\n1. Server Components execute on the server and reduce client bundle size.\n2. Client Components (`'use client'`) handle browser events, hooks, and local interactivity.\n3. Route Handlers (`route.ts`) implement backend REST endpoints with cookie/session verification.\n4. Data mutations should synchronize with persistent storage across serverless instances.",
    subjectId: "sub1",
    subjectName: "Modern Fullstack Web Development",
    category: "WEB",
    format: "PDF",
    sizeLabel: "Study Guide • 32 Pages",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-10T09:00:00.000Z",
  },
  {
    id: "mat-seed-2",
    title: "Building High-Throughput APIs with FastAPI",
    description:
      "Hands-on architectural guide covering async route handlers, Pydantic v2 schemas, and dependency injection.",
    notesContent:
      "# Building High-Throughput APIs with FastAPI\n\n- Use `async def` endpoints for non-blocking database and external HTTP I/O.\n- Validate strict request/response schemas with Pydantic v2 `BaseModel`.\n- Enforce dependency injection (`Depends`) for authentication and RBAC checks.",
    subjectId: "sub2",
    subjectName: "Python for Enterprise & Automation",
    category: "PYTHON",
    format: "NOTES",
    sizeLabel: "Lecture Notes • Python",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-12T09:00:00.000Z",
  },
  {
    id: "mat-seed-3",
    title: "Generative AI & LLM Embeddings Architecture",
    description:
      "Executive slide notes explaining vector search, embeddings indexing, RAG pipelines, and prompt engineering.",
    notesContent:
      "# Generative AI & RAG Architecture\n\n## Pipeline Stages\n1. Document Chunking (overlapping token windows)\n2. Dense Vector Embeddings generation\n3. Cosine Similarity Retrieval\n4. Grounded LLM Synthesis with Citation Verification",
    subjectId: "sub3",
    subjectName: "Artificial Intelligence & LLM Systems",
    category: "AI",
    format: "PPT",
    sizeLabel: "24 Slides • Deck Summary",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-15T09:00:00.000Z",
  },
  {
    id: "mat-seed-4",
    title: "PostgreSQL Advanced Indexing & Query Tuning",
    description:
      "In-depth reference on B-Tree, GIN, GiST indexes, and EXPLAIN ANALYZE execution plan breakdown.",
    notesContent:
      "# PostgreSQL Query Tuning\n\n- Always inspect slow queries with `EXPLAIN (ANALYZE, BUFFERS)`.\n- Use B-Tree for equality/range predicates and GIN for JSONB / full-text search.\n- Index foreign keys and frequent filter columns such as `(entity_type, created_at)`.",
    subjectId: "sub7",
    subjectName: "Database & PostgreSQL Engineering",
    category: "DB",
    format: "DOC",
    sizeLabel: "18 Pages • Reference",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-18T09:00:00.000Z",
  },
  {
    id: "mat-seed-5",
    title: "Docker Multi-Stage Builds & Container Security",
    description:
      "Best practices for shrinking container sizes, multi-stage compilation, and least-privilege users.",
    notesContent:
      "# Docker Multi-Stage Builds\n\n1. Build dependencies in an ephemeral builder stage.\n2. Copy only compiled output to a slim/distroless runtime image.\n3. Run containers with a non-root `USER` directive.",
    subjectId: "sub6",
    subjectName: "Cloud Computing & DevOps",
    category: "CLOUD",
    format: "PDF",
    sizeLabel: "Reference • 20 Pages",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-20T09:00:00.000Z",
  },
  {
    id: "mat-seed-6",
    title: "Data Science Pipelines with Pandas & Polars",
    description:
      "Curated documentation covering dataset cleaning, lazy DataFrame transformations, and statistical summaries.",
    externalUrl: "https://pola.rs/",
    subjectId: "sub5",
    subjectName: "Data Science & Analytics",
    category: "DATA",
    format: "LINK",
    sizeLabel: "External Resource",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-22T09:00:00.000Z",
  },
  {
    id: "mat-seed-7",
    title: "Supervised Learning & Gradient Boosting with XGBoost",
    description:
      "Feature selection techniques, hyperparameter tuning with Optuna, and ROC-AUC curve evaluation.",
    notesContent:
      "# XGBoost & Model Evaluation\n\n- Split train/validation/test sets deterministically before feature scaling.\n- Monitor validation logloss / ROC-AUC with early stopping to avoid overfitting.",
    subjectId: "sub4",
    subjectName: "Machine Learning Engineering",
    category: "ML",
    format: "NOTES",
    sizeLabel: "Workshop Notes • ML",
    uploadedBy: "Akash Padhiyar",
    createdAt: "2026-10-25T09:00:00.000Z",
  },
];

export const STUDY_MATERIALS_BUCKET = "study-materials";

const isTestEnv = process.env.NODE_ENV === "test" || process.env.VITEST === "true";
const MATERIALS_META_FILE = resolveDataFilePath(
  isTestEnv ? "study-materials.test.json" : "study-materials.json"
);
const MATERIALS_FILES_DIR = resolveDataFilePath(
  isTestEnv ? "materials-files-test" : "materials-files"
);

function ensureDirs() {
  const metaDir = path.dirname(MATERIALS_META_FILE);
  if (!fs.existsSync(metaDir)) {
    fs.mkdirSync(metaDir, { recursive: true });
  }
  if (!fs.existsSync(MATERIALS_FILES_DIR)) {
    fs.mkdirSync(MATERIALS_FILES_DIR, { recursive: true });
  }
}

let memoryMaterialsCache: StudyMaterial[] | null = null;

function loadMaterialsFromDisk(): StudyMaterial[] {
  try {
    ensureDirs();
    if (!fs.existsSync(MATERIALS_META_FILE)) {
      if (memoryMaterialsCache && memoryMaterialsCache.length > 0) {
        return memoryMaterialsCache;
      }
      fs.writeFileSync(MATERIALS_META_FILE, JSON.stringify(INITIAL_MATERIALS, null, 2), "utf-8");
      memoryMaterialsCache = [...INITIAL_MATERIALS];
      return memoryMaterialsCache;
    }
    const raw = fs.readFileSync(MATERIALS_META_FILE, "utf-8");
    if (!raw || !raw.trim()) {
      return memoryMaterialsCache || [...INITIAL_MATERIALS];
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      memoryMaterialsCache = parsed;
      return parsed;
    }
    return [...INITIAL_MATERIALS];
  } catch {
    return memoryMaterialsCache || [...INITIAL_MATERIALS];
  }
}

function saveMaterialsToDisk(materials: StudyMaterial[]) {
  memoryMaterialsCache = [...materials];
  try {
    ensureDirs();
    fs.writeFileSync(MATERIALS_META_FILE, JSON.stringify(materials, null, 2), "utf-8");
  } catch (err) {
    console.warn("[MaterialsStore] Save error:", err);
  }
}

export function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "File";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function inferFormatFromFilename(fileName?: string, explicitFormat?: string): MaterialFormat {
  const exp = (explicitFormat || "").toUpperCase();
  if (exp === "PDF" || exp === "PPT" || exp === "DOC" || exp === "NOTES" || exp === "VIDEO" || exp === "LINK") {
    return exp as MaterialFormat;
  }
  const lower = (fileName || "").toLowerCase();
  if (lower.endsWith(".pdf")) return "PDF";
  if (lower.endsWith(".ppt") || lower.endsWith(".pptx") || lower.endsWith(".key") || lower.endsWith(".odp")) {
    return "PPT";
  }
  if (lower.endsWith(".doc") || lower.endsWith(".docx") || lower.endsWith(".rtf") || lower.endsWith(".odt")) {
    return "DOC";
  }
  if (lower.endsWith(".mp4") || lower.endsWith(".webm") || lower.endsWith(".mov")) {
    return "VIDEO";
  }
  return "NOTES";
}

export class StudyMaterialsStore {
  public getSubjects(): SubjectTrack[] {
    return DEFAULT_SUBJECTS;
  }

  public getAll(): StudyMaterial[] {
    return loadMaterialsFromDisk();
  }

  public getById(id: string): StudyMaterial | null {
    const all = loadMaterialsFromDisk();
    return all.find((m) => m.id === id) || null;
  }

  public addMaterial(input: {
    id?: string;
    title: string;
    description: string;
    notesContent?: string;
    subjectId?: string;
    subjectName?: string;
    category: MaterialCategory;
    format: MaterialFormat;
    fileName?: string;
    fileSizeBytes?: number;
    sizeLabel?: string;
    mimeType?: string;
    storagePath?: string;
    localFileName?: string;
    externalUrl?: string;
    uploadedBy: string;
  }): StudyMaterial {
    const list = loadMaterialsFromDisk();
    const matchedSubject =
      DEFAULT_SUBJECTS.find((s) => s.id === input.subjectId) ||
      DEFAULT_SUBJECTS.find((s) => s.category === input.category) ||
      DEFAULT_SUBJECTS[0];

    const id = input.id || `mat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const extBadge = input.fileName
      ? path.extname(input.fileName).replace(".", "").toUpperCase()
      : input.format;

    const computedSizeLabel =
      input.sizeLabel ||
      (input.fileSizeBytes
        ? `${formatFileSize(input.fileSizeBytes)} • ${extBadge || input.format}`
        : input.format === "NOTES"
        ? "Written Study Notes"
        : input.format === "LINK" || input.format === "VIDEO"
        ? "Online Resource"
        : input.format);

    const material: StudyMaterial = {
      id,
      title: input.title.trim(),
      description: input.description.trim(),
      notesContent: input.notesContent,
      subjectId: matchedSubject.id,
      subjectName: input.subjectName || matchedSubject.name,
      category: input.category || matchedSubject.category,
      format: input.format,
      fileName: input.fileName,
      fileSizeBytes: input.fileSizeBytes,
      sizeLabel: computedSizeLabel,
      mimeType: input.mimeType,
      storagePath: input.storagePath,
      localFileName: input.localFileName,
      externalUrl: input.externalUrl,
      uploadedBy: input.uploadedBy || "Admin",
      createdAt: new Date().toISOString(),
    };

    const updated = [material, ...list.filter((m) => m.id !== material.id)];
    saveMaterialsToDisk(updated);
    return material;
  }

  public deleteMaterial(id: string): StudyMaterial | null {
    const list = loadMaterialsFromDisk();
    const target = list.find((m) => m.id === id);
    if (!target) return null;

    const remaining = list.filter((m) => m.id !== id);
    saveMaterialsToDisk(remaining);

    if (target.localFileName) {
      const localPath = path.join(MATERIALS_FILES_DIR, target.localFileName);
      try {
        if (fs.existsSync(localPath)) {
          fs.unlinkSync(localPath);
        }
      } catch {
        // Non-blocking
      }
    }
    return target;
  }

  public saveLocalFile(localFileName: string, buffer: Buffer): string {
    ensureDirs();
    const fullPath = path.join(MATERIALS_FILES_DIR, localFileName);
    fs.writeFileSync(fullPath, buffer);
    return fullPath;
  }

  public readLocalFile(localFileName: string): Buffer | null {
    try {
      const safeName = path.basename(localFileName);
      const fullPath = path.join(MATERIALS_FILES_DIR, safeName);
      if (fs.existsSync(fullPath)) {
        return fs.readFileSync(fullPath);
      }
    } catch {
      // Ignored
    }
    return null;
  }
}

export const studyMaterialsStore = new StudyMaterialsStore();

function isSupabaseConfigured(): boolean {
  if (isTestEnv) return false;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const hasKey = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY);
  return Boolean(supabaseUrl && !supabaseUrl.includes("dummy.supabase.co") && hasKey);
}

/**
 * Ensures the Supabase Storage bucket `study-materials` exists and uploads binary bytes.
 * Returns the storage path on success, or null if Supabase is unavailable.
 */
export async function uploadMaterialFileToSupabase(
  storagePath: string,
  buffer: Buffer,
  contentType: string
): Promise<string | null> {
  if (!isSupabaseConfigured()) return null;
  try {
    const supabase = createAdminClient();
    const { data: bucket } = await supabase.storage.getBucket(STUDY_MATERIALS_BUCKET);
    if (!bucket) {
      await supabase.storage.createBucket(STUDY_MATERIALS_BUCKET, {
        public: false,
        fileSizeLimit: 20 * 1024 * 1024, // 20 MB
      });
    }
    const { error } = await supabase.storage
      .from(STUDY_MATERIALS_BUCKET)
      .upload(storagePath, buffer, {
        contentType: contentType || "application/octet-stream",
        upsert: true,
      });

    if (error) {
      console.warn("[MaterialsStore] Supabase storage upload warning:", error.message);
      return null;
    }
    return storagePath;
  } catch (err) {
    console.warn("[MaterialsStore] Supabase storage exception:", err);
    return null;
  }
}

export async function downloadMaterialFileFromSupabase(storagePath: string): Promise<Buffer | null> {
  if (!isSupabaseConfigured() || !storagePath) return null;
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.storage
      .from(STUDY_MATERIALS_BUCKET)
      .download(storagePath);
    if (error || !data) return null;
    const arrayBuf = await data.arrayBuffer();
    return Buffer.from(arrayBuf);
  } catch {
    return null;
  }
}

export async function deleteMaterialFileFromSupabase(storagePath?: string): Promise<void> {
  if (!isSupabaseConfigured() || !storagePath) return;
  try {
    const supabase = createAdminClient();
    await supabase.storage.from(STUDY_MATERIALS_BUCKET).remove([storagePath]);
  } catch {
    // Non-blocking
  }
}

/**
 * Persists study material metadata mutations to Supabase audit_logs for cross-Lambda sync.
 */
export async function syncMaterialMutationToSupabase(
  op: "UPSERT" | "DELETE",
  materialOrId: StudyMaterial | string
): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const supabase = createAdminClient();
    const entityId = typeof materialOrId === "string" ? materialOrId : materialOrId.id;
    await supabase.from("audit_logs").insert({
      actor_role: "ADMIN",
      action: op === "UPSERT" ? "STUDY_MATERIAL_UPSERT" : "STUDY_MATERIAL_DELETE",
      entity_type: "STUDY_MATERIAL",
      entity_id: entityId,
      new_status: op === "UPSERT" ? "PUBLISHED" : "DELETED",
      metadata:
        op === "UPSERT" && typeof materialOrId !== "string"
          ? { material: materialOrId }
          : { deletedId: entityId },
    });
  } catch {
    // Non-blocking
  }
}

/**
 * Replays Supabase STUDY_MATERIAL events so uploaded notes/PPT/PDFs appear immediately across Vercel Lambdas.
 */
export async function syncMaterialsWithSupabase(): Promise<StudyMaterial[]> {
  const current = loadMaterialsFromDisk();
  if (!isSupabaseConfigured()) return current;
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("audit_logs")
      .select("action, entity_id, metadata, created_at")
      .eq("entity_type", "STUDY_MATERIAL")
      .order("created_at", { ascending: true });

    if (error || !data || data.length === 0) return current;

    const map = new Map<string, StudyMaterial>();
    for (const m of current) {
      map.set(m.id, m);
    }

    for (const row of data) {
      const meta = (row.metadata || {}) as { material?: StudyMaterial };
      if (row.action === "STUDY_MATERIAL_DELETE") {
        map.delete(row.entity_id);
      } else if (row.action === "STUDY_MATERIAL_UPSERT" && meta.material) {
        map.set(meta.material.id, meta.material);
      }
    }

    const merged = Array.from(map.values()).sort((a, b) =>
      (b.createdAt || "").localeCompare(a.createdAt || "")
    );
    saveMaterialsToDisk(merged);
    return merged;
  } catch {
    return current;
  }
}
