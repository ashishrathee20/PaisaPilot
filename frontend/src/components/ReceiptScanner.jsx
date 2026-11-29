import React, { useEffect, useState } from "react";
import axios from "axios";
import { AlertTriangle, Camera, CheckCircle2, Loader2, ScanLine, X } from "lucide-react";
import { API_BASE, authHeaders } from "../lib/api";
import { formatINR, localISODate } from "../lib/format";

const CATEGORIES = ["Food", "Housing", "Transport", "Shopping", "Entertainment", "Utilities", "Healthcare", "Other"];
const input = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-2.5 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500";
const errMsg = (e, f) => e?.response?.data?.message || f;

/** Photo -> AI extraction -> user reviews/edits -> saved as a normal expense. */
export default function ReceiptScanner() {
  const [photo, setPhoto] = useState(null);
  const [previewUrl, setPreviewUrl] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [scan, setScan] = useState(null);
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState("");

  useEffect(() => () => previewUrl && URL.revokeObjectURL(previewUrl), [previewUrl]);

  const reset = () => {
    setPhoto(null);
    setPreviewUrl("");
    setScan(null);
    setForm(null);
    setError("");
  };

  const onPhoto = async (file) => {
    if (!file) return;
    reset();
    setSaved("");
    setPhoto(file);
    setPreviewUrl(URL.createObjectURL(file));
    setBusy("scan");
    try {
      const body = new FormData();
      body.append("image", file);
      const res = await axios.post(`${API_BASE}/receipts/scan`, body, { headers: authHeaders() });
      const d = res.data.data;
      setScan(d);
      setForm({
        description: d.merchant ?? "",
        amount: d.total ?? "",
        date: localISODate(new Date(d.date)),
        category: d.category ?? "Other",
      });
    } catch (e) {
      setError(errMsg(e, "Couldn't read the receipt."));
      // Let the user still enter it by hand.
      setForm({ description: "", amount: "", date: localISODate(), category: "Food" });
    } finally {
      setBusy("");
    }
  };

  const save = async (e) => {
    e.preventDefault();
    setBusy("save");
    setError("");
    try {
      await axios.post(
        `${API_BASE}/expense/add`,
        { description: form.description.trim() || "Receipt", amount: Number(form.amount), category: form.category, date: new Date(`${form.date}T12:00:00`).toISOString() },
        { headers: authHeaders() },
      );
      setSaved(`Saved ${formatINR(form.amount)} at ${form.description || "Receipt"} as an expense.`);
      reset();
    } catch (err) {
      setError(errMsg(err, "Couldn't save the expense."));
    } finally {
      setBusy("");
    }
  };

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 space-y-4">
      <div className="flex items-center gap-2">
        <ScanLine className="w-5 h-5 text-indigo-600" />
        <h3 className="font-semibold text-gray-900">Scan a receipt</h3>
      </div>
      <p className="text-sm text-gray-500">
        Take or upload a photo of a bill. AI reads the merchant, date and total; you check it before anything is saved. The photo is
        sent to the AI service to be read and isn't stored.
      </p>

      {saved && (
        <p role="status" className="flex items-center gap-2 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          <CheckCircle2 className="w-4 h-4" /> {saved}
        </p>
      )}

      {!photo && (
        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-gray-300 hover:border-indigo-400 p-6 cursor-pointer text-center">
          <Camera className="w-7 h-7 text-indigo-500" />
          <span className="text-sm font-medium text-gray-700">Take a photo or choose an image</span>
          <span className="text-xs text-gray-400">JPEG, PNG or WebP · up to 5 MB</span>
          <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" className="sr-only" onChange={(e) => onPhoto(e.target.files?.[0])} />
        </label>
      )}

      {photo && (
        <div className="grid gap-4 md:grid-cols-[200px_1fr]">
          <div className="relative">
            <img src={previewUrl} alt="Receipt preview" className="w-full max-h-72 object-contain rounded-xl border border-gray-200 bg-gray-50" />
            <button onClick={reset} aria-label="Remove photo" className="absolute top-2 right-2 rounded-full bg-white/90 p-1 shadow hover:bg-white">
              <X className="w-4 h-4 text-gray-600" />
            </button>
          </div>

          <div className="space-y-3">
            {busy === "scan" && (
              <p className="flex items-center gap-2 text-sm text-gray-600">
                <Loader2 className="w-4 h-4 animate-spin text-indigo-500" /> Reading the receipt…
              </p>
            )}
            {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-lg px-3 py-2">{error}</p>}
            {scan?.warnings?.length > 0 && (
              <ul className="space-y-1 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {scan.warnings.map((w) => (
                  <li key={w} className="flex gap-1.5"><AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />{w}</li>
                ))}
              </ul>
            )}

            {form && busy !== "scan" && (
              <form onSubmit={save} className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="col-span-2 block text-xs font-medium text-gray-600">Description
                    <input required maxLength={200} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className={input} />
                  </label>
                  <label className="block text-xs font-medium text-gray-600">Amount (₹)
                    <input required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className={input} />
                  </label>
                  <label className="block text-xs font-medium text-gray-600">Date
                    <input required type="date" max={localISODate()} value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} className={input} />
                  </label>
                  <label className="col-span-2 block text-xs font-medium text-gray-600">Category
                    <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={input}>
                      {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                    </select>
                  </label>
                </div>
                {scan?.items?.length > 0 && (
                  <details className="text-sm">
                    <summary className="cursor-pointer text-gray-600">{scan.items.length} items read from the receipt</summary>
                    <ul className="mt-2 divide-y divide-gray-100">
                      {scan.items.map((it, i) => (
                        <li key={i} className="flex justify-between py-1"><span className="text-gray-600">{it.name}</span><span className="text-gray-900">{formatINR(it.amount)}</span></li>
                      ))}
                      {scan.tax !== null && <li className="flex justify-between py-1 text-gray-500"><span>Tax</span><span>{formatINR(scan.tax)}</span></li>}
                    </ul>
                  </details>
                )}
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={reset} className="px-4 py-2 rounded-xl text-sm text-gray-600 hover:bg-gray-100">Cancel</button>
                  <button disabled={busy !== ""} className="flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium text-white bg-gradient-to-r from-indigo-600 to-violet-600 disabled:opacity-50">
                    {busy === "save" && <Loader2 className="w-4 h-4 animate-spin" />} Save expense
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
