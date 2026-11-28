import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Sprout, CalendarClock, Plus, Loader2, Check, X, Trash2, Pencil,
  MapPin, Boxes, ShoppingCart, Info, CircleDollarSign
} from 'lucide-react';
import {
  getFertilizers, getFertilizerDue, createFertilizer, updateFertilizer, deleteFertilizer,
  getFertilizerStock, getFertilizerPurchases, createFertilizerPurchase,
  updateFertilizerPurchase, deleteFertilizerPurchase
} from '../services/api';
import { useToast } from '../components/ToastProvider';

const fmt = (n) => Number(n || 0).toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const num = (n) => Number(n || 0).toLocaleString('en-LK', { maximumFractionDigits: 2 });
const today = () => new Date().toISOString().split('T')[0];

const UNITS = ['bags', 'kg', 'litres'];
const FRACTIONS = [
  { label: '0', value: 0 },
  { label: '¼', value: 0.25 },
  { label: '½', value: 0.5 },
  { label: '¾', value: 0.75 },
];
const FRAC_LABEL = { 0.25: '¼', 0.5: '½', 0.75: '¾' };

// Bags read as whole + quarter ("2¾"); kg / litres as plain decimals.
const fmtQty = (n, unit) => {
  const v = Number(n || 0);
  if (unit === 'bags') {
    const whole = Math.floor(v + 1e-4);
    const frac = Math.round((v - whole) * 100) / 100;
    if (frac === 0) return String(whole);
    if (FRAC_LABEL[frac]) return whole ? `${whole}${FRAC_LABEL[frac]}` : FRAC_LABEL[frac];
  }
  return num(v);
};
const unitWord = (unit, n) => {
  const one = Number(n) > 0 && Number(n) <= 1;
  if (unit === 'bags') return one ? 'bag' : 'bags';
  if (unit === 'litres') return one ? 'litre' : 'litres';
  return unit || 'units';
};
const qtyWithUnit = (n, unit) => `${fmtQty(n, unit)} ${unitWord(unit, n)}`;
const perUnit = (unit) => (unit === 'bags' ? 'bag' : unit === 'litres' ? 'litre' : unit || 'unit');

const fieldCls = 'px-3 py-2 border border-gray-200 rounded-lg text-sm font-bold bg-white outline-none focus:border-green-500 disabled:bg-gray-50 disabled:text-gray-500';
const inputCls = `w-full ${fieldCls}`;
const labelCls = 'block text-[11px] font-bold text-gray-600 mb-1';

const FARM_STYLE = {
  MR1: 'bg-green-100 text-green-700',
  MR2: 'bg-purple-100 text-purple-700',
  Both: 'bg-blue-100 text-blue-700',
};

function FarmBadge({ farm }) {
  return (
    <span className={`px-2 py-1 rounded text-[10px] font-bold tracking-wide inline-flex items-center gap-1 ${FARM_STYLE[farm] || 'bg-gray-100 text-gray-600'}`}>
      <MapPin size={10} /> {farm === 'Both' ? 'MR1 + MR2' : farm}
    </span>
  );
}

