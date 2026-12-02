import { NextRequest, NextResponse } from "next/server";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import {
  downloadMaterialFileFromSupabase,
  studyMaterialsStore,
  syncMaterialsWithSupabase,
} from "@/lib/learning/materials-store";

function sanitizeDownloadFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9._-]/g, "_");
}

async function generateFallbackStudyPdf(title: string, subjectName: string, bodyText: string): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);

  let page = pdfDoc.addPage([595.28, 841.89]);
  const { width, height } = page.getSize();
  const margin = 50;
  let y = height - 60;

  page.drawText("AKASH TECHNOLABS • STUDY RESOURCE", {
    x: margin,
    y,
    size: 10,
    font: fontBold,
    color: rgb(0.89, 0.14, 0.16),
  });
  y -= 24;

  page.drawText(title.slice(0, 90), {
    x: margin,
    y,
    size: 16,
    font: fontBold,
    color: rgb(0.06, 0.1, 0.18),
  });
  y -= 18;

  page.drawText(`Subject Track: ${subjectName}`, {
    x: margin,
    y,
    size: 10,
    font: fontRegular,
    color: rgb(0.35, 0.4, 0.48),
  });
  y -= 24;

  const paragraphs = bodyText.split(/\r?\n/);
  for (const rawLine of paragraphs) {
    const cleanLine = rawLine.replace(/[^\x20-\x7E]/g, " ");
    const words = cleanLine.split(/\s+/);
    let currentLine = "";

    for (const word of words) {
      const candidate = currentLine ? `${currentLine} ${word}` : word;
      if (candidate.length > 82) {
        if (y < 60) {
          page = pdfDoc.addPage([595.28, 841.89]);
          y = height - 60;
        }
        page.drawText(currentLine, {
          x: margin,
          y,
          size: 10.5,
          font: fontRegular,
          color: rgb(0.15, 0.2, 0.28),
        });
        y -= 15;
        currentLine = word;
      } else {
        currentLine = candidate;
      }
    }

    if (currentLine) {
      if (y < 60) {
        page = pdfDoc.addPage([595.28, 841.89]);
        y = height - 60;
      }
      page.drawText(currentLine, {
        x: margin,
        y,
        size: 10.5,
        font: fontRegular,
        color: rgb(0.15, 0.2, 0.28),
      });
      y -= 15;
    } else {
      y -= 8;
    }
  }

  // Footer
  page.drawText(`Generated from InternDesk Learning Center • ${width.toFixed(0)}pt A4`, {
    x: margin,
    y: 30,
    size: 8,
    font: fontRegular,
    color: rgb(0.5, 0.55, 0.6),
  });

  return pdfDoc.save();
}

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    await syncMaterialsWithSupabase();
    const material = studyMaterialsStore.getById(id);

    if (!material) {
      return NextResponse.json({ error: "Study material not found." }, { status: 404 });
    }

    const inline = req.nextUrl.searchParams.get("inline") === "1";

    // 1. Try binary file from local disk or Supabase Storage
    let fileBuffer: Buffer | null = null;
    if (material.localFileName) {
      fileBuffer = studyMaterialsStore.readLocalFile(material.localFileName);
    }
    if (!fileBuffer && material.storagePath) {
      fileBuffer = await downloadMaterialFileFromSupabase(material.storagePath);
    }

    if (fileBuffer && fileBuffer.length > 0) {
      const filename = sanitizeDownloadFilename(material.fileName || `${material.title}.bin`);
      const disposition = inline ? "inline" : "attachment";
      return new NextResponse(new Uint8Array(fileBuffer), {
        status: 200,
        headers: {
          "Content-Type": material.mimeType || "application/octet-stream",
          "Content-Disposition": `${disposition}; filename="${filename}"`,
          "Content-Length": String(fileBuffer.length),
        },
      });
    }

    // 2. If external URL without uploaded file, redirect to resource URL
    if (material.externalUrl) {
      return NextResponse.redirect(material.externalUrl);
    }

    // 3. Generate downloadable Study PDF or Markdown Notes from notesContent / description
    const textBody = `${material.description}\n\n${material.notesContent || ""}`.trim();
    if (material.format === "NOTES") {
      const mdBytes = Buffer.from(`# ${material.title}\n\nSubject: ${material.subjectName}\n\n${textBody}\n`, "utf-8");
      const filename = `${sanitizeDownloadFilename(material.title)}.md`;
      return new NextResponse(new Uint8Array(mdBytes), {
        status: 200,
        headers: {
          "Content-Type": "text/markdown; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }

    const pdfBytes = await generateFallbackStudyPdf(material.title, material.subjectName, textBody);
    const pdfFilename = `${sanitizeDownloadFilename(material.title)}.pdf`;
    return new NextResponse(new Uint8Array(pdfBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${pdfFilename}"`,
      },
    });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Failed to download study material";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
