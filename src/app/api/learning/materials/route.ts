import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import path from "path";
import { safeParseSession } from "@/lib/auth/session-token";
import { isUserAdmin } from "@/lib/auth/admin-whitelist";
import {
  inferFormatFromFilename,
  MaterialCategory,
  MaterialFormat,
  studyMaterialsStore,
  syncMaterialMutationToSupabase,
  syncMaterialsWithSupabase,
  uploadMaterialFileToSupabase,
  deleteMaterialFileFromSupabase,
} from "@/lib/learning/materials-store";

const ALLOWED_EXTENSIONS = new Set([
  ".pdf",
  ".ppt",
  ".pptx",
  ".key",
  ".odp",
  ".doc",
  ".docx",
  ".txt",
  ".md",
  ".csv",
  ".xlsx",
  ".xls",
  ".zip",
  ".png",
  ".jpg",
  ".jpeg",
  ".mp4",
  ".webm",
]);

const MAX_UPLOAD_BYTES = 20 * 1024 * 1024; // 20 MB

async function resolveAdminActor(req: NextRequest): Promise<{
  isAdmin: boolean;
  email: string;
  name: string;
}> {
  const cookieStore = await cookies();
  const token =
    req.cookies.get("interndesk_user")?.value ||
    req.cookies.get("akash_user")?.value ||
    cookieStore.get("interndesk_user")?.value ||
    cookieStore.get("akash_user")?.value;

  const session = safeParseSession(token);
  const headerEmail = req.headers.get("x-user-email") || "";
  const email = (session?.email || headerEmail).toLowerCase().trim();
  const roleStr = String(session?.role || "");
  const isAdmin =
    Boolean(email && isUserAdmin(email)) ||
    roleStr === "ORG_ADMIN" ||
    roleStr === "SUPER_ADMIN" ||
    roleStr === "ADMIN" ||
    roleStr === "TRAINER_MENTOR";

  return {
    isAdmin,
    email,
    name: session?.name || "Akash Technolabs Admin",
  };
}