// Bags: whole number + ¼ / ½ / ¾. Other units: exact decimal.
function QtyInput({ unit, value, onChange, disabled }) {
  if (unit !== 'bags') {
    return (
      <div className="relative">
        <input
          type="number" min="0" step="any" placeholder="e.g. 12.5"
          value={value} onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} pr-14`} disabled={disabled}
        />
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">{unit}</span>
      </div>
    );
  }
  const q = parseFloat(value) || 0;
  const whole = Math.floor(q + 1e-4);
  const frac = Math.round((q - whole) * 100) / 100;
  // An older record with an odd fraction keeps it selectable instead of silently rounding.
  const options = FRACTIONS.some((f) => f.value === frac)
    ? FRACTIONS
    : [...FRACTIONS, { label: `+${num(frac)}`, value: frac }];
  const set = (w, f) => {
    const total = (parseInt(w, 10) || 0) + f;
    onChange(total > 0 ? String(total) : '');
  };
  return (
    <div className="flex gap-1 items-center">
      <input
        type="number" min="0" step="1" placeholder="0"
        value={value === '' ? '' : String(whole)}
        onChange={(e) => set(e.target.value, frac)}
        className={`${fieldCls} w-16 text-center`} disabled={disabled}
      />
      <select
        value={frac} onChange={(e) => set(String(whole), Number(e.target.value))}
        className={`${fieldCls} flex-1 min-w-0`} disabled={disabled}
      >
        {options.map((f) => <option key={f.value} value={f.value}>{f.label}</option>)}
      </select>
      <span className="text-xs font-bold text-gray-400 pl-1">bags</span>
    </div>
  );
}

const emptyUsage = (farm = 'MR1', name = '') => ({
  date: today(), farm, fertilizerName: name, quantity: '', treesApplied: '', laborCost: '', notes: '',
});
const emptyPurchase = (name = '') => ({
  date: today(), farm: 'Both', fertilizerName: name, unit: 'bags', quantity: '', unitCost: '', supplier: '', notes: '',
});

const TABS = [
  { k: 'Stock', label: 'Stock', icon: Boxes },
  { k: 'Usage', label: 'Usage', icon: Sprout },
  { k: 'Purchases', label: 'Purchases', icon: ShoppingCart },
  { k: 'Due', label: 'Upcoming / Due', icon: CalendarClock },
];

export default function FertilizerManagement() {
  const toast = useToast();
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: Math.max(thisYear - 2025 + 1, 1) }, (_, i) => String(thisYear - i));

  const [activeTab, setActiveTab] = useState('Stock');
  const [usageFarm, setUsageFarm] = useState('All');
  const [selectedYear, setSelectedYear] = useState(String(thisYear));

  const [stock, setStock] = useState([]);
  const [usage, setUsage] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [dueData, setDueData] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const reload = () => setReloadKey((k) => k + 1);

  const [isSaving, setIsSaving] = useState(false);
  const [useForm, setUseForm] = useState(null); // null = closed; has `id` when editing
  const [buyForm, setBuyForm] = useState(null);
  const useFormRef = useRef(null);
  const buyFormRef = useRef(null);

  // Everything is small, so load it together; saves re-price other rows anyway.
  useEffect(() => {
    let cancelled = false;
    Promise.all([
      getFertilizerStock().catch(() => []),
      getFertilizers('All', selectedYear).catch(() => []),
      getFertilizerPurchases(selectedYear).catch(() => []),
      getFertilizerDue().catch(() => []),
    ]).then(([s, u, p, d]) => {
      if (cancelled) return;
      setStock(Array.isArray(s) ? s : []);
      setUsage(Array.isArray(u) ? u : []);
      setPurchases(Array.isArray(p) ? p : []);
      setDueData(Array.isArray(d) ? d : []);
      setLoaded(true);
    });
    return () => { cancelled = true; };
  }, [selectedYear, reloadKey]);

  const stockByName = useMemo(
    () => Object.fromEntries(stock.map((s) => [s.fertilizer_name.toLowerCase(), s])),
    [stock]
  );
  const findStock = (name) => stockByName[(name || '').trim().toLowerCase()];

  // ── per-farm cost (what the summaries charge each farm) ──
  const farmCost = (farm) => usage.filter((u) => u.farm === farm).reduce((a, u) => a + Number(u.total_cost || 0), 0);
  const farmApps = (farm) => usage.filter((u) => u.farm === farm).length;
  const visibleUsage = usageFarm === 'All' ? usage : usage.filter((u) => u.farm === usageFarm);
  const usageTotals = visibleUsage.reduce(
    (t, u) => ({
      material: t.material + Number(u.material_cost || 0),
      labor: t.labor + Number(u.labor_cost || 0),
      total: t.total + Number(u.total_cost || 0),
    }),
    { material: 0, labor: 0, total: 0 }
  );
  const purchaseTotal = purchases.reduce((a, p) => a + Number(p.total_cost || 0), 0);

  const scrollTo = (ref) => requestAnimationFrame(() => ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' }));

  // ── usage form ──
  const useStock = useForm ? findStock(useForm.fertilizerName) : null;
  const useUnit = useStock?.unit || 'bags';
  const useQty = useForm ? Math.round((parseFloat(useForm.quantity) || 0) * 100) / 100 : 0;
  const editingUse = useForm?.id ? usage.find((u) => u.id === useForm.id) : null;
  // When editing, this record's own quantity goes back into the pool.
  const useAvailable = useStock
    ? Number(useStock.remaining) +
      (editingUse && editingUse.fertilizer_name.toLowerCase() === useStock.fertilizer_name.toLowerCase()
        ? Number(editingUse.quantity) : 0)
    : 0;
  const useOver = !!useStock && useQty > useAvailable + 0.001;
  const useEstimate = useQty * Number(useStock?.avg_cost || 0) + (parseFloat(useForm?.laborCost) || 0);

  const openUsage = (name = '') => {
    setActiveTab('Usage');
    setUseForm(emptyUsage(usageFarm === 'All' ? 'MR1' : usageFarm, name));
    scrollTo(useFormRef);
  };

  const editUsage = (u) => {
    setUseForm({
      id: u.id,
      date: u.date,
      farm: u.farm,
      fertilizerName: u.fertilizer_name,
      quantity: String(Number(u.quantity)),
      treesApplied: u.trees_applied ?? '',
      laborCost: Number(u.labor_cost) ? String(Number(u.labor_cost)) : '',
      notes: u.notes ?? '',
    });
    scrollTo(useFormRef);
  };

  const saveUsage = async () => {
    const f = useForm;
    if (!f.fertilizerName) return toast.error('Pick a fertilizer.');
    if (!(useQty > 0)) return toast.error('Enter the quantity used.');
    if (useOver) return toast.error(`Only ${qtyWithUnit(useAvailable, useUnit)} of "${f.fertilizerName}" left in stock.`);
    setIsSaving(true);
    try {
      const payload = {
        date: f.date,
        farm: f.farm,
        fertilizerName: useStock?.fertilizer_name || f.fertilizerName,
        quantity: useQty,
        treesApplied: f.treesApplied ? parseInt(f.treesApplied, 10) : null,
        laborCost: parseFloat(f.laborCost) || 0,
        notes: f.notes?.trim() || null,
      };
      if (f.id) await updateFertilizer(f.id, payload);
      else await createFertilizer(payload);
      toast.success(f.id ? 'Usage updated.' : 'Usage recorded.');
      setUseForm(null);
      reload();
    } catch (e) {
      toast.error(e?.message || 'Failed to save usage.');
    } finally {
      setIsSaving(false);
    }
  };

  const deleteUsage = async (u) => {
    if (!window.confirm(`Delete this usage? ${qtyWithUnit(u.quantity, u.unit)} of ${u.fertilizer_name} goes back into stock.`)) return;
    try {
      await deleteFertilizer(u.id);
      if (useForm?.id === u.id) setUseForm(null);
      toast.success('Usage deleted.');
      reload();
    } catch (e) {
      toast.error(e?.message || 'Delete failed.');
    }
  };

  // ── purchase form ──
  const buyExisting = buyForm ? findStock(buyForm.fertilizerName) : null;
  const editingBuy = buyForm?.id ? purchases.find((p) => p.id === buyForm.id) : null;
  const buySameName = !!(editingBuy && buyExisting &&
    editingBuy.fertilizer_name.toLowerCase() === buyExisting.fertilizer_name.toLowerCase());
  // A known fertilizer keeps its unit. Only editing one of its purchases may
  // change it, and that changes the unit for all of its purchases.
  const buyUnitLocked = !!buyExisting && !buySameName;
  const buyUnit = buyUnitLocked ? buyExisting.unit : buyForm?.unit;
  const buyUnitChanging = buySameName && buyForm.unit !== buyExisting.unit;
  const buyTotal = (parseFloat(buyForm?.quantity) || 0) * (parseFloat(buyForm?.unitCost) || 0);

  const openPurchase = (name = '') => {
    setActiveTab('Purchases');
    const f = emptyPurchase(name);
    const s = findStock(name);
    if (s) f.unit = s.unit;
    setBuyForm(f);
    scrollTo(buyFormRef);
  };

  const editPurchase = (p) => {
    setBuyForm({
      id: p.id,
      date: p.date,
      farm: p.farm,
      fertilizerName: p.fertilizer_name,
      unit: p.unit,
      quantity: String(Number(p.quantity)),
      unitCost: String(Number(p.unit_cost)),
      supplier: p.supplier ?? '',
      notes: p.notes ?? '',
    });
    scrollTo(buyFormRef);
  };

  const savePurchase = async () => {
    const f = buyForm;
    const name = f.fertilizerName.trim();
    const qty = parseFloat(f.quantity);
    const cost = parseFloat(f.unitCost);
    if (!name) return toast.error('Enter the fertilizer name.');
    if (!(qty > 0)) return toast.error('Enter the quantity bought.');
    if (f.unitCost === '' || !(cost >= 0)) return toast.error(`Enter the cost per ${perUnit(buyUnit)}.`);
    if (buyUnitChanging && !window.confirm(
      `Change "${buyExisting.fertilizer_name}" from ${buyExisting.unit} to ${f.unit}? ` +
      'This changes the unit on every purchase of it (quantities stay the same).'
    )) return;
    setIsSaving(true);
    try {
      const payload = {
        date: f.date,
        farm: f.farm,
        // Re-use the existing spelling so "urea" and "Urea" stay one stock line.
        fertilizerName: buyExisting && !buySameName ? buyExisting.fertilizer_name : name,
        unit: buyUnit,
        quantity: qty,
        unitCost: cost,
        supplier: f.supplier?.trim() || null,
        notes: f.notes?.trim() || null,
      };
      if (f.id) await updateFertilizerPurchase(f.id, payload);
      else await createFertilizerPurchase(payload);
      toast.success(f.id ? 'Purchase updated.' : 'Purchase recorded.');
      setBuyForm(null);
      reload();
    } catch (e) {
      toast.error(e?.message || 'Failed to save purchase.');
    } finally {
      setIsSaving(false);
    }
  };

  const deletePurchase = async (p) => {
    if (!window.confirm(`Delete this purchase of ${qtyWithUnit(p.quantity, p.unit)} ${p.fertilizer_name}?`)) return;
    try {
      await deleteFertilizerPurchase(p.id);
      if (buyForm?.id === p.id) setBuyForm(null);
      toast.success('Purchase deleted.');
      reload();
    } catch (e) {
      toast.error(e?.message || 'Delete failed.');
    }
  };

  const farmCostCards = (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {['MR1', 'MR2'].map((farm) => (
        <div key={farm} className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
          <div>
            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{farm} charged · {selectedYear}</p>
            <h3 className={`text-xl font-black ${farm === 'MR1' ? 'text-green-700' : 'text-purple-700'}`}>Rs. {fmt(farmCost(farm))}</h3>
            <p className="text-[11px] font-bold text-gray-400 mt-0.5">
              {farmApps(farm)} application{farmApps(farm) !== 1 ? 's' : ''} · fertilizer used + labour
            </p>
          </div>
          <CircleDollarSign size={28} className={farm === 'MR1' ? 'text-green-200' : 'text-purple-200'} />
        </div>
      ))}
    </div>
  );

  const formActions = (onCancel, onSave, saveLabel, disabled) => (
    <div className="flex justify-end gap-2">
      <button onClick={onCancel} disabled={isSaving} className="flex items-center gap-1.5 px-4 py-2 bg-gray-100 text-gray-600 rounded-lg text-sm font-bold hover:bg-gray-200">
        <X size={14} /> Cancel
      </button>
      <button
        onClick={onSave} disabled={isSaving || disabled}
        className="flex items-center gap-1.5 px-4 py-2 bg-green-600 text-white rounded-lg text-sm font-black shadow-sm hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {isSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} {saveLabel}
      </button>
    </div>
  );

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto font-['Nunito']">

      {/* ── HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-8 gap-4">
        <div>
          <h1 className="text-2xl font-black text-gray-900 flex items-center gap-3 mb-1">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-green-600 to-emerald-700 flex items-center justify-center shadow-lg shadow-green-600/20">
              <Sprout size={20} className="text-white" />
            </div>
            Fertilizer Operations
          </h1>
          <p className="text-sm font-medium text-gray-500 sm:pl-[52px]">
            One shared stock for MR1 &amp; MR2 — buy in bulk, record what each farm uses
          </p>
        </div>

        {activeTab !== 'Due' && (
          <div className="flex gap-2">
            {activeTab === 'Usage' && (
              <select
                value={usageFarm} onChange={(e) => setUsageFarm(e.target.value)}
                className="bg-white border border-gray-300 text-gray-700 text-sm font-bold rounded-xl px-4 py-2 outline-none cursor-pointer shadow-sm focus:border-green-500"
              >
                <option value="All">All Farms</option>
                <option value="MR1">MR1 Farm</option>
                <option value="MR2">MR2 Farm</option>
              </select>
            )}
            <select
              value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)}
              className="bg-white border border-gray-300 text-gray-700 text-sm font-bold rounded-xl px-4 py-2 outline-none cursor-pointer shadow-sm focus:border-green-500"
            >
              {years.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
        )}
      </div>

      {/* ── TABS ── */}
      <div className="flex border-b border-gray-200 mb-6 overflow-x-auto">
        {TABS.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.k}
              onClick={() => setActiveTab(t.k)}
              className={`flex items-center gap-2 px-5 py-3 text-sm font-bold border-b-2 whitespace-nowrap transition-all ${
                activeTab === t.k ? 'border-green-600 text-green-700 bg-green-50/50 rounded-t-xl' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              <Icon size={16} /> {t.label}
            </button>
          );
        })}
      </div>

      {!loaded ? (
        <div className="text-center py-20">
          <Loader2 className="animate-spin mx-auto text-green-600 mb-4" size={32} />
          <p className="text-sm font-bold text-gray-500 uppercase tracking-wider">Loading Data...</p>
        </div>
      ) : (
        <>
          {/* ── TAB: STOCK ── */}
          {activeTab === 'Stock' && (
            <div className="space-y-6">
              <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl p-3 text-xs font-bold text-blue-800">
                <Info size={15} className="shrink-0 mt-0.5" />
                <span>
                  Purchases (for MR1, MR2 or both) go into one shared stock. Each farm is charged only for what it
                  uses, at the average purchase price — so the farm summaries stay correct.
                </span>
              </div>

              {farmCostCards}

              <div className="flex justify-between items-center">
                <h3 className="text-xs font-black text-gray-500 uppercase tracking-wider flex items-center gap-2">
                  <Boxes size={14} className="text-gray-400" /> Remaining Stock
                </h3>
                <div className="flex gap-2">
                  <button onClick={() => openPurchase()} className="flex items-center gap-1.5 px-3 py-2 bg-white border border-gray-300 text-gray-700 rounded-lg text-xs font-bold shadow-sm hover:bg-gray-50">
                    <ShoppingCart size={14} /> Record Purchase
                  </button>
                  <button onClick={() => openUsage()} disabled={stock.length === 0} className="flex items-center gap-1.5 px-3 py-2 bg-green-600 text-white rounded-lg text-xs font-bold shadow-sm hover:bg-green-700 disabled:opacity-50">
                    <Plus size={14} /> Record Usage
                  </button>
                </div>
              </div>

              {stock.length === 0 ? (
                <div className="bg-white rounded-xl border border-dashed border-gray-300 p-8 text-center text-sm text-gray-400 font-bold">
                  No fertilizer bought yet — record a purchase first.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                  {stock.map((s) => {
                    const purchased = Number(s.purchased) || 0;
                    const rem = Number(s.remaining);
                    const empty = rem <= 0;
                    const low = !empty && purchased > 0 && rem / purchased < 0.15;
                    const pct = (v) => (purchased > 0 ? Math.min(100, (Number(v) / purchased) * 100) : 0);
                    return (
                      <div
                        key={s.fertilizer_name}
                        className={`rounded-xl border p-4 shadow-sm ${empty ? 'bg-red-50 border-red-200' : low ? 'bg-amber-50/60 border-amber-200' : 'bg-white border-gray-200'}`}
                      >
                        <div className="flex justify-between items-start gap-2">
                          <p className="font-black text-gray-900 truncate" title={s.fertilizer_name}>{s.fertilizer_name}</p>
                          <span className="text-[10px] font-bold text-gray-400 whitespace-nowrap">
                            Rs. {fmt(s.avg_cost)} / {perUnit(s.unit)}
                          </span>
                        </div>
                        <p className={`text-2xl font-black mt-1 ${empty ? 'text-red-600' : low ? 'text-amber-600' : 'text-gray-900'}`}>
                          {fmtQty(rem, s.unit)} <span className="text-sm font-bold text-gray-500">{unitWord(s.unit, rem)} left</span>
                        </p>
                        <p className="text-[11px] font-bold text-gray-400">
                          Stock value Rs. {fmt(Math.max(rem, 0) * Number(s.avg_cost || 0))}
                        </p>

                        <div className="w-full bg-gray-200/70 rounded-full h-2 overflow-hidden flex mt-3" title="Used by MR1 / MR2 / remaining">
                          <div className="h-full bg-green-500" style={{ width: `${pct(s.used_mr1)}%` }} />
                          <div className="h-full bg-purple-500" style={{ width: `${pct(s.used_mr2)}%` }} />
                        </div>
                        <div className="flex justify-between text-[11px] font-bold mt-1.5">
                          <span className="text-green-700">MR1 {fmtQty(s.used_mr1, s.unit)}</span>
                          <span className="text-purple-700">MR2 {fmtQty(s.used_mr2, s.unit)}</span>
                          <span className="text-gray-500">of {qtyWithUnit(purchased, s.unit)}</span>
                        </div>

                        <div className="flex justify-between items-center mt-3 pt-3 border-t border-gray-100">
                          <span className="text-[10px] font-bold text-gray-400">Last bought {s.last_purchase}</span>
                          <div className="flex gap-1.5">
                            <button onClick={() => openPurchase(s.fertilizer_name)} className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-gray-100 text-gray-700 hover:bg-gray-200">Buy</button>
                            <button onClick={() => openUsage(s.fertilizer_name)} disabled={empty} className="px-2.5 py-1 rounded-md text-[11px] font-bold bg-green-600 text-white hover:bg-green-700 disabled:opacity-40">Use</button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ── TAB: USAGE ── */}
          {activeTab === 'Usage' && (
            <div className="space-y-6">
              {farmCostCards}

              {useForm ? (
                <div ref={useFormRef} className={`rounded-xl border shadow-sm p-4 ${useForm.id ? 'bg-blue-50/40 border-blue-200' : 'bg-white border-gray-200'}`}>
                  <h3 className="font-black text-gray-800 text-sm mb-3">{useForm.id ? 'Edit usage' : 'Record usage'}</h3>
                  {stock.length === 0 ? (
                    <p className="text-sm font-bold text-gray-500">
                      Nothing in stock yet.{' '}
                      <button onClick={() => openPurchase()} className="text-green-700 underline">Record a purchase first</button>.
                    </p>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                          <label className={labelCls}>Date</label>
                          <input type="date" value={useForm.date} onChange={(e) => setUseForm({ ...useForm, date: e.target.value })} className={inputCls} disabled={isSaving} />
                        </div>
                        <div>
                          <label className={labelCls}>Used on farm</label>
                          <select value={useForm.farm} onChange={(e) => setUseForm({ ...useForm, farm: e.target.value })} className={inputCls} disabled={isSaving}>
                            <option value="MR1">MR1</option>
                            <option value="MR2">MR2</option>
                          </select>
                        </div>
                        <div className="lg:col-span-2">
                          <label className={labelCls}>Fertilizer</label>
                          <select
                            value={useStock?.fertilizer_name || useForm.fertilizerName}
                            onChange={(e) => setUseForm({ ...useForm, fertilizerName: e.target.value, quantity: '' })}
                            className={inputCls} disabled={isSaving}
                          >
                            <option value="">Select…</option>
                            {stock.map((s) => {
                              const own = editingUse && editingUse.fertilizer_name.toLowerCase() === s.fertilizer_name.toLowerCase();
                              const avail = Number(s.remaining) + (own ? Number(editingUse.quantity) : 0);
                              return (
                                <option key={s.fertilizer_name} value={s.fertilizer_name} disabled={avail <= 0}>
                                  {s.fertilizer_name} — {qtyWithUnit(avail, s.unit)} left
                                </option>
                              );
                            })}
                          </select>
                        </div>
                        <div>
                          <label className={labelCls}>Quantity used</label>
                          <QtyInput unit={useUnit} value={useForm.quantity} onChange={(v) => setUseForm({ ...useForm, quantity: v })} disabled={isSaving || !useStock} />
                        </div>
                        <div>
                          <label className={labelCls}>Trees applied</label>
                          <input type="number" min="0" placeholder="optional" value={useForm.treesApplied} onChange={(e) => setUseForm({ ...useForm, treesApplied: e.target.value })} className={inputCls} disabled={isSaving} />
                        </div>
                        <div>
                          <label className={labelCls}>Labour cost (Rs.)</label>
                          <input type="number" min="0" placeholder="0" value={useForm.laborCost} onChange={(e) => setUseForm({ ...useForm, laborCost: e.target.value })} className={inputCls} disabled={isSaving} />
                        </div>
                        <div>
                          <label className={labelCls}>Notes</label>
                          <input type="text" placeholder="optional" value={useForm.notes} onChange={(e) => setUseForm({ ...useForm, notes: e.target.value })} className={inputCls} disabled={isSaving} />
                        </div>
                      </div>
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4">
                        <p className={`text-xs font-bold ${useOver ? 'text-red-600' : 'text-gray-500'}`}>
                          {!useStock
                            ? 'Pick a fertilizer to see stock'
                            : useOver
                              ? `Only ${qtyWithUnit(useAvailable, useUnit)} left in stock`
                              : <>
                                  {qtyWithUnit(useAvailable, useUnit)} in stock
                                  {useQty > 0 && <> → {qtyWithUnit(useAvailable - useQty, useUnit)} after · charged to {useForm.farm}: <span className="text-gray-900">≈ Rs. {fmt(useEstimate)}</span></>}
                                </>}
                        </p>
                        {formActions(() => setUseForm(null), saveUsage, useForm.id ? 'Update' : 'Record Usage', useOver || !useStock || useQty <= 0)}
                      </div>
                    </>
                  )}
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    onClick={() => openUsage()}
                    className="bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md hover:-translate-y-0.5 transition-transform flex items-center gap-2"
                  >
                    <Plus size={14} /> Record Usage
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50/50 flex justify-between items-center">
                  <h2 className="font-bold text-gray-800">Usage Records</h2>
                  <span className="text-[11px] font-bold text-gray-400 flex items-center gap-1"><Info size={12} /> priced at average purchase cost</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="p-4 text-left">Date</th>
                        <th className="p-4 text-left">Farm</th>
                        <th className="p-4 text-left">Fertilizer</th>
                        <th className="p-4 text-right">Qty Used</th>
                        <th className="p-4 text-right">Trees</th>
                        <th className="p-4 text-right">Material (Rs.)</th>
                        <th className="p-4 text-right">Labour (Rs.)</th>
                        <th className="p-4 text-right">Total (Rs.)</th>
                        <th className="p-4 text-right"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {visibleUsage.length === 0 ? (
                        <tr><td colSpan={9} className="p-6 text-center text-gray-400 font-bold">No usage recorded for this filter.</td></tr>
                      ) : visibleUsage.map((u) => (
                        <tr key={u.id} className={`border-t border-gray-50 hover:bg-gray-50/50 ${useForm?.id === u.id ? 'bg-blue-50/50' : ''}`}>
                          <td className="p-4 font-bold text-gray-900">{u.date}</td>
                          <td className="p-4"><FarmBadge farm={u.farm} /></td>
                          <td className="p-4 font-bold text-gray-800">
                            {u.fertilizer_name}
                            {u.notes && <span className="block text-[10px] font-bold text-gray-400 max-w-[220px] truncate" title={u.notes}>{u.notes}</span>}
                          </td>
                          <td className="p-4 text-right font-black text-gray-900">{qtyWithUnit(u.quantity, u.unit)}</td>
                          <td className="p-4 text-right font-bold text-gray-700">{u.trees_applied || '—'}</td>
                          <td className="p-4 text-right">
                            <p className="font-bold text-gray-800">{fmt(u.material_cost)}</p>
                            <p className="text-[10px] font-bold text-gray-400">@ {fmt(u.unit_cost)} / {perUnit(u.unit)}</p>
                          </td>
                          <td className="p-4 text-right font-bold text-gray-700">{fmt(u.labor_cost)}</td>
                          <td className="p-4 text-right font-black text-green-700">{fmt(u.total_cost)}</td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => editUsage(u)} title="Edit" className="text-gray-400 hover:text-blue-600 transition-colors p-1"><Pencil size={14} /></button>
                              <button onClick={() => deleteUsage(u)} title="Delete" className="text-gray-400 hover:text-red-500 transition-colors p-1"><Trash2 size={14} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {visibleUsage.length > 0 && (
                      <tfoot>
                        <tr className="border-t-2 border-gray-200 bg-gray-50/80">
                          <td className="p-4 font-black text-gray-700 text-xs uppercase tracking-wider" colSpan={5}>
                            Totals {usageFarm !== 'All' && `· ${usageFarm}`}
                          </td>
                          <td className="p-4 text-right font-black text-gray-900">{fmt(usageTotals.material)}</td>
                          <td className="p-4 text-right font-black text-gray-900">{fmt(usageTotals.labor)}</td>
                          <td className="p-4 text-right font-black text-green-700">Rs. {fmt(usageTotals.total)}</td>
                          <td className="p-4"></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB: PURCHASES ── */}
          {activeTab === 'Purchases' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="bg-white border border-gray-200 rounded-xl p-5 shadow-sm flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">Bought · {selectedYear}</p>
                    <h3 className="text-xl font-black text-gray-900">Rs. {fmt(purchaseTotal)}</h3>
                    <p className="text-[11px] font-bold text-gray-400 mt-0.5">{purchases.length} purchase{purchases.length !== 1 ? 's' : ''}</p>
                  </div>
                  <ShoppingCart size={28} className="text-gray-200" />
                </div>
                <div className="flex items-start gap-2 bg-blue-50 border border-blue-100 rounded-xl p-4 text-xs font-bold text-blue-800">
                  <Info size={15} className="shrink-0 mt-0.5" />
                  <span>
                    Buying is not a farm cost by itself — it fills the shared stock. A farm is charged when fertilizer
                    is recorded as used on it.
                  </span>
                </div>
              </div>

              {buyForm ? (
                <div ref={buyFormRef} className={`rounded-xl border shadow-sm p-4 ${buyForm.id ? 'bg-blue-50/40 border-blue-200' : 'bg-white border-gray-200'}`}>
                  <h3 className="font-black text-gray-800 text-sm mb-3">{buyForm.id ? 'Edit purchase' : 'Record purchase'}</h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                    <div>
                      <label className={labelCls}>Date</label>
                      <input type="date" value={buyForm.date} onChange={(e) => setBuyForm({ ...buyForm, date: e.target.value })} className={inputCls} disabled={isSaving} />
                    </div>
                    <div>
                      <label className={labelCls}>Bought for</label>
                      <select value={buyForm.farm} onChange={(e) => setBuyForm({ ...buyForm, farm: e.target.value })} className={inputCls} disabled={isSaving}>
                        <option value="Both">Both farms (MR1 + MR2)</option>
                        <option value="MR1">MR1 only</option>
                        <option value="MR2">MR2 only</option>
                      </select>
                    </div>
                    <div className="lg:col-span-2">
                      <label className={labelCls}>Fertilizer</label>
                      <input
                        type="text" list="fertilizer-names" placeholder="e.g. Muriate of Potash"
                        value={buyForm.fertilizerName}
                        onChange={(e) => setBuyForm({ ...buyForm, fertilizerName: e.target.value })}
                        className={inputCls} disabled={isSaving}
                      />
                      <datalist id="fertilizer-names">
                        {stock.map((s) => <option key={s.fertilizer_name} value={s.fertilizer_name} />)}
                      </datalist>
                    </div>
                    <div>
                      <label className={labelCls}>
                        Unit {buyUnitLocked && <span className="text-gray-400">(set by earlier purchases)</span>}
                      </label>
                      <select
                        value={buyUnit} onChange={(e) => setBuyForm({ ...buyForm, unit: e.target.value })}
                        className={inputCls} disabled={isSaving || buyUnitLocked}
                      >
                        {UNITS.map((u) => <option key={u} value={u}>{u}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className={labelCls}>Quantity bought</label>
                      <div className="relative">
                        <input
                          type="number" min="0" step="any" placeholder="e.g. 10"
                          value={buyForm.quantity} onChange={(e) => setBuyForm({ ...buyForm, quantity: e.target.value })}
                          className={`${inputCls} pr-14`} disabled={isSaving}
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-400">{buyUnit}</span>
                      </div>
                    </div>
                    <div>
                      <label className={labelCls}>Cost per {perUnit(buyUnit)} (Rs.)</label>
                      <input type="number" min="0" placeholder="e.g. 5000" value={buyForm.unitCost} onChange={(e) => setBuyForm({ ...buyForm, unitCost: e.target.value })} className={inputCls} disabled={isSaving} />
                    </div>
                    <div>
                      <label className={labelCls}>Supplier</label>
                      <input type="text" placeholder="optional" value={buyForm.supplier} onChange={(e) => setBuyForm({ ...buyForm, supplier: e.target.value })} className={inputCls} disabled={isSaving} />
                    </div>
                    <div className="sm:col-span-2 lg:col-span-4">
                      <label className={labelCls}>Notes</label>
                      <input type="text" placeholder="optional" value={buyForm.notes} onChange={(e) => setBuyForm({ ...buyForm, notes: e.target.value })} className={inputCls} disabled={isSaving} />
                    </div>
                  </div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mt-4">
                    <p className="text-xs font-bold text-gray-500">
                      {buyUnitChanging
                        ? <span className="text-amber-700">Changing the unit updates every purchase of {buyExisting.fertilizer_name}.</span>
                        : <>Total: <span className="text-gray-900">Rs. {fmt(buyTotal)}</span>
                            {buyExisting && !buySameName && <> · adds to {qtyWithUnit(buyExisting.remaining, buyExisting.unit)} in stock</>}</>}
                    </p>
                    {formActions(() => setBuyForm(null), savePurchase, buyForm.id ? 'Update' : 'Record Purchase', false)}
                  </div>
                </div>
              ) : (
                <div className="flex justify-end">
                  <button
                    onClick={() => openPurchase()}
                    className="bg-gradient-to-r from-green-600 to-green-700 text-white px-4 py-2 rounded-lg text-xs font-bold shadow-md hover:-translate-y-0.5 transition-transform flex items-center gap-2"
                  >
                    <Plus size={14} /> Record Purchase
                  </button>
                </div>
              )}

              <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="p-4 border-b border-gray-100 bg-gray-50/50">
                  <h2 className="font-bold text-gray-800">Purchase Records</h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm whitespace-nowrap">
                    <thead className="bg-gray-50 text-gray-500 font-bold uppercase text-[10px] tracking-wider">
                      <tr>
                        <th className="p-4 text-left">Date</th>
                        <th className="p-4 text-left">For</th>
                        <th className="p-4 text-left">Fertilizer</th>
                        <th className="p-4 text-right">Qty</th>
                        <th className="p-4 text-right">Unit Cost (Rs.)</th>
                        <th className="p-4 text-right">Total (Rs.)</th>
                        <th className="p-4 text-left">Supplier</th>
                        <th className="p-4 text-right"></th>
                      </tr>
                    </thead>
                    <tbody>
                      {purchases.length === 0 ? (
                        <tr><td colSpan={8} className="p-6 text-center text-gray-400 font-bold">No purchases in {selectedYear}.</td></tr>
                      ) : purchases.map((p) => (
                        <tr key={p.id} className={`border-t border-gray-50 hover:bg-gray-50/50 ${buyForm?.id === p.id ? 'bg-blue-50/50' : ''}`}>
                          <td className="p-4 font-bold text-gray-900">{p.date}</td>
                          <td className="p-4"><FarmBadge farm={p.farm} /></td>
                          <td className="p-4 font-bold text-gray-800">
                            {p.fertilizer_name}
                            {p.notes && <span className="block text-[10px] font-bold text-gray-400 max-w-[220px] truncate" title={p.notes}>{p.notes}</span>}
                          </td>
                          <td className="p-4 text-right font-black text-gray-900">{qtyWithUnit(p.quantity, p.unit)}</td>
                          <td className="p-4 text-right font-bold text-gray-700">{fmt(p.unit_cost)} <span className="text-[10px] text-gray-400">/ {perUnit(p.unit)}</span></td>
                          <td className="p-4 text-right font-black text-gray-900">{fmt(p.total_cost)}</td>
                          <td className="p-4 text-gray-500">{p.supplier || '—'}</td>
                          <td className="p-4 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button onClick={() => editPurchase(p)} title="Edit" className="text-gray-400 hover:text-blue-600 transition-colors p-1"><Pencil size={14} /></button>
                              <button onClick={() => deletePurchase(p)} title="Delete" className="text-gray-400 hover:text-red-500 transition-colors p-1"><Trash2 size={14} /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                    {purchases.length > 0 && (
                      <tfoot>
                        <tr className="border-t-2 border-gray-200 bg-gray-50/80">
                          <td className="p-4 font-black text-gray-700 text-xs uppercase tracking-wider" colSpan={5}>Total bought</td>
                          <td className="p-4 text-right font-black text-gray-900">Rs. {fmt(purchaseTotal)}</td>
                          <td className="p-4" colSpan={2}></td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* ── TAB: DUE SCHEDULE ── */}
          {activeTab === 'Due' && (
            <div>
              {dueData.length === 0 ? (
                <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden p-8 text-center">
                  <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-green-100">
                    <Check size={28} className="text-green-600" />
                  </div>
                  <h3 className="text-lg font-black text-gray-900 mb-2">All Caught Up!</h3>
                  <p className="text-sm text-gray-500 font-medium max-w-md mx-auto">
                    There are currently no fertilizer applications due. Your schedule is clear.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                    <CalendarClock className="text-amber-500" /> Fertilizer Schedule
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {dueData.map((item, idx) => {
                      const daysUntil = parseInt(item.days_until_due ?? 0, 10);
                      const daysSince = parseInt(item.days_since_applied ?? 0, 10);
                      const isOverdue = daysUntil < 0;
                      const isDueToday = daysUntil === 0;
                      const isUpcoming = daysUntil > 0;
                      const overdueDays = Math.abs(daysUntil);
                      const appliedDate = item.date;
                      const nextDue = item.next_due_date;
                      const name = item.fertilizerName || item.fertilizer_name || 'Fertilizer';
                      const progressPct = Math.min(100, Math.round((daysSince / 100) * 100));

                      const borderColor = isOverdue ? 'border-red-200' : isDueToday ? 'border-amber-300' : 'border-green-200';
                      const bgColor = isOverdue ? 'bg-red-50/60' : isDueToday ? 'bg-amber-50/60' : 'bg-green-50/40';

                      return (
                        <div key={idx} className={`border ${borderColor} ${bgColor} rounded-xl p-5 shadow-sm`}>
                          <div className="flex justify-between items-start mb-3">
                            <div>
                              <h4 className="font-black text-lg text-gray-900">{name}</h4>
                              <p className="text-sm text-gray-600 flex items-center gap-1 font-bold mt-0.5">
                                <MapPin size={13} className="text-gray-400" /> {item.farm}
                              </p>
                            </div>
                            {isOverdue && (
                              <span className="bg-red-100 text-red-700 text-[10px] font-black uppercase px-2.5 py-1 rounded-lg border border-red-200">
                                {overdueDays}d Overdue
                              </span>
                            )}
                            {isDueToday && (
                              <span className="bg-amber-200 text-amber-800 text-[10px] font-black uppercase px-2.5 py-1 rounded-lg">
                                Due Today
                              </span>
                            )}
                            {isUpcoming && (
                              <span className="bg-green-100 text-green-700 text-[10px] font-black uppercase px-2.5 py-1 rounded-lg border border-green-200">
                                {daysUntil}d Left
                              </span>
                            )}
                          </div>

                          <div className="grid grid-cols-3 gap-3 mb-4">
                            <div className="bg-white/70 border border-gray-100 rounded-lg p-2.5 text-center">
                              <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-0.5">Last Applied</span>
                              <span className="block text-sm font-black text-gray-800">{appliedDate}</span>
                            </div>
                            <div className="bg-white/70 border border-gray-100 rounded-lg p-2.5 text-center">
                              <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-0.5">Days Ago</span>
                              <span className={`block text-xl font-black ${isOverdue ? 'text-red-600' : 'text-gray-800'}`}>{daysSince}</span>
                            </div>
                            <div className="bg-white/70 border border-gray-100 rounded-lg p-2.5 text-center">
                              <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-0.5">Next Due</span>
                              <span className="block text-sm font-black text-gray-800">{nextDue}</span>
                            </div>
                          </div>

                          <div>
                            <div className="flex justify-between items-center mb-1.5">
                              <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Cycle Progress (100 days)</span>
                              <span className={`text-xs font-black ${isOverdue ? 'text-red-600' : 'text-green-700'}`}>{progressPct}%</span>
                            </div>
                            <div className="w-full bg-gray-200/60 rounded-full h-2.5 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${isOverdue ? 'bg-red-500' : progressPct > 80 ? 'bg-amber-500' : 'bg-green-500'}`}
                                style={{ width: `${Math.min(progressPct, 100)}%` }}
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
