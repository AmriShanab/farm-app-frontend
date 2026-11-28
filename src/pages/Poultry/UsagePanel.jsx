import { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Loader2, Boxes, Undo2 } from "lucide-react";
import {
  getPoultryFeedStock,
  getPoultryFeedUsage,
  createPoultryFeedUsage,
  deletePoultryFeedUsage,
  getPoultryMedicineStock,
  getPoultryMedicineUsage,
  createPoultryMedicineUsage,
  deletePoultryMedicineUsage,
} from "../../services/api";
import { useToast } from "../../components/ToastProvider";

const FRACTIONS = [
  { label: "0", value: 0 },
  { label: "¼", value: 0.25 },
  { label: "½", value: 0.5 },
  { label: "¾", value: 0.75 },
];

// Render a decimal quantity as whole + unicode fraction, e.g. 2.75 -> "2¾".
const fmtQty = (n) => {
  const num = Number(n || 0);
  const whole = Math.floor(num + 0.0001);
  const frac = Math.round((num - whole) * 100) / 100;
  const label = frac === 0.25 ? "¼" : frac === 0.5 ? "½" : frac === 0.75 ? "¾" : "";
  if (label && whole === 0) return label;
  return label ? `${whole}${label}` : String(whole);
};

// Medicine bought as "packs x size" is tracked in ml / g / pcs; feed and old
// whole-pack medicine are tracked in units with quarter fractions.
const MEASURED = ["ml", "g", "pcs"];
const isMeasured = (unit) => MEASURED.includes(unit);
const num = (n) => Number(n || 0).toLocaleString("en-LK", { maximumFractionDigits: 2 });
const fmtAmt = (n, unit) => (isMeasured(unit) ? `${num(n)} ${unit}` : fmtQty(n));

