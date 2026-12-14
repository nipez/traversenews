import { NextResponse } from "next/server";
import { isDeskRequestAuthed } from "@/lib/auth";
import { getAppData, setSchoolClosings } from "@/lib/data/store";
import {
  emptySchoolClosings,
  getClosingDistricts,
  normalizeSchoolClosingsInput,
} from "@/lib/school-closings";

export const dynamic = "force-dynamic";

/**
 * Desk: read/save today’s school closings for /schools.
 * PUT body: { entries: [{ district, status, note? }], source? }
 * or { clear: true } to mark checked with no closings.
 */
export async function GET(request: Request) {
  if (!(await isDeskRequestAuthed(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const data = await getAppData();
  return NextResponse.json({
    ok: true,
    closings: data.school_closings ?? null,
    districts: getClosingDistricts(),
  });
}

export async function PUT(request: Request) {
  if (!(await isDeskRequestAuthed(request))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const raw =
    body && typeof body === "object" ? (body as Record<string, unknown>) : {};
  const at = new Date();

  if (raw.clear === true) {
    const cleared = emptySchoolClosings(at, "Desk");
    const saved = await setSchoolClosings(cleared, at);
    return NextResponse.json({ ok: true, closings: saved });
  }

  const candidate = normalizeSchoolClosingsInput(raw, at);
  const saved = await setSchoolClosings(candidate, at);
  return NextResponse.json({ ok: true, closings: saved });
}
