import { NextResponse } from "next/server";
import { getRouteUser, requireMfaForWorkspaceRole } from "@/lib/supabase/route";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkRateLimit, rateLimitResponse } from "@/lib/rateLimit";
import { isUuid } from "@/lib/requestValidation";
import {
  MAX_WORKSPACE_FILE_BYTES,
  MAX_WORKSPACE_UPLOAD_REQUEST_BYTES,
  readRequestBodyWithinLimit,
} from "@/lib/inputLimits";
import { isSupportedWorkspaceFile } from "@/lib/workspaceFilePolicy";

export const runtime = "nodejs";

const BUCKET = "closeflow-files";

async function getWorkspaceId(
  supabase: Awaited<ReturnType<typeof getRouteUser>>["supabase"],
  userId: string,
  requestedWorkspaceId: string | null,
) {
  let query = supabase
    .from("workspace_members")
    .select("workspace_id, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: true });

  if (requestedWorkspaceId) query = query.eq("workspace_id", requestedWorkspaceId);
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw error;
  return data?.workspace_id as string | undefined;
}

async function isReadOnlyWorkspaceMember(
  supabase: Awaited<ReturnType<typeof getRouteUser>>["supabase"],
  userId: string,
  workspaceId: string,
) {
  const { data, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return !data || String(data.role).toLowerCase() === "viewer";
}

function safeFilename(value: string) {
  const cleaned = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-120);
  return cleaned || "file";
}

export async function GET(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await checkRateLimit(`files:read:${user.id}`, { limit: 120, windowMs: 10 * 60 * 1000 });
  if (!limited.success) return rateLimitResponse(limited);

  const url = new URL(request.url);
  let workspaceId: string | undefined;
  try {
    workspaceId = await getWorkspaceId(supabase, user.id, url.searchParams.get("workspaceId"));
  } catch {
    return NextResponse.json({ error: "Could not resolve workspace." }, { status: 500 });
  }
  if (!workspaceId) return NextResponse.json({ error: "Workspace access required." }, { status: 403 });

  const path = url.searchParams.get("path");
  if (path) {
    if (!path.startsWith(`${workspaceId}/`) || path.includes("..")) {
      return NextResponse.json({ error: "File not found." }, { status: 404 });
    }
    const { data, error: downloadError } = await supabase.storage.from(BUCKET).download(path);
    if (downloadError || !data) return NextResponse.json({ error: "File not found." }, { status: 404 });
    const filename = path.split("/").at(-1)?.replace(/^[0-9a-f-]+-/i, "") || "download";
    return new Response(await data.arrayBuffer(), {
      headers: {
        // Existing Storage objects may have a client-controlled MIME type too.
        "Content-Type": "application/octet-stream",
        "Content-Disposition": `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`,
        "Content-Length": String(data.size),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }

  const { data, error: listError } = await supabase.storage.from(BUCKET).list(workspaceId, {
    limit: 100,
    sortBy: { column: "created_at", order: "desc" },
  });
  if (listError) return NextResponse.json({ error: "Could not load files." }, { status: 500 });
  const files = (data || []).filter((item) => item.id && item.name).map((item) => ({
    name: item.name.replace(/^[0-9a-f-]+-/i, ""),
    path: `${workspaceId}/${item.name}`,
    size: item.metadata?.size ?? 0,
    contentType: item.metadata?.mimetype ?? "application/octet-stream",
    createdAt: item.created_at ?? item.updated_at ?? null,
  }));
  return NextResponse.json({ workspaceId, files });
}

export async function POST(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await checkRateLimit(`files:upload:${user.id}`, { limit: 30, windowMs: 60 * 60 * 1000 });
  if (!limited.success) return rateLimitResponse(limited);

  let form: FormData;
  try {
    const body = await readRequestBodyWithinLimit(request, MAX_WORKSPACE_UPLOAD_REQUEST_BYTES);
    if (!body) return NextResponse.json({ error: "Upload request is too large." }, { status: 413 });
    form = await new Request(request.url, {
      method: "POST",
      headers: request.headers,
      body,
    }).formData();
  } catch {
    return NextResponse.json({ error: "A file is required." }, { status: 400 });
  }
  const entries = [...form.entries()];
  const fileEntries = entries.filter(([key]) => key === "file");
  const workspaceIdEntries = entries.filter(([key]) => key === "workspaceId");
  if (entries.some(([key]) => key !== "file" && key !== "workspaceId") || fileEntries.length !== 1 || workspaceIdEntries.length > 1) {
    return NextResponse.json({ error: "Invalid upload form." }, { status: 400 });
  }
  const file = fileEntries[0][1];
  const requestedWorkspaceId = workspaceIdEntries[0]?.[1];
  if (!(file instanceof File) || file.size === 0) {
    return NextResponse.json({ error: "Choose a non-empty file." }, { status: 400 });
  }
  if (file.size > MAX_WORKSPACE_FILE_BYTES) {
    return NextResponse.json({ error: "Files must be 4 MiB or smaller." }, { status: 413 });
  }
  if (typeof requestedWorkspaceId === "string" && !isUuid(requestedWorkspaceId)) {
    return NextResponse.json({ error: "Invalid workspace." }, { status: 400 });
  }

  let workspaceId: string | undefined;
  try {
    workspaceId = await getWorkspaceId(
      supabase,
      user.id,
      typeof requestedWorkspaceId === "string" ? requestedWorkspaceId : null,
    );
  } catch {
    return NextResponse.json({ error: "Could not resolve workspace." }, { status: 500 });
  }
  if (!workspaceId) return NextResponse.json({ error: "Workspace access required." }, { status: 403 });
  const writeAuthz = await requireMfaForWorkspaceRole(request, supabase, workspaceId, user.id);
  if (!writeAuthz.ok) return NextResponse.json({ error: writeAuthz.message }, { status: writeAuthz.status });
  try {
    if (await isReadOnlyWorkspaceMember(supabase, user.id, workspaceId)) {
      return NextResponse.json({ error: "Viewers have read-only access to this workspace." }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Could not verify workspace role." }, { status: 500 });
  }

  let fileBytes: Uint8Array;
  try {
    fileBytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return NextResponse.json({ error: "The file could not be read." }, { status: 400 });
  }
  if (!isSupportedWorkspaceFile(file.name, fileBytes)) {
    return NextResponse.json({ error: "Unsupported file type or content." }, { status: 415 });
  }

  const path = `${workspaceId}/${crypto.randomUUID()}-${safeFilename(file.name)}`;
  let adminSupabase: ReturnType<typeof createAdminClient>;
  try {
    adminSupabase = createAdminClient();
  } catch {
    return NextResponse.json({ error: "File storage is unavailable." }, { status: 503 });
  }
  const { error: uploadError } = await adminSupabase.storage.from(BUCKET).upload(path, file, {
    // The browser-provided MIME type is untrusted. Files are always downloaded as attachments.
    contentType: "application/octet-stream",
    cacheControl: "0",
    upsert: false,
  });
  if (uploadError) return NextResponse.json({ error: "File upload failed." }, { status: 500 });
  return NextResponse.json({ uploaded: true }, { status: 201 });
}

export async function DELETE(request: Request) {
  const { supabase, user, error } = await getRouteUser(request);
  if (error || !user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const limited = await checkRateLimit(`files:delete:${user.id}`, { limit: 30, windowMs: 60 * 60 * 1000 });
  if (!limited.success) return rateLimitResponse(limited);

  let body: { workspaceId?: unknown; path?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const { workspaceId: requestedWorkspaceId, path } = body;
  if (typeof path !== "string" || typeof requestedWorkspaceId !== "string") {
    return NextResponse.json({ error: "Invalid file." }, { status: 400 });
  }
  if (!isUuid(requestedWorkspaceId) || path.length > 500) {
    return NextResponse.json({ error: "Invalid file." }, { status: 400 });
  }

  let workspaceId: string | undefined;
  try {
    workspaceId = await getWorkspaceId(supabase, user.id, requestedWorkspaceId);
  } catch {
    return NextResponse.json({ error: "Could not resolve workspace." }, { status: 500 });
  }
  if (!workspaceId) return NextResponse.json({ error: "Workspace access required." }, { status: 403 });
  const writeAuthz = await requireMfaForWorkspaceRole(request, supabase, workspaceId, user.id);
  if (!writeAuthz.ok) return NextResponse.json({ error: writeAuthz.message }, { status: writeAuthz.status });
  try {
    if (await isReadOnlyWorkspaceMember(supabase, user.id, workspaceId)) {
      return NextResponse.json({ error: "Viewers have read-only access to this workspace." }, { status: 403 });
    }
  } catch {
    return NextResponse.json({ error: "Could not verify workspace role." }, { status: 500 });
  }
  if (!path.startsWith(`${workspaceId}/`) || path.includes("..")) {
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }

  let adminSupabase: ReturnType<typeof createAdminClient>;
  try {
    adminSupabase = createAdminClient();
  } catch {
    return NextResponse.json({ error: "File storage is unavailable." }, { status: 503 });
  }
  const { error: deleteError } = await adminSupabase.storage.from(BUCKET).remove([path]);
  if (deleteError) return NextResponse.json({ error: "File deletion failed." }, { status: 500 });
  return NextResponse.json({ deleted: true });
}
