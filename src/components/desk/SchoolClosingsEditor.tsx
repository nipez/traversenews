"use client";

import { useMemo, useState } from "react";
import {
  SCHOOL_CLOSING_STATUSES,
  schoolClosingStatusLabel,
  type SchoolClosingEntry,
  type SchoolClosingStatus,
  type SchoolClosingsState,
} from "@/lib/school-closings";

type DraftRow = {
  on: boolean;
  status: SchoolClosingStatus;
  note: string;
};

function rowsFromState(
  districts: readonly string[],
  closings: SchoolClosingsState | null,
): Record<string, DraftRow> {
  const map: Record<string, DraftRow> = {};
  for (const d of districts) {
    map[d] = { on: false, status: "closed", note: "" };
  }
  for (const e of closings?.entries ?? []) {
    if (!map[e.district]) continue;
    map[e.district] = {
      on: true,
      status: e.status,
      note: e.note?.trim() ?? "",
    };
  }
  return map;
}

export function SchoolClosingsEditor({
  districts,
  initial,
}: {
  districts: readonly string[];
  initial: SchoolClosingsState | null;
}) {
  const [rows, setRows] = useState(() => rowsFromState(districts, initial));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState(initial);

  const selectedCount = useMemo(
    () => Object.values(rows).filter((r) => r.on).length,
    [rows],
  );

  function setDistrict(district: string, patch: Partial<DraftRow>) {
    setRows((prev) => ({
      ...prev,
      [district]: { ...prev[district], ...patch },
    }));
  }

  function buildEntries(): SchoolClosingEntry[] {
    const out: SchoolClosingEntry[] = [];
    for (const district of districts) {
      const row = rows[district];
      if (!row?.on) continue;
      out.push({
        district,
        status: row.status,
        note: row.note.trim() || null,
      });
    }
    return out;
  }

  async function save(clear: boolean) {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const body = clear
        ? { clear: true }
        : { entries: buildEntries(), source: "Desk" };
      const res = await fetch("/api/desk/schools/closings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = (await res.json()) as {
        error?: string;
        closings?: SchoolClosingsState;
      };
      if (!res.ok) throw new Error(json.error || "Save failed");
      const next = json.closings ?? null;
      setSaved(next);
      setRows(rowsFromState(districts, next));
      setNotice(
        clear || (next?.entries.length ?? 0) === 0
          ? "Marked checked — no closings for today."
          : `Saved ${next?.entries.length ?? 0} closing(s) for ${next?.date}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="border border-rule bg-white/70 p-4 text-sm text-[#333]">
        <p>
          One step for a snow morning: tick closed (or delay) districts, save.
          Yesterday’s list never stays up as live — save stamps today’s Detroit
          date.
        </p>
        {saved ? (
          <p className="mt-2 text-muted">
            Last saved: {saved.date} · {saved.entries.length} listed ·{" "}
            {saved.source}
          </p>
        ) : (
          <p className="mt-2 text-muted">Nothing saved yet for closings.</p>
        )}
      </div>

      <ul className="divide-y divide-[#e6ddd0] border border-rule bg-white/70">
        {districts.map((district) => {
          const row = rows[district] ?? {
            on: false,
            status: "closed" as const,
            note: "",
          };
          return (
            <li
              key={district}
              className="grid gap-2 px-3 py-3 md:grid-cols-[minmax(0,1fr)_10rem_minmax(0,1fr)] md:items-center"
            >
              <label className="flex items-center gap-2 font-medium text-ink">
                <input
                  type="checkbox"
                  checked={row.on}
                  onChange={(e) =>
                    setDistrict(district, { on: e.target.checked })
                  }
                />
                {district}
              </label>
              <select
                className="input"
                disabled={!row.on}
                value={row.status}
                onChange={(e) =>
                  setDistrict(district, {
                    status: e.target.value as SchoolClosingStatus,
                  })
                }
              >
                {SCHOOL_CLOSING_STATUSES.map((status) => (
                  <option key={status} value={status}>
                    {schoolClosingStatusLabel(status)}
                  </option>
                ))}
              </select>
              <input
                className="input"
                disabled={!row.on}
                value={row.note}
                onChange={(e) =>
                  setDistrict(district, { note: e.target.value })
                }
                placeholder="Optional note (e.g. 2-hour delay)"
              />
            </li>
          );
        })}
      </ul>

      {error ? <p className="text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="text-sm text-teal">{notice}</p> : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          className="btn-teal"
          disabled={saving}
          onClick={() => save(false)}
        >
          {saving
            ? "Saving…"
            : selectedCount > 0
              ? `Save ${selectedCount} closing(s)`
              : "Save — no closings today"}
        </button>
        <button
          type="button"
          className="btn-ghost"
          disabled={saving}
          onClick={() => save(true)}
        >
          Clear / mark checked open
        </button>
        <a href="/schools" className="btn-ghost" target="_blank" rel="noreferrer">
          View /schools ↗
        </a>
      </div>
    </div>
  );
}
