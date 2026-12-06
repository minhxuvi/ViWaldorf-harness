import fs from "node:fs";
import { NextRequest, NextResponse } from "next/server";
import {
  getLocalStoryRepoDir,
  resolveSafeLocalRepoFile,
} from "@/lib/server/localRepo";
import { getStoryRegistryByRepoKey } from "@/lib/storyRegistry";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseByteRange(rangeHeader: string | null, totalSize: number): { start: number; end: number } | "invalid" | null {
  if (!rangeHeader) return null;
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return "invalid";

  const rawStart = match[1];
  const rawEnd = match[2];
  if (!rawStart && !rawEnd) return "invalid";

  let start: number;
  let end: number;

  if (!rawStart) {
    const suffixLength = Number(rawEnd);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return "invalid";
    start = Math.max(0, totalSize - suffixLength);
    end = totalSize - 1;
  } else {
    start = Number(rawStart);
    end = rawEnd ? Number(rawEnd) : totalSize - 1;
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return "invalid";
    }
    end = Math.min(end, totalSize - 1);
  }

  return { start, end };
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ path: string[] }> }
) {
  const { path: pathSegments } = await context.params;
  const repoParam = request.nextUrl.searchParams.get("repo");
  const entry = getStoryRegistryByRepoKey(repoParam);
  const customRoot = getLocalStoryRepoDir(entry?.repoKey || "genesis");
  const resolved = resolveSafeLocalRepoFile(pathSegments, customRoot);

  if (!resolved) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  try {
    const stat = fs.statSync(resolved.filePath);
    const totalSize = stat.size;
    const rangeResult = parseByteRange(request.headers.get("range"), totalSize);

    if (rangeResult === "invalid") {
      return new NextResponse(null, {
        status: 416,
        headers: {
          "Content-Range": `bytes */${totalSize}`,
          "Accept-Ranges": "bytes",
        },
      });
    }

    if (rangeResult) {
      const { start, end } = rangeResult;
      const chunkSize = end - start + 1;
      const chunkBuffer = Buffer.alloc(chunkSize);
      const fd = fs.openSync(resolved.filePath, "r");
      try {
        fs.readSync(fd, chunkBuffer, 0, chunkSize, start);
      } finally {
        fs.closeSync(fd);
      }

      return new NextResponse(chunkBuffer, {
        status: 206,
        headers: {
          "Content-Type": resolved.contentType,
          "Content-Range": `bytes ${start}-${end}/${totalSize}`,
          "Content-Length": String(chunkSize),
          "Accept-Ranges": "bytes",
          "Cache-Control": "no-store, max-age=0",
        },
      });
    }

    const fileBuffer = fs.readFileSync(resolved.filePath);
    return new NextResponse(fileBuffer, {
      status: 200,
      headers: {
        "Content-Type": resolved.contentType,
        "Content-Length": String(totalSize),
        "Accept-Ranges": "bytes",
        "Cache-Control": "no-store, max-age=0",
      },
    });
  } catch (err) {
    console.error("GET /api/local-repo error:", err);
    return NextResponse.json({ error: "Failed to read local repo file" }, { status: 500 });
  }
}
