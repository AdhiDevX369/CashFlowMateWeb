"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X } from "lucide-react";
import type { CategoryDTO } from "@/lib/finance/queries";
import {
  matrixFromCsv,
  workbookToDrafts,
  type ImportDraft,
} from "@/lib/finance/import-sheet";
import {
  importTransactionsAction,
  polishImportTitlesAction,
} from "@/app/actions/finance";

export function ImportSheetDialog({
  open,
  onClose,
  categories,
}: {
  open: boolean;
  onClose: () => void;
  categories: CategoryDTO[];
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const [drafts, setDrafts] = useState<ImportDraft[]>([]);
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  const valid = drafts.filter((d) => !d.error);
  const invalid = drafts.filter((d) => d.error);

  const reset = () => {
    setDrafts([]);
    setFileName(null);
    setParseError(null);
    setResult(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleFile = async (file: File) => {
    setParseError(null);
    setResult(null);
    setFileName(file.name);

    try {
      const lower = file.name.toLowerCase();
      const sheets: Record<string, unknown[][]> = {};

      if (lower.endsWith(".csv") || lower.endsWith(".txt")) {
        const text = await file.text();
        sheets.Sheet1 = matrixFromCsv(text);
      } else if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const XLSX = await import("xlsx");
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: "array", cellDates: true });
        if (!wb.SheetNames.length) throw new Error("Workbook has no sheets.");
        for (const name of wb.SheetNames) {
          const sheet = wb.Sheets[name];
          if (!sheet) continue;
          sheets[name] = XLSX.utils.sheet_to_json(sheet, {
            header: 1,
            defval: "",
            raw: true,
          }) as unknown[][];
        }
      } else {
        throw new Error("Use .xlsx, .xls, or .csv");
      }

      const parsed = workbookToDrafts(sheets).slice(0, 500);
      if (parsed.length === 0) {
        throw new Error(
          "No transactions found. For expense workbooks we read Bank transfers + Subscriptions."
        );
      }
      setDrafts(parsed);

      // AI rename bank memos → readable titles (preview updates when ready)
      const raws = parsed.map((d) => d.rawTitle || d.title);
      const polished = await polishImportTitlesAction(raws);
      if (polished.ok && "map" in polished) {
        setDrafts((prev) =>
          prev.map((d) => {
            const key = d.rawTitle || d.title;
            const next = polished.map[key];
            if (!next || next === d.title) return d;
            return {
              ...d,
              title: next,
              description:
                d.description ||
                (d.rawTitle && d.rawTitle !== next ? d.rawTitle : d.description),
            };
          })
        );
      }
    } catch (err) {
      setDrafts([]);
      setParseError(err instanceof Error ? err.message : "Could not read file.");
    }
  };

  const importNow = () => {
    if (valid.length === 0) return;
    startTransition(async () => {
      const res = await importTransactionsAction(
        valid.map((d) => ({
          title: d.rawTitle || d.title,
          description: d.description,
          amountMajor: d.amountMajor,
          kind: d.kind,
          categoryName: d.categoryName || null,
          occurredAt: d.occurredAt,
        }))
      );
      if (!res.ok) {
        setParseError(res.error || "Import failed.");
        return;
      }
      setResult(res.message || `Imported ${valid.length} rows.`);
      setDrafts([]);
    });
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="import-title"
      onClose={() => {
        reset();
        onClose();
      }}
      className="!max-w-2xl w-[min(96vw,42rem)] !rounded-[1.5rem] !border-0 !p-0 backdrop:bg-black/40"
    >
      <div className="p-5 sm:p-6 space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h1 id="import-title" className="text-lg font-extrabold tracking-tight">
              Import from Excel
            </h1>
            <p className="text-sm text-[var(--text-muted)] mt-0.5">
              Bank transfers + subscriptions. AI renames memos to readable
              titles in the preview before you import.
            </p>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => dialogRef.current?.close()}
            className="cfm-icon-btn !w-9 !h-9"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-[rgba(20,20,20,0.16)] bg-[var(--bg-chip)] px-4 py-8 cursor-pointer hover:border-[var(--accent-red)] transition-colors">
          <FileSpreadsheet className="w-8 h-8 text-[var(--accent-red)]" aria-hidden="true" />
          <span className="text-sm font-semibold">
            {fileName ? fileName : "Drop Excel / CSV here"}
          </span>
          <span className="text-xs text-[var(--text-muted)]">
            First sheet · max 500 rows
          </span>
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            className="visually-hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleFile(f);
            }}
          />
        </label>

        {parseError && (
          <div
            role="alert"
            className="flex gap-2 text-sm text-rose-700 bg-rose-500/10 px-3 py-2.5 rounded-xl"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            {parseError}
          </div>
        )}

        {result && (
          <div
            role="status"
            className="flex gap-2 text-sm text-emerald-800 bg-emerald-500/10 px-3 py-2.5 rounded-xl"
          >
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            {result}
          </div>
        )}

        {drafts.length > 0 && (
          <div className="space-y-3">
            <p className="text-sm font-semibold">
              Preview · {valid.length} ready
              {invalid.length > 0 ? ` · ${invalid.length} skipped` : ""}
            </p>
            <div className="max-h-56 overflow-auto rounded-2xl border border-[var(--border-hairline)]">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-[var(--bg-chip)]">
                  <tr>
                    <th className="px-3 py-2 font-semibold">Date</th>
                    <th className="px-3 py-2 font-semibold">Title</th>
                    <th className="px-3 py-2 font-semibold">Kind</th>
                    <th className="px-3 py-2 font-semibold text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {drafts.slice(0, 40).map((d) => (
                    <tr
                      key={d.row}
                      className={
                        d.error
                          ? "bg-rose-500/5 text-rose-700"
                          : "border-t border-[var(--border-hairline)]"
                      }
                    >
                      <td className="px-3 py-1.5 whitespace-nowrap">{d.occurredAt}</td>
                      <td className="px-3 py-1.5 truncate max-w-[10rem]">
                        {d.error ? d.error : d.title}
                      </td>
                      <td className="px-3 py-1.5 capitalize">{d.kind}</td>
                      <td className="px-3 py-1.5 text-right tabular-nums">
                        {d.amountMajor || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {categories.length > 0 && (
              <p className="text-[11px] text-[var(--text-soft)]">
                Matching category names to your {categories.length} categories when
                possible.
              </p>
            )}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            className="cfm-btn-secondary"
          >
            Close
          </button>
          <button
            type="button"
            disabled={isPending || valid.length === 0}
            onClick={importNow}
            className="cfm-btn-primary"
          >
            <Upload className="w-4 h-4" aria-hidden="true" />
            {isPending
              ? "Importing…"
              : valid.length > 0
                ? `Import ${valid.length}`
                : "Import"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
