import React, { useState } from "react";
import axios from "axios";
import { AlertTriangle, CheckCircle2, Download, FileSpreadsheet, FileText, Loader2, RefreshCw, Upload } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR, localISODate } from "../lib/format";
import ReceiptScanner from "../components/ReceiptScanner";

const errMsg = (e, f) => e?.response?.data?.message || f;
const isoDay = localISODate;
const FIELDS = [
  ["date", "Date *"],
  ["description", "Description"],
  ["amount", "Amount (single column)"],
  ["debit", "Debit / withdrawal"],
  ["credit", "Credit / deposit"],
  ["type", "Type (Dr/Cr)"],
  ["category", "Category"],
];
const select = "mt-1 w-full rounded-lg border border-line-strong bg-white px-2.5 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";

async function download(path, params, filename) {
  const res = await axios.get(`${API_BASE}${path}`, { params, headers: authHeaders(), responseType: "blob" });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function ImportSection() {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [mapping, setMapping] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  const post = (path, extra = {}) => {
    const form = new FormData();
    form.append("file", file);
    Object.entries(extra).forEach(([k, v]) => form.append(k, v));
    return axios.post(`${API_BASE}/import/${path}`, form, { headers: authHeaders() });
  };

  const runPreview = async (f = file, m = null) => {
    setBusy("preview");
    setError("");
    setResult(null);
    try {
      const form = new FormData();
      form.append("file", f);
      if (m) form.append("mapping", JSON.stringify(m));
      const res = await axios.post(`${API_BASE}/import/preview`, form, { headers: authHeaders() });
      setPreview(res.data.data);
      if (!m) setMapping(res.data.data.suggestedMapping);
    } catch (e) {
      setPreview(null);
      setError(errMsg(e, "Could not read that file."));
    } finally {
      setBusy("");
    }
  };

  const onFile = (f) => {
    if (!f) return;
    setFile(f);
    runPreview(f);
  };

  const commit = async () => {
    setBusy("commit");
    setError("");
    try {
      const res = await post("commit", { mapping: JSON.stringify(mapping) });
      setResult(res.data.data);
    } catch (e) {
      setError(errMsg(e, "Import failed."));
    } finally {
      setBusy("");
    }
  };

  const reset = () => { setFile(null); setPreview(null); setMapping(null); setResult(null); setError(""); };

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Upload className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-ink">Import a bank statement (CSV)</h3>
      </div>
      <p className="text-sm text-ink-3">
        Export a CSV from your bank's website and upload it here. You'll see a preview before anything is saved. Importing the
        same statement again won't create duplicates.
      </p>

      {!preview && (
        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-line-strong hover:border-indigo-400 p-8 cursor-pointer text-center">
          {busy === "preview" ? <Loader2 className="w-7 h-7 animate-spin text-indigo-500" /> : <FileSpreadsheet className="w-7 h-7 text-indigo-500" />}
          <span className="text-sm font-medium text-ink-2">{busy === "preview" ? "Reading file…" : "Choose a .csv file"}</span>
          <span className="text-xs text-ink-3">Up to 2 MB and 5,000 rows</span>
          <input type="file" accept=".csv,text/csv" className="sr-only" onChange={(e) => onFile(e.target.files?.[0])} />
        </label>
      )}

      {error && <p role="alert" className="text-sm text-negative bg-negative-soft rounded-lg px-3 py-2">{error}</p>}

      {preview && !result && mapping && (
        <div className="space-y-4">
          <p className="text-sm text-ink-2">
            <span className="font-medium text-ink">{file?.name}</span> · {preview.totalRows} rows. Check the columns below.
          </p>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {FIELDS.map(([key, label]) => (
              <label key={key} className="block text-xs font-medium text-ink-2">{label}
                <select className={select} value={mapping[key] ?? ""} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value || null })}>
                  <option value="">Not used</option>
                  {preview.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                </select>
              </label>
            ))}
            <label className="block text-xs font-medium text-ink-2">Date format
              <select className={select} value={mapping.dateFormat} onChange={(e) => setMapping({ ...mapping, dateFormat: e.target.value })}>
                <option value="DMY">DD/MM/YYYY</option>
                <option value="MDY">MM/DD/YYYY</option>
                <option value="YMD">YYYY-MM-DD</option>
              </select>
            </label>
            {mapping.amount && !mapping.type && (
              <label className="block text-xs font-medium text-ink-2">Amounts are
                <select className={select} value={mapping.amountSign} onChange={(e) => setMapping({ ...mapping, amountSign: e.target.value })}>
                  <option value="negativeIsExpense">Negative = expense</option>
                  <option value="allExpense">All expenses</option>
                  <option value="allIncome">All income</option>
                </select>
              </label>
            )}
          </div>
          <button onClick={() => runPreview(file, mapping)} disabled={busy !== ""} className="flex items-center gap-2 text-sm text-indigo-700 hover:bg-indigo-50 px-3 py-1.5 rounded-lg">
            <RefreshCw className={`w-4 h-4 ${busy === "preview" ? "animate-spin" : ""}`} /> Update preview
          </button>

          <div>
            <p className="text-xs font-medium uppercase tracking-wide text-ink-3 mb-2">How the first rows will be imported</p>
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface-2 text-ink-3 text-xs">
                  <tr><th className="text-left px-3 py-2">Date</th><th className="text-left px-3 py-2">Description</th><th className="text-left px-3 py-2">Category</th><th className="text-right px-3 py-2">Amount</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {preview.sampleParsed.slice(0, 8).map((t, i) => (
                    <tr key={i}>
                      <td className="px-3 py-2 text-ink-2 whitespace-nowrap">{new Date(t.date).toLocaleDateString("en-IN")}</td>
                      <td className="px-3 py-2 text-ink max-w-[16rem] truncate">{t.description}</td>
                      <td className="px-3 py-2 text-ink-2">{t.category}</td>
                      <td className={`px-3 py-2 text-right font-medium whitespace-nowrap ${t.type === "income" ? "text-positive" : "text-negative"}`}>
                        {t.type === "income" ? "+" : "-"}{formatINR(t.amount)}
                      </td>
                    </tr>
                  ))}
                  {preview.sampleParsed.length === 0 && (
                    <tr><td colSpan={4} className="px-3 py-4 text-center text-ink-3">No rows could be read with these columns.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
            {preview.sampleRejected.length > 0 && (
              <p className="mt-2 flex items-start gap-2 text-xs text-amber-700">
                <AlertTriangle className="w-4 h-4 shrink-0" /> {preview.sampleRejected.length} of the first {Math.min(20, preview.totalRows)} rows will be skipped (e.g. row {preview.sampleRejected[0].row}: {preview.sampleRejected[0].reason}).
              </p>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button onClick={reset} className="h-10 px-4 rounded-[10px] text-sm font-semibold border border-line bg-surface text-ink hover:bg-surface-2">Cancel</button>
            <button onClick={commit} disabled={busy !== "" || !mapping.date} className="flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm disabled:opacity-50">
              {busy === "commit" && <Loader2 className="w-4 h-4 animate-spin" />} Import {preview.totalRows} rows
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl bg-green-50 p-4">
            <CheckCircle2 className="w-5 h-5 text-positive shrink-0 mt-0.5" />
            <div className="text-sm text-green-800">
              <p className="font-medium">Imported {result.imported} transactions ({result.importedIncome} income, {result.importedExpenses} expenses).</p>
              {result.duplicatesSkipped > 0 && <p>{result.duplicatesSkipped} were already imported earlier and were skipped.</p>}
              {result.rejectedCount > 0 && <p>{result.rejectedCount} rows couldn't be read (listed below).</p>}
            </div>
          </div>
          {result.rejected.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-line">
              <table className="w-full text-sm">
                <thead className="bg-surface-2 text-ink-3 text-xs"><tr><th className="text-left px-3 py-2">Row</th><th className="text-left px-3 py-2">Reason</th><th className="text-left px-3 py-2">Values</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {result.rejected.map((r) => (
                    <tr key={r.row}><td className="px-3 py-2 text-ink-2">{r.row}</td><td className="px-3 py-2 text-negative">{r.reason}</td><td className="px-3 py-2 text-ink-3 max-w-[18rem] truncate">{r.values.join(" · ")}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <button onClick={reset} className="text-sm font-medium text-indigo-700 hover:bg-indigo-50 px-3 py-1.5 rounded-lg">Import another file</button>
        </div>
      )}
    </section>
  );
}

function ExportSection() {
  const now = new Date();
  const [from, setFrom] = useState(isoDay(new Date(now.getFullYear(), now.getMonth(), 1)));
  const [to, setTo] = useState(isoDay(now));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const run = async (kind) => {
    setBusy(kind);
    setError("");
    try {
      const params = { from, to };
      if (kind === "csv") await download("/reports/transactions.csv", params, `paisapilot-${from}-to-${to}.csv`);
      else await download("/reports/summary.pdf", params, `paisapilot-summary-${from}-to-${to}.pdf`);
    } catch (e) {
      let msg = "Download failed.";
      try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch { /* not JSON */ }
      setError(msg);
    } finally {
      setBusy("");
    }
  };

  const presets = [
    ["This month", new Date(now.getFullYear(), now.getMonth(), 1), now],
    ["Last month", new Date(now.getFullYear(), now.getMonth() - 1, 1), new Date(now.getFullYear(), now.getMonth(), 0)],
    // Indian financial year: 1 April to 31 March
    ["This financial year", new Date(now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1, 3, 1), now],
  ];

  return (
    <section className="rounded-[var(--radius-card)] border border-line bg-surface shadow-[var(--shadow-card)] p-5 space-y-4">
      <div className="flex items-center gap-2">
        <Download className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-ink">Export & reports</h3>
      </div>
      <div className="flex flex-wrap gap-2">
        {presets.map(([label, a, b]) => (
          <button key={label} onClick={() => { setFrom(isoDay(a)); setTo(isoDay(b)); }} className="text-xs rounded-full border border-line-strong px-3 py-1.5 text-ink-2 hover:border-indigo-400 hover:text-indigo-700">
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 max-w-md">
        <label className="block text-xs font-medium text-ink-2">From<input type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} className={select} /></label>
        <label className="block text-xs font-medium text-ink-2">To<input type="date" value={to} min={from} onChange={(e) => setTo(e.target.value)} className={select} /></label>
      </div>
      {error && <p role="alert" className="text-sm text-negative bg-negative-soft rounded-lg px-3 py-2">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button onClick={() => run("csv")} disabled={busy !== ""} className="flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold border border-line-strong text-ink-2 hover:border-indigo-400 hover:text-indigo-700 disabled:opacity-50">
          {busy === "csv" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSpreadsheet className="w-4 h-4" />} Transactions (CSV)
        </button>
        <button onClick={() => run("pdf")} disabled={busy !== ""} className="flex items-center gap-2 h-10 px-4 rounded-[10px] text-sm font-semibold bg-btn-primary text-btn-primary-ink hover:bg-btn-primary-hover shadow-sm disabled:opacity-50">
          {busy === "pdf" ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />} Summary report (PDF)
        </button>
      </div>
      <p className="text-xs text-ink-3">The PDF includes totals, savings rate, spending by category, a month-by-month table and your largest expenses.</p>
    </section>
  );
}

export default function ImportExport() {
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink sm:text-[28px]">Import & export</h1>
        <p className="text-sm text-ink-3">Scan receipts, bring in bank statements, and download your data or a summary report.</p>
      </div>
      <ReceiptScanner />
      <ImportSection />
      <ExportSection />
    </div>
  );
}