export default function UsagePanel({ kind, batchId }) {
  const isFeed = kind === "feed";
  const itemKey = isFeed ? "feed_type" : "medicine_name";
  const api = isFeed
    ? {
        stock: getPoultryFeedStock,
        list: getPoultryFeedUsage,
        create: createPoultryFeedUsage,
        remove: deletePoultryFeedUsage,
        payloadKey: "feedType",
        itemLabel: "Feed Type",
      }
    : {
        stock: getPoultryMedicineStock,
        list: getPoultryMedicineUsage,
        create: createPoultryMedicineUsage,
        remove: deletePoultryMedicineUsage,
        payloadKey: "medicineName",
        itemLabel: "Medicine",
      };

  const [stock, setStock] = useState([]);
  const [usage, setUsage] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const [form, setForm] = useState({
    date: new Date().toISOString().split("T")[0],
    item: "",
    whole: "",
    frac: 0,
    exact: "",
    notes: "",
    mode: "usage", // "usage" | "return"
  });

  const isReturn = form.mode === "return";

  const load = useCallback(() => {
    if (!batchId) return;
    setLoading(true);
    Promise.all([api.stock(batchId), api.list(batchId)])
      .then(([s, u]) => {
        setStock(Array.isArray(s) ? s : []);
        setUsage(Array.isArray(u) ? u : []);
      })
      .catch(() => {
        setStock([]);
        setUsage([]);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchId, kind]);

  useEffect(() => {
    load();
  }, [load]);

  const selectedStock = stock.find((s) => s[itemKey] === form.item);
  const unit = selectedStock?.unit; // undefined for feed
  const measured = !isFeed && isMeasured(unit);
  // ml / g can be returned in part; pcs and whole packs only whole.
  const wholeReturnOnly = !measured || unit === "pcs";
  // Measured medicine: exact amount (e.g. 12.5 ml). Otherwise whole + quarter
  // fractions, and returns of whole-unit items are whole only.
  const amount = measured
    ? Math.round((parseFloat(form.exact) || 0) * 100) / 100
    : (parseInt(form.whole || 0, 10) || 0) + (isReturn ? 0 : Number(form.frac || 0));
  const remaining = selectedStock ? Number(selectedStock.remaining) : 0;
  const overStock = form.item && amount > remaining + 0.001;
  const badWhole = measured && isReturn && wholeReturnOnly && amount % 1 !== 0;
  const unitByItem = Object.fromEntries(stock.map((s) => [s[itemKey], s.unit]));

  const setMode = (mode) => setForm((f) => ({ ...f, mode, frac: mode === "return" ? 0 : f.frac }));
  const setItem = (item) => setForm((f) => ({ ...f, item, whole: "", frac: 0, exact: "" }));

  const handleAdd = async () => {
    if (!form.item) return toast.error("Pick an item.");
    if (amount <= 0) return toast.error(`Enter an amount ${isReturn ? "to return" : "used"}.`);
    if (amount > remaining + 0.001) return toast.error(`Only ${fmtAmt(remaining, unit)} left in stock.`);
    if (badWhole) return toast.error("Pieces can only be returned whole.");
    setSaving(true);
    try {
      await api.create({
        date: form.date,
        batchId: parseInt(batchId, 10),
        [api.payloadKey]: form.item,
        kind: form.mode,
        quantity: amount,
        notes: form.notes || null,
      });
      toast.success(isReturn ? "Return recorded." : "Usage recorded.");
      setForm((f) => ({ ...f, whole: "", frac: 0, exact: "", notes: "" }));
      load();
    } catch (e) {
      toast.error(e?.message || "Failed to record.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.remove(id);
      load();
    } catch {
      toast.error("Failed to delete record.");
    }
  };

  if (loading) {
    return (
      <div className="text-center py-16">
        <Loader2 className="animate-spin mx-auto text-green-600" size={28} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Remaining stock cards */}
      <div>
        <h3 className="text-xs font-black text-gray-500 uppercase tracking-wider mb-2 flex items-center gap-2">
          <Boxes size={14} className="text-gray-400" /> Remaining Stock
        </h3>
        {stock.length === 0 ? (
          <div className="bg-white rounded-xl border border-dashed border-gray-300 p-6 text-center text-sm text-gray-400 font-bold">
            No purchases yet — record {isFeed ? "feed" : "medicine"} purchases first.
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
            {stock.map((s) => {
              const rem = Number(s.remaining);
              const low = rem <= 0;
              const u = s.unit;
              return (
                <div
                  key={s[itemKey]}
                  className={`rounded-xl border p-3 shadow-sm ${low ? "bg-red-50 border-red-200" : "bg-white border-gray-200"}`}
                >
                  <p className="text-[11px] font-bold text-gray-500 truncate" title={s[itemKey]}>{s[itemKey]}</p>
                  <p className={`text-xl font-black ${low ? "text-red-600" : "text-gray-900"}`}>{fmtAmt(rem, u)}</p>
                  {isMeasured(u) && s.remaining_packs != null && (
                    <p className="text-[10px] font-bold text-green-700">
                      ≈ {num(s.remaining_packs)} × {num(s.pack_size)} {u}
                    </p>
                  )}
                  <p className="text-[10px] text-gray-400 font-bold">
                    used {fmtAmt(s.used, u)}
                    {Number(s.returned) > 0 ? ` · ret ${fmtAmt(s.returned, u)}` : ""} of {fmtAmt(s.purchased, u)}
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add usage / return form */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
        {/* Usage / Return toggle */}
        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-1 mb-3">
          {[
            { k: "usage", label: "Usage" },
            { k: "return", label: "Return" },
          ].map((m) => (
            <button
              key={m.k}
              onClick={() => setMode(m.k)}
              className={`px-3 py-1 rounded-md text-xs font-bold transition-colors ${form.mode === m.k ? (m.k === "return" ? "bg-orange-500 text-white shadow-sm" : "bg-green-600 text-white shadow-sm") : "text-gray-500 hover:text-gray-800"}`}
            >
              {m.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">Date</label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm((f) => ({ ...f, date: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500"
            />
          </div>
          <div className="lg:col-span-2">
            <label className="block text-[11px] font-bold text-gray-600 mb-1">{api.itemLabel}</label>
            <select
              value={form.item}
              onChange={(e) => setItem(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500"
            >
              <option value="">Select…</option>
              {stock.map((s) => (
                <option key={s[itemKey]} value={s[itemKey]} disabled={Number(s.remaining) <= 0}>
                  {s[itemKey]} ({fmtAmt(s.remaining, s.unit)} left)
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">
              Qty {measured &&<span className="text-green-700">({unit})</span>}
              {isReturn && wholeReturnOnly && <span className="text-orange-600"> (whole)</span>}
            </label>
            {measured ? (
              <div className="relative">
                <input
                  type="number"
                  min="0"
                  step={isReturn && wholeReturnOnly ? "1" : "any"}
                  placeholder={unit === "pcs" ? "e.g. 2" : "e.g. 12.5"}
                  value={form.exact}
                  onChange={(e) => setForm((f) => ({ ...f, exact: e.target.value }))}
                  className="w-full pl-3 pr-10 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500"
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">{unit}</span>
              </div>
            ) : (
            <div className="flex gap-1">
              <input
                type="number"
                min="0"
                step="1"
                placeholder="0"
                value={form.whole}
                onChange={(e) => setForm((f) => ({ ...f, whole: e.target.value }))}
                className="w-14 px-2 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500 text-center"
              />
              {!isReturn && (
                <select
                  value={form.frac}
                  onChange={(e) => setForm((f) => ({ ...f, frac: Number(e.target.value) }))}
                  className="flex-1 px-2 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500"
                >
                  {FRACTIONS.map((fr) => (
                    <option key={fr.value} value={fr.value}>{fr.label}</option>
                  ))}
                </select>
              )}
            </div>
            )}
          </div>
          <div>
            <label className="block text-[11px] font-bold text-gray-600 mb-1">Notes</label>
            <input
              type="text"
              value={form.notes}
              placeholder="optional"
              onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500"
            />
          </div>
        </div>
        <div className="flex items-center justify-between mt-3">
          <p className={`text-[11px] font-bold ${overStock || badWhole ? "text-red-600" : "text-gray-400"}`}>
            {form.item
              ? overStock
                ? `Only ${fmtAmt(remaining, unit)} left in stock`
                : badWhole
                  ? "Pieces can only be returned whole"
                  : `${isReturn ? "Returning" : "Using"} ${fmtAmt(amount, unit)} · ${fmtAmt(remaining, unit)} in stock` +
                    (measured && amount > 0 ? ` → ${fmtAmt(remaining - amount, unit)} left after` : "")
              : "Pick an item to see stock"}
          </p>
          <button
            onClick={handleAdd}
            disabled={saving || overStock || badWhole || !form.item || amount <= 0}
            className={`flex items-center gap-1.5 px-4 py-2 text-white rounded-lg text-sm font-black shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${isReturn ? "bg-orange-500 hover:bg-orange-600" : "bg-green-600 hover:bg-green-700"}`}
          >
            {saving ? <Loader2 size={14} className="animate-spin" /> : isReturn ? <Undo2 size={14} /> : <Plus size={14} />}
            {isReturn ? "Record Return" : "Record"}
          </button>
        </div>
      </div>

      {/* Usage / return log */}
      <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-gray-100 bg-gray-50/50">
          <h3 className="font-bold text-gray-800 text-sm">Usage &amp; Return Log</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm whitespace-nowrap">
            <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
              <tr>
                <th className="p-4 text-left">Date</th>
                <th className="p-4 text-left">{api.itemLabel}</th>
                <th className="p-4 text-left">Type</th>
                <th className="p-4 text-right">Qty</th>
                <th className="p-4 text-left">Notes</th>
                <th className="p-4 text-right"></th>
              </tr>
            </thead>
            <tbody>
              {usage.length === 0 ? (
                <tr><td colSpan={6} className="p-8 text-center text-gray-400 font-bold">Nothing recorded yet.</td></tr>
              ) : (
                usage.map((u) => {
                  const ret = u.kind === "return";
                  return (
                    <tr key={u.id} className="border-t border-gray-50 hover:bg-gray-50/50">
                      <td className="p-4 font-bold text-gray-900">
                        {u.date}
                        {u.day_count != null && (
                          <span className="block text-[10px] font-bold text-amber-600 mt-0.5">Day {u.day_count}</span>
                        )}
                      </td>
                      <td className="p-4 font-bold text-gray-700">{u[itemKey]}</td>
                      <td className="p-4">
                        <span className={`px-2 py-0.5 rounded text-[10px] font-black uppercase tracking-wider border ${ret ? "bg-orange-50 text-orange-700 border-orange-200" : "bg-green-50 text-green-700 border-green-200"}`}>
                          {ret ? "Return" : "Usage"}
                        </span>
                      </td>
                      <td className={`p-4 text-right font-black ${ret ? "text-orange-700" : "text-gray-900"}`}>{fmtAmt(u.quantity, unitByItem[u[itemKey]])}</td>
                      <td className="p-4 text-gray-500">{u.notes || "—"}</td>
                      <td className="p-4 text-right">
                        <button
                          onClick={() => handleDelete(u.id)}
                          className="text-gray-300 hover:text-red-600 transition-colors"
                          title="Delete"
                        >
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