export async function GET(req: NextRequest) {
  try {
    const materials = await syncMaterialsWithSupabase();
    const { searchParams } = new URL(req.url);
    const category = searchParams.get("category")?.toUpperCase();
    const subjectId = searchParams.get("subjectId");

    const filtered = materials.filter((m) => {
      if (category && category !== "ALL" && m.category !== category) return false;
      if (subjectId && subjectId !== "ALL" && m.subjectId !== subjectId) return false;
      return true;
    });

    return NextResponse.json({
      success: true,
      subjects: studyMaterialsStore.getSubjects(),
      materials: filtered,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to load study materials";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const actor = await resolveAdminActor(req);
    if (!actor.email || !actor.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Access Denied: Admin authorization required to upload study materials." },
        { status: 403 }
      );
    }

    const contentType = req.headers.get("content-type") || "";

    let title = "";
    let description = "";
    let notesContent = "";
    let subjectId = "sub1";
    let category: MaterialCategory = "WEB";
    let explicitFormat = "";
    let externalUrl = "";
    let uploadedFileName: string | undefined;
    let uploadedMimeType: string | undefined;
    let uploadedSizeBytes: number | undefined;
    let uploadedStoragePath: string | undefined;
    let uploadedLocalFileName: string | undefined;

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      title = String(formData.get("title") || "").trim();
      description = String(formData.get("description") || "").trim();
      notesContent = String(formData.get("notesContent") || "").trim();
      subjectId = String(formData.get("subjectId") || "sub1").trim();
      category = (String(formData.get("category") || "WEB").toUpperCase() as MaterialCategory) || "WEB";
      explicitFormat = String(formData.get("format") || "").trim();
      externalUrl = String(formData.get("externalUrl") || "").trim();

      const fileEntry = formData.get("file");
      if (fileEntry && typeof fileEntry === "object" && "arrayBuffer" in fileEntry) {
        const file = fileEntry as File;
        if (file.size > 0) {
          if (file.size > MAX_UPLOAD_BYTES) {
            return NextResponse.json(
              { success: false, error: "File exceeds maximum 20 MB upload limit." },
              { status: 400 }
            );
          }

          const rawName = path.basename(file.name || "material");
          const ext = path.extname(rawName).toLowerCase();
          if (!ALLOWED_EXTENSIONS.has(ext)) {
            return NextResponse.json(
              {
                success: false,
                error: `Unsupported file type "${ext || "unknown"}". Allowed formats: PDF, PPT, PPTX, DOC, DOCX, TXT, MD, XLSX, CSV, ZIP, PNG, JPG, MP4.`,
              },
              { status: 400 }
            );
          }

          const safeBaseName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
          const uniqueName = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safeBaseName}`;
          const bytes = Buffer.from(await file.arrayBuffer());

          uploadedFileName = rawName;
          uploadedMimeType = file.type || "application/octet-stream";
          uploadedSizeBytes = file.size;
          uploadedLocalFileName = uniqueName;

          // Always save locally as fast fallback and attempt Supabase Storage for Vercel persistence
          studyMaterialsStore.saveLocalFile(uniqueName, bytes);
          const supaPath = await uploadMaterialFileToSupabase(
            `materials/${uniqueName}`,
            bytes,
            uploadedMimeType
          );
          if (supaPath) {
            uploadedStoragePath = supaPath;
          }

          if (!title) {
            title = rawName.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " ").trim();
          }
        }
      }
    } else {
      const body = await req.json();
      title = String(body.title || "").trim();
      description = String(body.description || "").trim();
      notesContent = String(body.notesContent || "").trim();
      subjectId = String(body.subjectId || "sub1").trim();
      category = (String(body.category || "WEB").toUpperCase() as MaterialCategory) || "WEB";
      explicitFormat = String(body.format || "").trim();
      externalUrl = String(body.externalUrl || "").trim();
    }

    if (!title) {
      return NextResponse.json(
        { success: false, error: "Material title is required." },
        { status: 400 }
      );
    }

    if (!uploadedFileName && !notesContent && !externalUrl) {
      return NextResponse.json(
        { success: false, error: "Please attach a file (PDF/PPT/DOC), enter written notes, or provide a resource URL." },
        { status: 400 }
      );
    }

    const format: MaterialFormat = externalUrl && !uploadedFileName
      ? (explicitFormat.toUpperCase() === "VIDEO" ? "VIDEO" : "LINK")
      : inferFormatFromFilename(uploadedFileName, explicitFormat);

    await syncMaterialsWithSupabase();
    const created = studyMaterialsStore.addMaterial({
      title,
      description: description || (notesContent ? notesContent.slice(0, 140) : `Study resource (${uploadedFileName || format})`),
      notesContent: notesContent || undefined,
      subjectId,
      category,
      format,
      fileName: uploadedFileName,
      fileSizeBytes: uploadedSizeBytes,
      mimeType: uploadedMimeType,
      storagePath: uploadedStoragePath,
      localFileName: uploadedLocalFileName,
      externalUrl: externalUrl || undefined,
      uploadedBy: actor.name,
    });

    await syncMaterialMutationToSupabase("UPSERT", created);

    return NextResponse.json(
      {
        success: true,
        message: `"${created.title}" published to Curriculum Resource Library.`,
        material: created,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to upload study material";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const actor = await resolveAdminActor(req);
    if (!actor.email || !actor.isAdmin) {
      return NextResponse.json(
        { success: false, error: "Access Denied: Admin authorization required." },
        { status: 403 }
      );
    }

    const { searchParams } = new URL(req.url);
    let id = searchParams.get("id") || "";
    if (!id) {
      try {
        const body = await req.json();
        id = String(body.id || "");
      } catch {}
    }

    if (!id) {
      return NextResponse.json({ success: false, error: "Material ID is required." }, { status: 400 });
    }

    await syncMaterialsWithSupabase();
    const removed = studyMaterialsStore.deleteMaterial(id);
    if (!removed) {
      return NextResponse.json({ success: false, error: "Study material not found." }, { status: 404 });
    }

    await deleteMaterialFileFromSupabase(removed.storagePath);
    await syncMaterialMutationToSupabase("DELETE", removed.id);

    return NextResponse.json({
      success: true,
      message: `"${removed.title}" removed from study materials.`,
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to delete study material";
    return NextResponse.json({ success: false, error: msg }, { status: 500 });
  }
}
