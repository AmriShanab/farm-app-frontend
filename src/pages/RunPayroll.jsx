import { useEffect, useMemo, useState } from "react";
import {
  Calculator,
  Search,
  SlidersHorizontal,
  Wallet,
  Banknote,
  FileCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Plus,
  Edit2,
  X,
  CalendarDays,
  Download,
  RotateCcw,
} from "lucide-react";
import { useToast } from "../components/ToastProvider";
import SignaturePad from "../components/SignaturePad";
// import DateRangePicker from "../components/DateRangePicker";
import BatchPayrollPanel from "../components/BatchPayrollPanel";
import {
  createManagerSalary,
  finalizePayroll,
  getEmployees,
  getFinalizedEmployees,
  getManagerSalaries,
  getPayrollHistory,
  getPayrollPreview,
  getPayrollRunDetails,
  savePayslipSignature,
  undoPayrollPayment,
  updateManagerSalary,
} from "../services/api";

const fmt = (n) =>
  Number(n || 0).toLocaleString("en-LK", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const toNumber = (value) => Number(value ?? 0) || 0;

const normalizeManagerSalaryRow = (row) => ({
  id: String(row.id ?? crypto.randomUUID()),
  empId: String(row.empId ?? ""),
  employeeName: row.employeeName ?? "",
  month: toNumber(row.month),
  year: toNumber(row.year),
  amount: toNumber(row.amount),
  chequeNo: row.chequeNo ?? "",
  chequeDate: row.chequeDate ?? "",
  createdAt: row.createdAt ?? "",
});

const monthLabel = (month) =>
  new Date(2000, month - 1, 1).toLocaleString("en-US", { month: "long" });

const managerSalaryToForm = (row, fallbackYear) => ({
  empId: row?.empId ?? "",
  month: row?.month ?? Number(new Date().getMonth() + 1),
  year: row?.year ?? Number(fallbackYear),
  amount: row?.amount ?? "",
  chequeNo: row?.chequeNo ?? "",
  chequeDate: row?.chequeDate ?? "",
});

// Format a Date in LOCAL time (avoids toISOString's UTC shift that moved
// dates back a day in timezones ahead of UTC, e.g. IST +5:30).
const localISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const getSalaryWeek = () => {
  const today = new Date();
  const day = today.getDay();

  let friday = new Date(today);
  let thursday = new Date(today);

  if (day >= 5) {
    friday.setDate(today.getDate() - (day - 5));
    thursday.setDate(friday.getDate() + 6);
  } else {
    friday.setDate(today.getDate() - (day + 2));
    thursday = new Date(friday);
    thursday.setDate(friday.getDate() + 6);
  }

  return {
    startDate: localISO(friday),
    endDate: localISO(thursday),
  };
};

export default function RunPayroll() {
  const salaryWeek = getSalaryWeek();
  const [payrollData, setPayrollData] = useState([]);
  const [historyRows, setHistoryRows] = useState([]);
  const [search, setSearch] = useState("");

  const [finalizedMap, setFinalizedMap] = useState({});
  const [individualSaving, setIndividualSaving] = useState({});
  // Bumped after an undo so the preview + settled flags reload.
  const [reloadKey, setReloadKey] = useState(0);

  const [breakdownEmp, setBreakdownEmp] = useState(null);
  const [sigSaving, setSigSaving] = useState(false);
  const [historicalRun, setHistoricalRun] = useState(null);
  const [finalizeEmp, setFinalizeEmp] = useState(null);
  // Per-advance recovery selection for the finalize dialog:
  // { [advanceId]: { included: bool, amount: number } }
  const [advanceAlloc, setAdvanceAlloc] = useState({});

  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [startDate, setStartDate] = useState(salaryWeek.startDate);
  const [endDate, setEndDate] = useState(salaryWeek.endDate);
  const [payFrequency, setPayFrequency] = useState("weekly");

  const [managerYear, setManagerYear] = useState("2026");
  const [managerSalaries, setManagerSalaries] = useState([]);
  const [managerEmployees, setManagerEmployees] = useState([]);
  const [managerError, setManagerError] = useState(null);
  const [isManagerModalOpen, setIsManagerModalOpen] = useState(false);
  const [managerEdit, setManagerEdit] = useState(null);
  const [managerRow, setManagerRow] = useState(
    managerSalaryToForm(null, "2026"),
  );
  const [isManagerSaving, setIsManagerSaving] = useState(false);
  const toast = useToast();

  const handleSaveSignature = async (dataUrl) => {
    if (!breakdownEmp?.itemId) return;
    setSigSaving(true);
    try {
      await savePayslipSignature(breakdownEmp.itemId, dataUrl);
      setBreakdownEmp((prev) => ({ ...prev, signature: dataUrl }));
      toast.success("Signature saved.");
    } catch (e) {
      toast.error(e.message || "Failed to save signature.");
    } finally {
      setSigSaving(false);
    }
  };

  // Render the payslip (incl. signature) into a print window so the user can
  // "Save as PDF" — no external library needed.
  const exportSlipPdf = (emp) => {
    if (!emp) return;
    const money = (n) =>
      "Rs. " +
      Number(n || 0).toLocaleString("en-IN", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
    const period = `${emp.periodStart || startDate} → ${emp.periodEnd || endDate}`;
    const sub = `${emp.role ? emp.role + " · " : ""}${emp.farm || emp.homeFarm || ""}`;

    const advRows = (emp.advanceDetails || [])
      .map((adv) => {
        const ded = Number(adv.amount || 0);
        const orig = Number(adv.originalAmount || 0);
        const partial = orig > 0 && ded + 0.01 < orig;
        return `<tr>
          <td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;font-size:12px">
            <span style="background:#f3f4f6;padding:2px 8px;border-radius:4px;font-weight:bold;color:#4b5563">${adv.date}</span>
            ${partial ? '<span style="background:#eff6ff;border:1px solid #dbeafe;color:#1d4ed8;padding:1px 5px;border-radius:3px;font-size:10px;font-weight:800;text-transform:uppercase;margin-left:6px">Partial</span>' : ""}
          </td>
          <td style="padding:6px 8px;border-bottom:1px solid #f3f4f6;font-size:12px;text-align:right;font-weight:bold;color:#dc2626">
            −${money(ded)}
            ${orig > 0 ? `<div style="font-size:10px;color:#9ca3af;font-weight:600">of ${money(orig)} advance</div>` : ""}
          </td>
        </tr>`;
      })
      .join("");

    const win = window.open("", "_blank", "width=780,height=960");
    if (!win) {
      toast.error("Allow pop-ups to export the payslip PDF.");
      return;
    }
    win.document.write(`<!doctype html><html><head><meta charset="utf-8" />
      <title>Payslip - ${emp.name}</title>
      <style>
        *{font-family:Arial,Helvetica,sans-serif;box-sizing:border-box;margin:0;padding:0}
        body{padding:28px;color:#111827;font-size:13px}
        .head{border-bottom:2px solid #166534;padding-bottom:10px;margin-bottom:16px}
        .head h1{font-size:18px;margin-bottom:3px}
        .muted{color:#6b7280;font-size:11px;text-transform:uppercase;letter-spacing:.04em;font-weight:bold;margin-top:2px}
        .grid{display:grid;grid-template-columns:1fr 1fr;gap:14px}
        .card{border:1px solid #e5e7eb;border-radius:10px;overflow:hidden}
        .card-hd{background:#f9fafb;border-bottom:1px solid #f3f4f6;padding:7px 12px;font-size:10px;font-weight:800;text-transform:uppercase;letter-spacing:.06em;color:#4b5563;display:flex;justify-content:space-between}
        .card-bd{padding:10px 12px}
        .split{display:grid;grid-template-columns:1fr 1fr;text-align:center}
        .split>div+div{border-left:1px solid #f3f4f6}
        .tri{display:grid;grid-template-columns:1fr 1fr 1fr;text-align:center}
        .tri>div+div{border-left:1px solid #f3f4f6}
        .big{font-size:18px;font-weight:900;display:block}
        .lbl{font-size:9px;font-weight:700;text-transform:uppercase;color:#9ca3af;letter-spacing:.04em}
        .sub{font-size:9px;font-weight:700;color:#6b7280;margin-top:1px}
        .row{display:flex;justify-content:space-between;align-items:center;padding:4px 0;font-size:13px}
        .row .k{font-weight:700;color:#6b7280} .row .v{font-weight:700;color:#111827}
        .row .v.red{color:#dc2626}
        .net-row{border-top:1px dashed #e5e7eb;padding-top:8px;margin-top:4px}
        .net-lbl{font-size:10px;font-weight:900;text-transform:uppercase;letter-spacing:.06em;color:#14532d}
        .net-val{font-size:22px;font-weight:900;color:#15803d}
        .full{grid-column:span 2}
        .sig{margin-top:24px}
        .sig img{max-height:80px;display:block}
        .sig .line{border-bottom:1px solid #9ca3af;width:200px;margin-top:4px}
        .sig .slbl{margin-top:4px;font-size:10px;color:#6b7280;font-weight:700;text-transform:uppercase;letter-spacing:.04em}
        @media print{body{padding:14px} .card{break-inside:avoid}}
      </style></head><body>
      <div class="head">
        <h1>Payslip — ${emp.name}</h1>
        <div class="muted">${sub}</div>
        <div class="muted">Pay period: ${period}${emp.paidOn ? " · Paid on " + String(emp.paidOn).slice(0, 10) : ""}</div>
      </div>
      <div class="grid">
        <div class="card">
          <div class="card-hd">Salary & Wage Composition</div>
          <div class="card-bd tri">
            <div>
              <span class="big" style="color:#374151">${money(emp.wagePerDay)}</span>
              <span class="lbl">${emp.hasMultipleRates ? 'Latest Rate' : 'Wage / Day'}</span>
            </div>
            <div>
              <span class="big">${money(emp.basicPay)}</span>
              <span class="lbl">Basic Salary</span>
              ${(emp.basicRate || 0) > 0 ? `<div class="sub">Bas. Rate: ${money(emp.basicRate)}</div>` : ""}
            </div>
            <div>
              <span class="big" style="color:#1d4ed8">${money(emp.allowancePay)}</span>
              <span class="lbl">Allowance</span>
            </div>
          </div>
          ${emp.hasMultipleRates && Array.isArray(emp.rateBreakdown) && emp.rateBreakdown.length > 1 ? `
            <div style="border-top:1px solid #e2e8f0;padding:8px 12px;background:#f8fafc">
              <div style="font-size:10px;font-weight:800;color:#1e40af;text-transform:uppercase;margin-bottom:4px">
                Wage Adjustment Breakdown (Separate Rates Applied)
              </div>
              <table style="width:100%;font-size:11px;border-collapse:collapse">
                ${emp.rateBreakdown.map(rb => `
                  <tr>
                    <td style="padding:2px 0;color:#475569">${rb.from} → ${rb.to}</td>
                    <td style="padding:2px 0;text-align:center;color:#64748b">${rb.totalDays} days (${rb.fullDays} full, ${rb.halfDays} half)</td>
                    <td style="padding:2px 0;text-align:right;color:#334155">@ ${money(rb.rate)}</td>
                    <td style="padding:2px 0;text-align:right;font-weight:bold;color:#0f172a">${money(rb.gross)}</td>
                  </tr>
                `).join('')}
              </table>
            </div>
          ` : ''}
        </div>

        <div class="card">
          <div class="card-hd">Attendance</div>
          <div class="card-bd tri">
            <div>
              <span class="big">${emp.fullDays}</span>
              <span class="lbl">Full Days</span>
            </div>
            <div>
              <span class="big">${emp.halfDays}</span>
              <span class="lbl">Half Days</span>
            </div>
            <div>
              <span class="big">${emp.absentDays}</span>
              <span class="lbl">Absent</span>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-hd">
            <span>Advance Deductions</span>
            <span style="color:#9a3412">−${money(emp.advanceDeducted)}</span>
          </div>
          ${
            advRows
              ? `<table style="width:100%;border-collapse:collapse">${advRows}</table>`
              : '<div style="padding:10px 12px;font-size:11px;color:#9ca3af;font-style:italic;text-align:center">No advances deducted for this period.</div>'
          }
        </div>

        <div class="card">
          <div class="card-bd">
            <div class="row"><span class="k">Gross Pay (to pay)</span><span class="v">${money(emp.grossPay)}</span></div>
            <div class="row"><span class="k">Advances Deducted</span><span class="v red">− ${money(emp.advanceDeducted)}</span></div>
            <div class="row net-row">
              <span class="net-lbl">Net Cash Paid</span>
              <span class="net-val">${money(emp.netPay)}</span>
            </div>
          </div>
        </div>

        <div class="card full sig">
          <div class="card-hd">Employee Signature</div>
          <div class="card-bd">
            ${emp.signature ? `<img src="${emp.signature}" alt="signature" />` : ""}
            <div class="line"></div>
            <div class="slbl">Employee Signature</div>
          </div>
        </div>
      </div>
      <script>window.onload=function(){setTimeout(function(){window.print()},250)}</script>
      </body></html>`);
    win.document.close();
  };

  useEffect(() => {
    let active = true;

    const loadData = async () => {
      // Batch schedule is driven entirely by BatchPayrollPanel; skip the
      // attendance-based weekly/monthly preview load.
      if (payFrequency === "batch") {
        setIsLoading(false);
        setPayrollData([]);
        return;
      }
      setIsLoading(true);
      setError(null);
      try {
        const [preview, history, finalizedEmpIds] = await Promise.all([
          getPayrollPreview({ startDate, endDate, payFrequency }),
          getPayrollHistory({ year: startDate.slice(0, 4) }),
          getFinalizedEmployees({ startDate, endDate }),
        ]);

        if (!active) return;

        const normalizedRows = (Array.isArray(preview) ? preview : []).map(
          (emp) => ({
            ...emp,
            employeeId: parseInt(emp.employeeId ?? emp.empId ?? emp.id, 10),
          }),
        );

        setPayrollData(normalizedRows);
        const storageKey = `finalized:${startDate}:${endDate}`;

        if (finalizedEmpIds.length > 0) {
          const map = Object.fromEntries(
            finalizedEmpIds.map((id) => [id, true]),
          );
          sessionStorage.setItem(storageKey, JSON.stringify(map));
          setFinalizedMap(map);
        } else {
          try {
            const stored = sessionStorage.getItem(storageKey);
            setFinalizedMap(stored ? JSON.parse(stored) : {});
          } catch {
            setFinalizedMap({});
          }
        }

        setHistoryRows(Array.isArray(history) ? history : []);
      } catch {
        if (active) {
          setError("Failed to sync payroll data.");
          setPayrollData([]);
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    loadData();
    return () => {
      active = false;
    };
  }, [startDate, endDate, payFrequency, reloadKey]);
  useEffect(() => {
    let active = true;
    const loadEmployees = async () => {
      try {
        const employees = await getEmployees("All");
        if (!active) return;
        const managers = (Array.isArray(employees) ? employees : [])
          .filter((emp) => (emp.role || "").toLowerCase().includes("manager"))
          .map((emp) => ({
            id: String(emp.id ?? emp.employeeId ?? emp.empId ?? ""),
            name: emp.name ?? emp.employee_name ?? emp.employeeName ?? "",
            role: emp.role ?? "",
          }));
        setManagerEmployees(managers);
      } catch {
        if (active) setManagerEmployees([]);
      }
    };

    loadEmployees();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    const loadManagerSalaries = async () => {
      setManagerError(null);
      try {
        const rows = await getManagerSalaries(managerYear);
        if (!active) return;
        setManagerSalaries(
          Array.isArray(rows) ? rows.map(normalizeManagerSalaryRow) : [],
        );
      } catch {
        if (active) {
          setManagerError("Failed to load manager salaries.");
          setManagerSalaries([]);
        }
      }
    };

    loadManagerSalaries();
    return () => {
      active = false;
    };
  }, [managerYear]);

  const filtered = useMemo(() => {
    return payrollData.filter(
      (emp) =>
        !search ||
        emp.name?.toLowerCase().includes(search.toLowerCase()) ||
        emp.role?.toLowerCase().includes(search.toLowerCase()),
    );
  }, [payrollData, search]);

  const totalGross = payrollData.reduce((sum, emp) => sum + emp.grossPay, 0);
  const totalDeductions = payrollData.reduce(
    (sum, emp) => sum + (finalizedMap[String(emp.empId)] ? (emp.advanceDeducted || 0) : (emp.advanceOutstanding || emp.advanceDeducted || 0)),
    0,
  );
  const totalNetPayout = payrollData.reduce((sum, emp) => sum + (finalizedMap[String(emp.empId)] ? emp.netPay : (emp.grossPay - (emp.advanceOutstanding || emp.advanceDeducted || 0))), 0);

  const handleFinalizeSingle = (emp) => {
    const rawEmpId = emp.employeeId || emp.empId || emp.id;

    if (!rawEmpId || isNaN(parseInt(rawEmpId, 10))) {
      toast.error(`Could not resolve a valid Employee ID for ${emp.name}`);
      return;
    }

    // Default: recover each open advance in date order, up to gross pay.
    // The user can then uncheck advances or lower any amount for partial recovery.
    const details = emp.advanceDetails || [];
    let remaining = Number(emp.grossPay || 0);
    const alloc = {};
    details.forEach((adv) => {
      const due = Number(adv.amount || 0);
      const take = Math.max(0, Math.min(due, remaining));
      alloc[adv.id] = { included: take > 0.009, amount: take };
      remaining -= take;
    });
    setAdvanceAlloc(alloc);
    setFinalizeEmp(emp);
  };

  // Patch one advance's selection in the finalize dialog.
  const setAlloc = (id, patch) =>
    setAdvanceAlloc((prev) => ({ ...prev, [id]: { ...prev[id], ...patch } }));

  const confirmFinalize = async () => {
    const emp = finalizeEmp;
    if (!emp) return;

    const rawEmpId = emp.employeeId || emp.empId || emp.id;
    const empIdStr = String(rawEmpId);
    const gross = Number(emp.grossPay || 0);

    // Build explicit per-advance allocations from the dialog selection.
    const allocations = Object.entries(advanceAlloc)
      .filter(([, v]) => v.included && Number(v.amount) > 0)
      .map(([id, v]) => ({ advanceId: Number(id), amount: Number(v.amount) }));
    const deduct = allocations.reduce((s, a) => s + a.amount, 0);

    if (deduct > gross + 0.01) {
      toast.warn(
        `Advance recovery (Rs. ${fmt(deduct)}) cannot exceed gross pay (Rs. ${fmt(gross)}).`,
      );
      return;
    }

    const payload = {
      farm: emp.farm,
      startDate,
      endDate,
      empId: parseInt(rawEmpId, 10),
      grossPay: gross,
      advanceDeducted: deduct,
      allocations,
      netPay: Math.max(0, gross - deduct),
    };

    setFinalizeEmp(null);
    setIndividualSaving((prev) => ({ ...prev, [empIdStr]: true }));
    try {
      await finalizePayroll(payload);

      setFinalizedMap((prev) => {
        const next = { ...prev, [empIdStr]: true };
        const storageKey = `finalized:${startDate}:${endDate}`;
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });

      // Reflect the chosen recovery in the on-screen row until next refresh
      setPayrollData((prev) =>
        prev.map((row) =>
          String(row.employeeId) === empIdStr
            ? {
                ...row,
                advanceDeducted: deduct,
                netPay: Math.max(0, gross - deduct),
              }
            : row,
        ),
      );

      // Refresh history so the just-created run is found immediately — this is
      // what lets the settled slip resolve its itemId (and show the signature
      // pad) without a page reload.
      try {
        const history = await getPayrollHistory({
          year: startDate.slice(0, 4),
        });
        setHistoryRows(Array.isArray(history) ? history : []);
      } catch {
        // non-fatal; a reload will still pick it up
      }

      toast.success(`Payroll successfully secured for ${emp.name}.`);
    } catch {
      toast.error(`System error finalizing record for ${emp.name}.`);
    } finally {
      setIndividualSaving((prev) => ({ ...prev, [empIdStr]: false }));
    }
  };

  // Undo a settled payment so a mistake can be fixed and the employee paid
  // again. The backend hands back any advance it deducted and drops the slip.
  const handleUndoPayment = async (emp) => {
    const empIdStr = String(emp.employeeId || emp.empId || emp.id);
    const ids = Array.isArray(emp.paidItemIds) ? emp.paidItemIds : [];
    if (ids.length === 0) {
      toast.error("Couldn't find this payment. Refresh the page and try again.");
      return;
    }
    if (ids.length > 1) {
      toast.error(
        `This range covers ${ids.length} separate payments for ${emp.name} (${emp.paidFrom} to ${emp.paidTo}). Select one payment's exact dates to undo it.`,
      );
      return;
    }
    const period = emp.paidFrom && emp.paidTo ? `${emp.paidFrom} to ${emp.paidTo}` : `${startDate} to ${endDate}`;
    const ok = window.confirm(
      `Undo ${emp.name}'s salary payment for ${period} (net Rs. ${fmt(emp.netPay)})?\n\n` +
        "Any advance it deducted goes back to unpaid, and the payslip (and its signature) is removed. " +
        "You can then fix attendance or advances and pay again.",
    );
    if (!ok) return;
    setIndividualSaving((prev) => ({ ...prev, [empIdStr]: true }));
    try {
      await undoPayrollPayment(ids[0]);
      setFinalizedMap((prev) => {
        const next = { ...prev };
        delete next[empIdStr];
        try {
          sessionStorage.setItem(`finalized:${startDate}:${endDate}`, JSON.stringify(next));
        } catch {
          // ignore
        }
        return next;
      });
      toast.success(`Payment undone for ${emp.name}. You can now pay again.`);
      setReloadKey((k) => k + 1);
    } catch (e) {
      toast.error(e?.message || "Failed to undo payment.");
    } finally {
      setIndividualSaving((prev) => ({ ...prev, [empIdStr]: false }));
    }
  };

  const handleViewSettledSlip = async (emp) => {
    const empFarm = emp.farm || emp.homeFarm || "";
    const matchingRun = historyRows.find(
      (r) =>
        r.startDate === startDate &&
        r.endDate === endDate &&
        r.farm === empFarm,
    );
    if (matchingRun) {
      try {
        const details = await getPayrollRunDetails(matchingRun.id);
        const empIdStr = String(emp.employeeId || emp.empId || emp.id);
        const payout = details.payouts?.find(
          (p) => String(p.empId) === empIdStr,
        );
        if (payout) {
          setBreakdownEmp({
            ...payout,
            periodStart: matchingRun.startDate,
            periodEnd: matchingRun.endDate,
            paidOn: matchingRun.finalizedAt,
          });
          return;
        }
      } catch {
        // fall through to preview data
      }
    }
    setBreakdownEmp({ ...emp, periodStart: startDate, periodEnd: endDate });
  };

  const handleViewHistoricalRun = async (runRow) => {
    try {
      const details = await getPayrollRunDetails(runRow.id);
      setHistoricalRun({ ...runRow, payouts: details.payouts });
    } catch {
      toast.error("Failed to load historical breakdown.");
    }
  };

  const openManagerModal = (row = null) => {
    setManagerEdit(row);
    setManagerRow(managerSalaryToForm(row, managerYear));
    setIsManagerModalOpen(true);
  };

  const closeManagerModal = () => {
    setIsManagerModalOpen(false);
    setManagerEdit(null);
    setManagerRow(managerSalaryToForm(null, managerYear));
    setIsManagerSaving(false);
  };

  const handleSaveManagerSalary = async () => {
    if (
      !managerRow.empId ||
      !managerRow.month ||
      !managerRow.year ||
      !managerRow.amount
    ) {
      toast.warn("Please select a manager, month, year and amount.");
      return;
    }

    const payload = {
      empId: Number(managerRow.empId),
      month: Number(managerRow.month),
      year: Number(managerRow.year),
      amount: Number(managerRow.amount),
      chequeNo: managerRow.chequeNo || "",
      chequeDate: managerRow.chequeDate || null,
    };

    setIsManagerSaving(true);
    try {
      const saved = managerEdit
        ? await updateManagerSalary(managerEdit.id, payload)
        : await createManagerSalary(payload);

      const selectedManager = managerEmployees.find(
        (emp) => String(emp.id) === String(payload.empId),
      );
      const record = normalizeManagerSalaryRow({
        ...(saved || {}),
        id: saved?.id ?? managerEdit?.id ?? String(Date.now()),
        empId: saved?.empId ?? payload.empId,
        employeeName: saved?.employeeName ?? selectedManager?.name ?? "",
        month: saved?.month ?? payload.month,
        year: saved?.year ?? payload.year,
        amount: saved?.amount ?? payload.amount,
        chequeNo: saved?.chequeNo ?? payload.chequeNo,
        chequeDate: saved?.chequeDate ?? payload.chequeDate,
      });

      setManagerSalaries((prev) =>
        managerEdit
          ? prev.map((item) => (item.id === record.id ? record : item))
          : [record, ...prev],
      );
      toast.success(
        managerEdit ? "Manager salary updated." : "Manager salary added.",
      );
      closeManagerModal();
    } catch {
      toast.error("Failed to save manager salary.");
      setIsManagerSaving(false);
    }
  };

  return (
    <div
      style={{
        fontFamily: "'Nunito', sans-serif",
        maxWidth: "1400px",
        margin: "0 auto",
        paddingBottom: "40px",
      }}
    >
      {/* ── PAGE HEADER ── */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between mb-6 gap-4">
        <div>
          <div className="flex items-center gap-2.5 mb-1">
            <div className="w-8 h-8 bg-gradient-to-br from-green-800 to-green-900 rounded-lg flex items-center justify-center shadow-sm">
              <Calculator size={16} color="#86efac" />
            </div>
            <h1 className="text-xl font-black text-gray-900 tracking-tight">
              Run Payroll
            </h1>
          </div>
          <p className="text-xs font-medium text-gray-500 pl-11">
            Review live dry-run computations, modify distribution groups, and
            lock records individually.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
            <CalendarDays size={14} className="text-gray-400" />
            <select
              value={payFrequency}
              onChange={(e) => setPayFrequency(e.target.value)}
              className="text-sm font-bold text-gray-700 bg-transparent outline-none cursor-pointer"
            >
              <option value="weekly">Weekly Schedule</option>
              <option value="monthly">Monthly Schedule</option>
              <option value="batch">Batch Schedule</option>
            </select>
          </div>

          {payFrequency !== "batch" && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  From
                </label>
                <input
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => setStartDate(e.target.value)}
                  className="text-sm font-semibold text-gray-800 bg-transparent outline-none"
                />
              </div>
              <div className="flex items-center gap-2 bg-white border border-gray-200 rounded-xl px-3 py-2 shadow-sm">
                <label className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">
                  To
                </label>
                <input
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => setEndDate(e.target.value)}
                  className="text-sm font-semibold text-gray-800 bg-transparent outline-none"
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {error && (
        <div className="mb-4 p-4 bg-red-50 border border-red-200 text-red-700 rounded-xl text-sm font-bold">
          {error}
        </div>
      )}

      {isLoading && (
        <div className="animate-pulse space-y-3 mb-6">
          <div className="h-12 bg-gray-100 rounded-xl"></div>
          <div className="h-12 bg-gray-100 rounded-xl"></div>
          <div className="h-12 bg-gray-100 rounded-xl"></div>
        </div>
      )}

      {payFrequency === "batch" ? (
        <BatchPayrollPanel />
      ) : (
        <>
          {/* ── PREMIUM KPI STAT CARDS ── */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {[
              {
                title: "Total Gross Wages",
                amount: `Rs. ${fmt(totalGross)}`,
                badge: "Unsettled Gross",
                sub: "Base calculation",
                icon: <Wallet size={14} />,
                path: "M0,40 L0,25 C 20,30 40,10 60,15 C 80,20 90,5 100,5 L100,40 Z",
              },
              {
                title: "Advances Outstanding",
                amount: `Rs. ${fmt(totalDeductions)}`,
                badge: "Total Owed",
                sub: "Total advance balance",
                icon: <Banknote size={14} />,
                path: "M0,40 L0,20 C 30,35 50,15 70,25 C 85,30 95,10 100,10 L100,40 Z",
              },
              {
                title: "Net Capital Allocation",
                amount: `Rs. ${fmt(totalNetPayout)}`,
                badge: "Liquid Liquidity",
                sub: "Actual cash flow required",
                icon: <CheckCircle2 size={14} />,
                path: "M0,40 L0,15 C 25,10 45,30 65,20 C 85,10 95,25 100,20 L100,40 Z",
              },
            ].map((card, i) => {
              const gradId = `grad-pay-${i}`;
              const chartColor = "#A5D6A7";

              return (
                <div
                  key={i}
                  className="relative overflow-hidden rounded-[1.25rem] p-4 bg-gradient-to-br from-[#166534] to-[#14532d] text-white shadow-lg shadow-green-900/20 group border border-green-800/50 transition-all hover:shadow-green-900/40 hover:-translate-y-1"
                >
                  <div className="absolute -right-10 -top-10 w-48 h-48 rounded-full blur-[45px] opacity-20 bg-white transition-opacity duration-500 group-hover:opacity-40"></div>
                  <div className="flex justify-between items-center relative z-10 mb-1">
                    <span className="text-sm font-medium text-white/80">
                      {card.title}
                    </span>
                  </div>
                  <h3 className="text-2xl font-bold font-heading relative z-10 mb-3 tracking-tight truncate">
                    {card.amount}
                  </h3>
                  <div className="flex items-center gap-2 relative z-10">
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold bg-white/20 text-white backdrop-blur-md">
                      {card.icon}
                      <span>{card.badge}</span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-white/70 truncate">
                      {card.sub}
                    </span>
                  </div>
                  <div className="absolute bottom-0 left-0 w-full h-[45%] opacity-60 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none">
                    <svg
                      viewBox="0 0 100 40"
                      preserveAspectRatio="none"
                      className="w-full h-full"
                    >
                      <defs>
                        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                          <stop
                            offset="0%"
                            stopColor={chartColor}
                            stopOpacity="0.4"
                          />
                          <stop
                            offset="100%"
                            stopColor={chartColor}
                            stopOpacity="0.0"
                          />
                        </linearGradient>
                      </defs>
                      <path
                        d={card.path}
                        fill={`url(#${gradId})`}
                        stroke={chartColor}
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    </svg>
                  </div>
                </div>
              );
            })}
          </div>

          {/* ── PAYROLL TABLE ── */}
          <div
            style={{
              background: "#fff",
              borderRadius: "16px",
              border: "1.5px solid #e8ede8",
              boxShadow: "0 2px 8px rgba(0,0,0,0.05)",
              overflow: "hidden",
            }}
          >
            {/* Toolbar */}
            <div
              style={{
                padding: "14px 18px",
                borderBottom: "1.5px solid #f0f4f0",
                display: "flex",
                alignItems: "center",
                justifycontent: "space-between",
                gap: "12px",
                flexWrap: "wrap",
              }}
            >
              <div className="flex items-center gap-3">
                <div className="px-3 py-1.5 bg-green-50 border border-green-200 text-green-800 rounded-lg text-xs font-bold shadow-sm capitalize">
                  {payFrequency} View: {startDate} - {endDate}
                </div>
              </div>

              <div
                style={{ display: "flex", gap: "8px", alignItems: "center" }}
              >
                <div style={{ position: "relative" }}>
                  <Search
                    size={13}
                    style={{
                      position: "absolute",
                      left: "11px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      color: "#9ca3af",
                    }}
                  />
                  <input
                    type="text"
                    placeholder="Search staff..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    style={{
                      paddingLeft: "32px",
                      paddingRight: "12px",
                      paddingTop: "7px",
                      paddingBottom: "7px",
                      border: "1.5px solid #e5e7eb",
                      borderRadius: "9px",
                      fontSize: "12px",
                      color: "#374151",
                      outline: "none",
                      fontFamily: "'Nunito', sans-serif",
                      width: "200px",
                      background: "#fafafa",
                    }}
                  />
                </div>
                <button
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "5px",
                    padding: "7px 13px",
                    border: "1.5px solid #e5e7eb",
                    borderRadius: "9px",
                    fontSize: "12px",
                    fontWeight: 600,
                    color: "#374151",
                    background: "#fff",
                    cursor: "pointer",
                    fontFamily: "'Nunito', sans-serif",
                  }}
                >
                  <SlidersHorizontal size={13} color="#9ca3af" /> Options
                </button>
              </div>
            </div>

            {/* Table Body */}
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  whiteSpace: "nowrap",
                  fontSize: "13px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#fafafa",
                      borderBottom: "1.5px solid #f0f4f0",
                    }}
                  >
                    {[
                      "Employee",
                      "Wage / Day",
                      "Full Days",
                      "Half Days",
                      "Absent Days",
                      "Gross Pay",
                      "Advance",
                      "Net Pay",
                      "Actions",
                    ].map((h, i) => (
                      <th
                        key={h}
                        style={thStyle(i >= 1 && i <= 7 ? "right" : "left")}
                      >
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((emp) => {
                    const empIdStr = String(emp.employeeId);
                    const isItemFinalized = finalizedMap[empIdStr];
                    const isItemSaving = individualSaving[empIdStr];

                    return (
                      <tr
                        key={empIdStr}
                        className="border-b border-gray-50 hover:bg-gray-50/50"
                      >
                        <td style={tdStyle()}>
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-full bg-green-100 flex items-center justify-center text-green-700 font-bold text-xs flex-shrink-0">
                              {emp.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <span className="font-bold text-gray-900">
                                {emp.name}
                              </span>
                              <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                                {emp.role}
                              </span>
                              {emp.harvestDays > 0 && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200 w-max">
                                  🌿 {emp.harvestDays} harvest day
                                  {emp.harvestDays !== 1 ? "s" : ""} · Rs.{" "}
                                  {fmt(emp.harvestLaborCost)} → Harvest Exp.
                                </span>
                              )}
                            </div>
                          </div>
                        </td>

                        <td style={{ ...tdStyle(), textAlign: "right" }}>
                          {emp.hasMultipleRates ? (
                            <div className="flex flex-col items-end">
                              <span
                                className="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-blue-100 text-blue-700 mb-0.5 cursor-help"
                                title={emp.rateBreakdown?.map(r => `${r.from}→${r.to}: Rs. ${fmt(r.rate)} (${r.totalDays}d = Rs. ${fmt(r.gross)})`).join('\n')}
                              >
                                Split Rates
                              </span>
                              <span className="text-xs text-gray-500 font-semibold">
                                Rs. {fmt(emp.wagePerDay)}
                              </span>
                            </div>
                          ) : (
                            `Rs. ${fmt(emp.wagePerDay)}`
                          )}
                        </td>

                        <td style={{ ...tdStyle(), textAlign: "right" }}>
                          {emp.fullDays}
                        </td>

                        <td style={{ ...tdStyle(), textAlign: "right" }}>
                          {emp.halfDays}
                        </td>

                        <td style={{ ...tdStyle(), textAlign: "right" }}>
                          {emp.absentDays}
                        </td>

                        <td style={{ ...tdStyle(), textAlign: "right" }}>
                          <div className="font-bold text-gray-900">
                            Rs. {fmt(emp.grossPay)}
                          </div>
                          {emp.grossPay > 0 && (
                            <div className="text-[10px] font-semibold text-gray-400 mt-0.5">
                              B: {fmt(emp.basicPay)} · A:{" "}
                              {fmt(emp.allowancePay)}
                            </div>
                          )}
                        </td>

                        <td
                          style={{
                            ...tdStyle(),
                            textAlign: "right",
                            color:
                              (isItemFinalized ? emp.advanceDeducted : (emp.advanceOutstanding || emp.advanceDeducted)) > 0 ? "#b45309" : "#9ca3af",
                          }}
                        >
                          {(isItemFinalized ? emp.advanceDeducted : (emp.advanceOutstanding || emp.advanceDeducted)) > 0
                            ? `Rs. ${fmt(isItemFinalized ? emp.advanceDeducted : (emp.advanceOutstanding || emp.advanceDeducted))}`
                            : "—"}
                        </td>

                        <td
                          style={{
                            ...tdStyle(),
                            textAlign: "right",
                            fontWeight: 900,
                            color: (isItemFinalized ? emp.netPay : (emp.grossPay - (emp.advanceOutstanding || emp.advanceDeducted))) < 0 ? "#dc2626" : "#166534",
                          }}
                        >
                          Rs. {fmt(isItemFinalized ? emp.netPay : (emp.grossPay - (emp.advanceOutstanding || emp.advanceDeducted)))}
                        </td>

                        <td style={tdStyle()}>
                          {isItemFinalized ? (
                            <div className="flex items-center gap-2">
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-black bg-blue-50 text-blue-700 border border-blue-200 uppercase tracking-wider">
                                <CheckCircle2 size={12} /> Settled
                              </span>
                              <button
                                onClick={() => handleViewSettledSlip(emp)}
                                className="px-3 py-1.5 text-xs font-bold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 shadow-sm flex items-center gap-1"
                              >
                                <FileCheck size={12} /> Slip
                              </button>
                              <button
                                onClick={() => handleUndoPayment(emp)}
                                disabled={isItemSaving}
                                title="Undo this payment to fix a mistake and pay again"
                                className="px-3 py-1.5 text-xs font-bold text-red-600 bg-white border border-red-200 rounded-xl hover:bg-red-50 shadow-sm flex items-center gap-1 disabled:opacity-50"
                              >
                                <RotateCcw size={12} /> {isItemSaving ? "Undoing..." : "Undo"}
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleFinalizeSingle(emp)}
                                disabled={isItemSaving}
                                className="px-3 py-1.5 text-xs font-bold text-white bg-green-600 rounded-xl hover:bg-green-700 transition-all flex items-center gap-1 shadow-sm disabled:opacity-50"
                              >
                                {isItemSaving
                                  ? "Processing..."
                                  : "Finalize Pay"}
                              </button>
                              <button
                                onClick={() =>
                                  setBreakdownEmp({
                                    ...emp,
                                    periodStart: startDate,
                                    periodEnd: endDate,
                                  })
                                }
                                className="px-3 py-1.5 text-xs font-bold text-gray-700 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 shadow-sm flex items-center gap-1"
                              >
                                <FileCheck size={12} /> Slip
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {filtered.length > 0 && (
                  <tfoot>
                    <tr
                      style={{
                        borderTop: "2px solid #e5e7eb",
                        background: "rgba(249,250,251,0.8)",
                      }}
                    >
                      <td
                        style={{
                          ...tdStyle(),
                          fontWeight: 900,
                          color: "#374151",
                          fontSize: "11px",
                          textTransform: "uppercase",
                          letterSpacing: "0.05em",
                        }}
                      >
                        Totals
                      </td>
                      <td style={{ ...tdStyle(), textAlign: "right" }}></td>
                      <td
                        style={{
                          ...tdStyle(),
                          textAlign: "right",
                          fontWeight: 900,
                          color: "#374151",
                        }}
                      >
                        {filtered.reduce((s, e) => s + (e.fullDays || 0), 0)}
                      </td>
                      <td
                        style={{
                          ...tdStyle(),
                          textAlign: "right",
                          fontWeight: 900,
                          color: "#374151",
                        }}
                      >
                        {filtered.reduce((s, e) => s + (e.halfDays || 0), 0)}
                      </td>
                      <td style={{ ...tdStyle(), textAlign: "right" }}></td>
                      <td
                        style={{
                          ...tdStyle(),
                          textAlign: "right",
                          fontWeight: 900,
                          color: "#374151",
                        }}
                      >
                        Rs.{" "}
                        {fmt(
                          filtered.reduce((s, e) => s + (e.grossPay || 0), 0),
                        )}
                      </td>
                      <td
                        style={{
                          ...tdStyle(),
                          textAlign: "right",
                          fontWeight: 900,
                          color: "#b45309",
                        }}
                      >
                        Rs.{" "}
                        {fmt(
                          filtered.reduce(
                            (s, e) => s + (finalizedMap[String(e.empId)] ? (e.advanceDeducted || 0) : (e.advanceOutstanding || e.advanceDeducted || 0)),
                            0,
                          ),
                        )}
                      </td>
                      <td
                        style={{
                          ...tdStyle(),
                          textAlign: "right",
                          fontWeight: 900,
                          color: filtered.reduce((s, e) => s + (finalizedMap[String(e.empId)] ? e.netPay : (e.grossPay - (e.advanceOutstanding || e.advanceDeducted || 0))), 0) < 0 ? "#dc2626" : "#166534",
                        }}
                      >
                        Rs.{" "}
                        {fmt(filtered.reduce((s, e) => s + (finalizedMap[String(e.empId)] ? e.netPay : (e.grossPay - (e.advanceOutstanding || e.advanceDeducted || 0))), 0))}
                      </td>
                      <td style={tdStyle()}></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Footer */}
            <div
              style={{
                padding: "12px 18px",
                borderTop: "1.5px solid #f0f4f0",
                display: "flex",
                alignItems: "center",
                justifycontent: "space-between",
                background: "#fafafa",
              }}
            >
              <span
                style={{ fontSize: "12px", color: "#6b7a6b", fontWeight: 600 }}
              >
                Showing{" "}
                <strong style={{ color: "#0d1f0d" }}>{filtered.length}</strong>{" "}
                calculation blocks parsed
              </span>
              <div
                style={{ display: "flex", alignItems: "center", gap: "4px" }}
              >
                <button style={pageBtn(false)}>
                  <ChevronLeft size={13} />
                </button>
                <button style={pageBtn(true)}>1</button>
                <button style={pageBtn(false)}>
                  <ChevronRight size={13} />
                </button>
              </div>
            </div>
          </div>
        </>
      )}

      {/* ── HISTORICAL ARCHIVES ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 mt-6">
        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex items-center justify-between">
            <div>
              <h2 className="text-sm font-black text-gray-900">
                Payroll History Log
              </h2>
              <p className="text-xs text-gray-500">
                Locked entries across all farms
              </p>
            </div>
            <div className="text-xs font-bold text-gray-500">
              {historyRows.length} record(s)
            </div>
          </div>
          <div className="overflow-y-auto max-h-[300px]">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Period
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-center">
                    Staff
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-right">
                    Gross
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-right">
                    Advance
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-right">
                    Cash Paid
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {historyRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="py-8 px-4 text-xs text-gray-400 text-center"
                    >
                      No historical locks detected.
                    </td>
                  </tr>
                ) : (
                  historyRows.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => handleViewHistoricalRun(row)}
                      className="hover:bg-gray-50 cursor-pointer"
                    >
                      <td className="py-2.5 px-4 text-xs font-bold text-gray-800">
                        {row.period}
                      </td>
                      <td className="py-2.5 px-4 text-xs text-gray-700 text-center">
                        {row.employeeCount || "-"}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-bold text-gray-700 text-right">
                        Rs. {fmt(row.totalGross)}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-bold text-orange-700 text-right">
                        {row.totalDeductions > 0
                          ? `Rs. ${fmt(row.totalDeductions)}`
                          : "—"}
                      </td>
                      <td className="py-2.5 px-4 text-xs font-black text-gray-900 text-right">
                        Rs. {fmt(row.totalNet)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {historyRows.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50/80">
                    <td className="py-2.5 px-4 text-[10px] font-black text-gray-700 uppercase tracking-wider">
                      Totals
                    </td>
                    <td className="py-2.5 px-4"></td>
                    <td className="py-2.5 px-4 text-right text-xs font-black text-gray-900">
                      Rs.{" "}
                      {fmt(
                        historyRows.reduce(
                          (s, r) => s + (parseFloat(r.totalGross) || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-black text-orange-700">
                      Rs.{" "}
                      {fmt(
                        historyRows.reduce(
                          (s, r) => s + (parseFloat(r.totalDeductions) || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-black text-gray-900">
                      Rs.{" "}
                      {fmt(
                        historyRows.reduce(
                          (s, r) => s + (parseFloat(r.totalNet) || 0),
                          0,
                        ),
                      )}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>

        <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-black text-gray-900">
                Manager Payroll Fixed Allocation
              </h2>
              <p className="text-xs text-gray-500">
                Monthly direct allocations
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={managerYear}
                onChange={(e) => setManagerYear(e.target.value)}
                className="bg-white border border-gray-200 rounded-xl px-2.5 py-1 text-xs font-bold text-gray-700 outline-none"
              >
                <option value="2026">2026</option>
                <option value="2025">2025</option>
              </select>
              <button
                onClick={() => openManagerModal()}
                className="flex items-center gap-1 px-3 py-1 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-lg text-xs font-black shadow-sm"
              >
                <Plus size={12} /> Add Payout
              </button>
            </div>
          </div>

          {managerError && (
            <div className="mx-4 mt-2 p-2 bg-red-50 border border-red-200 text-red-700 rounded-lg text-xs font-bold">
              {managerError}
            </div>
          )}

          <div className="overflow-y-auto max-h-[300px]">
            <table className="w-full text-left border-collapse whitespace-nowrap">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Manager
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    Month
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-right">
                    Amount
                  </th>
                  <th className="py-2.5 px-4 text-[10px] font-bold uppercase tracking-wider text-gray-500 text-center">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {managerSalaries.length === 0 ? (
                  <tr>
                    <td
                      colSpan={4}
                      className="py-8 px-4 text-xs text-gray-400 text-center"
                    >
                      No fixed manager items loaded.
                    </td>
                  </tr>
                ) : (
                  managerSalaries.map((row) => (
                    <tr key={row.id} className="hover:bg-gray-50">
                      <td className="py-2 px-4 text-xs font-semibold text-gray-800">
                        {row.employeeName || row.empId}
                      </td>
                      <td className="py-2 px-4 text-xs text-gray-600">
                        {monthLabel(row.month)} {row.year}
                      </td>
                      <td className="py-2 px-4 text-xs font-bold text-gray-900 text-right">
                        Rs. {fmt(row.amount)}
                      </td>
                      <td className="py-2 px-4 text-xs text-center">
                        <button
                          onClick={() => openManagerModal(row)}
                          className="text-gray-400 hover:text-green-700 p-1 rounded transition-colors"
                        >
                          <Edit2 size={12} />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {managerSalaries.length > 0 && (
                <tfoot>
                  <tr className="border-t-2 border-gray-200 bg-gray-50/80">
                    <td
                      className="py-2.5 px-4 text-[10px] font-black text-gray-700 uppercase tracking-wider"
                      colSpan={2}
                    >
                      Totals
                    </td>
                    <td className="py-2.5 px-4 text-right text-xs font-black text-gray-900">
                      Rs.{" "}
                      {fmt(
                        managerSalaries.reduce(
                          (s, r) => s + (r.amount || 0),
                          0,
                        ),
                      )}
                    </td>
                    <td className="py-2.5 px-4"></td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>

      {/* ── MANAGER SALARY ASSIGNMENT MODAL ── */}
      {isManagerModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={closeManagerModal}
          />
          <div className="relative z-10 w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-gray-100 overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-gray-900">
                  {managerEdit ? "Edit Manager Salary" : "Add Manager Salary"}
                </h3>
                <p className="text-xs text-gray-500">
                  Record salary payments for managers
                </p>
              </div>
              <button
                onClick={closeManagerModal}
                className="p-2 rounded-lg text-gray-400 hover:text-gray-700"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-5 grid gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Manager
                  <select
                    value={managerRow.empId}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        empId: e.target.value,
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  >
                    <option value="">Select manager</option>
                    {managerEmployees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Amount
                  <input
                    type="number"
                    value={managerRow.amount}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        amount: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Month
                  <select
                    value={managerRow.month}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        month: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map(
                      (month) => (
                        <option key={month} value={month}>
                          {monthLabel(month)}
                        </option>
                      ),
                    )}
                  </select>
                </label>
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Year
                  <input
                    type="number"
                    value={managerRow.year}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        year: Number(e.target.value),
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Cheque No
                  <input
                    type="text"
                    value={managerRow.chequeNo}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        chequeNo: e.target.value,
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  />
                </label>
                <label className="grid gap-1 text-xs font-bold text-gray-600">
                  Cheque Date
                  <input
                    type="date"
                    value={managerRow.chequeDate}
                    onChange={(e) =>
                      setManagerRow((prev) => ({
                        ...prev,
                        chequeDate: e.target.value,
                      }))
                    }
                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm font-semibold text-gray-800 outline-none"
                  />
                </label>
              </div>
            </div>

            <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50/60">
              <button
                onClick={closeManagerModal}
                className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-700 hover:bg-gray-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveManagerSalary}
                disabled={isManagerSaving}
                className="px-5 py-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-sm font-black shadow-md disabled:opacity-60"
              >
                {isManagerSaving
                  ? "Saving..."
                  : managerEdit
                    ? "Update Salary"
                    : "Add Salary"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── FINALIZE PAY MODAL ── */}
      {finalizeEmp &&
        (() => {
          const gross = Number(finalizeEmp.grossPay || 0);
          const outstanding = Number(finalizeEmp.advanceOutstanding || 0);
          const details = finalizeEmp.advanceDetails || [];
          const deduct = details.reduce((s, adv) => {
            const a = advanceAlloc[adv.id];
            return s + (a?.included ? Number(a.amount) || 0 : 0);
          }, 0);
          const netCash = Math.max(0, gross - deduct);
          const carryForward = Math.max(0, outstanding - deduct);
          const overGross = deduct > gross + 0.01;

          return (
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
              <div
                className="absolute inset-0 bg-black/40 backdrop-blur-sm"
                onClick={() => setFinalizeEmp(null)}
              />
              <div className="relative z-10 w-full max-w-md rounded-2xl bg-white shadow-2xl overflow-hidden">
                <div className="bg-gradient-to-br from-green-50 to-green-100/50 p-5 border-b border-green-200 flex justify-between items-start">
                  <div>
                    <h3 className="text-lg font-black text-gray-900 mb-1">
                      Finalize Pay — {finalizeEmp.name}
                    </h3>
                    <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                      {startDate} → {endDate}
                    </p>
                  </div>
                  <button
                    onClick={() => setFinalizeEmp(null)}
                    className="p-1.5 rounded-full text-gray-400 hover:bg-white hover:text-gray-700 transition-all shadow-sm"
                  >
                    <X size={16} />
                  </button>
                </div>

                <div className="p-5 grid gap-4 text-sm bg-white">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">
                        Gross Pay
                      </span>
                      <span className="font-bold text-gray-800">
                        Rs. {fmt(gross)}
                      </span>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">
                        Advances Outstanding
                      </span>
                      <span className="font-bold text-orange-700">
                        Rs. {fmt(outstanding)}
                      </span>
                    </div>
                  </div>

                  {/* Basic + Allowance split that will be recorded on the payslip */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">
                        Basic (EPF)
                      </span>
                      <span className="font-bold text-gray-800">
                        Rs. {fmt(finalizeEmp.basicPay)}
                      </span>
                    </div>
                    <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                      <span className="block text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">
                        Allowance
                      </span>
                      <span className="font-bold text-blue-700">
                        Rs. {fmt(finalizeEmp.allowancePay)}
                      </span>
                    </div>
                  </div>

                  {/* Per-advance recovery: tick which advances to deduct and
                      edit each amount for partial recovery. */}
                  <div className="bg-white border border-gray-200 rounded-xl overflow-hidden shadow-sm">
                    <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-black text-gray-600 uppercase tracking-wider flex justify-between">
                      <span>Recover Advances</span>
                      <span className="text-gray-400 normal-case font-bold">
                        {details.length} open
                      </span>
                    </div>
                    {details.length === 0 ? (
                      <div className="p-4 text-xs font-medium text-gray-400 italic text-center">
                        No open advances for this employee.
                      </div>
                    ) : (
                      <ul className="divide-y divide-gray-50 max-h-52 overflow-y-auto">
                        {details.map((adv) => {
                          const a = advanceAlloc[adv.id] || {
                            included: false,
                            amount: 0,
                          };
                          const due = Number(adv.amount || 0);
                          return (
                            <li
                              key={adv.id}
                              className="p-3 px-4 flex items-center gap-3"
                            >
                              <input
                                type="checkbox"
                                checked={!!a.included}
                                onChange={(e) =>
                                  setAlloc(adv.id, {
                                    included: e.target.checked,
                                    amount: e.target.checked
                                      ? a.amount || due
                                      : a.amount,
                                  })
                                }
                                className="accent-green-600 w-4 h-4 cursor-pointer flex-shrink-0"
                              />
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2">
                                  <span className="font-bold text-gray-600 text-[11px] bg-gray-100 px-2 py-0.5 rounded-md">
                                    {adv.date}
                                  </span>
                                  <span className="text-[11px] font-semibold text-gray-400">
                                    balance Rs. {fmt(due)}
                                    {Number(adv.repaidAmount) > 0 &&
                                      ` (of ${fmt(adv.originalAmount)})`}
                                  </span>
                                </div>
                              </div>
                              <input
                                type="number"
                                min="0"
                                max={due}
                                step="0.01"
                                disabled={!a.included}
                                value={a.included ? a.amount : ""}
                                onChange={(e) => {
                                  const v = Math.max(
                                    0,
                                    Math.min(due, Number(e.target.value) || 0),
                                  );
                                  setAlloc(adv.id, { amount: v });
                                }}
                                className="w-24 bg-white border-2 border-amber-200 focus:border-amber-400 disabled:bg-gray-50 disabled:border-gray-100 rounded-lg px-2 py-1.5 text-sm font-bold text-gray-900 outline-none text-right"
                              />
                            </li>
                          );
                        })}
                      </ul>
                    )}
                    {details.length > 0 && (
                      <div className="px-4 py-2 bg-gray-50/60 border-t border-gray-100 flex justify-between text-xs font-black">
                        <span className="text-gray-500 uppercase tracking-wider">
                          Total Recovering
                        </span>
                        <span
                          className={
                            overGross ? "text-red-600" : "text-orange-700"
                          }
                        >
                          Rs. {fmt(deduct)}
                        </span>
                      </div>
                    )}
                  </div>

                  {overGross && (
                    <p className="text-[11px] font-bold text-red-600">
                      Recovery exceeds gross pay. Lower an amount or uncheck an
                      advance.
                    </p>
                  )}
                  {carryForward > 0 && !overGross && (
                    <p className="text-[11px] font-semibold text-gray-400">
                      Rs. {fmt(carryForward)} will carry to the next run.
                    </p>
                  )}

                  <div className="bg-gradient-to-r from-green-50 to-green-100/50 border border-green-200 rounded-xl p-4 flex justify-between items-center shadow-sm">
                    <span className="text-xs font-black text-green-900 uppercase tracking-wider">
                      Cash to Pay
                    </span>
                    <span className="text-2xl font-black text-green-700 drop-shadow-sm">
                      Rs. {fmt(netCash)}
                    </span>
                  </div>
                </div>

                <div className="px-5 py-4 border-t border-gray-100 flex items-center justify-end gap-3 bg-gray-50/60">
                  <button
                    onClick={() => setFinalizeEmp(null)}
                    className="px-4 py-2 rounded-xl border border-gray-200 bg-white text-sm font-bold text-gray-700 hover:bg-gray-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={confirmFinalize}
                    disabled={overGross}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-sm font-black shadow-md disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    Lock &amp; Pay Rs. {fmt(netCash)}
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

      {/* ── PAYROLL BREAKDOWN MODAL ── */}
      {breakdownEmp && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setBreakdownEmp(null)}
          />
          <div className="relative z-10 w-full max-w-3xl rounded-2xl bg-white shadow-2xl overflow-hidden max-h-[90vh] flex flex-col">
            <div className="bg-gradient-to-br from-green-50 to-green-100/50 p-5 border-b border-green-200 flex justify-between items-start shrink-0">
              <div>
                <h3 className="text-lg font-black text-gray-900 mb-1">
                  {breakdownEmp.name}
                </h3>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                  {breakdownEmp.role} &middot;{" "}
                  {breakdownEmp.farm || breakdownEmp.homeFarm}
                </p>
                {(breakdownEmp.periodStart || startDate) && (
                  <p className="text-xs font-bold text-green-700 mt-1.5 flex items-center gap-1.5">
                    <CalendarDays size={12} />
                    {breakdownEmp.periodStart || startDate} &rarr;{" "}
                    {breakdownEmp.periodEnd || endDate}
                  </p>
                )}
                {breakdownEmp.paidOn && (
                  <p className="text-[11px] font-semibold text-gray-400 mt-0.5">
                    Paid on {String(breakdownEmp.paidOn).slice(0, 10)}
                  </p>
                )}
              </div>
              <button
                onClick={() => setBreakdownEmp(null)}
                className="p-1.5 rounded-full text-gray-400 hover:bg-white hover:text-gray-700 transition-all shadow-sm"
              >
                <X size={16} />
              </button>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-white overflow-y-auto flex-1 min-h-0 items-start content-start">
              {/* Salary composition for EPF/ETF: Basic + Allowance = Gross */}
              <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-black text-gray-600 uppercase tracking-wider rounded-t-xl">
                  Salary &amp; Wage Composition
                </div>
                <div className="p-4 grid grid-cols-3 divide-x divide-gray-100 text-center">
                  <div>
                    <span className="block text-lg font-black text-gray-700">
                      Rs. {fmt(breakdownEmp.wagePerDay)}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                      Wage / Day
                    </span>
                  </div>
                  <div>
                    <span className="block text-lg font-black text-gray-900">
                      Rs. {fmt(breakdownEmp.basicPay)}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                      Basic Salary
                    </span>
                    {(breakdownEmp.basicRate || 0) > 0 && (
                      <span className="block text-[10px] font-bold text-gray-500 mt-0.5">
                        Bas. Rate: Rs. {fmt(breakdownEmp.basicRate)}
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="block text-lg font-black text-blue-700">
                      Rs. {fmt(breakdownEmp.allowancePay)}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wide">
                      Allowance
                    </span>
                  </div>
                </div>
                {breakdownEmp.hasMultipleRates && Array.isArray(breakdownEmp.rateBreakdown) && breakdownEmp.rateBreakdown.length > 1 && (
                  <div className="px-4 py-3 bg-blue-50/50 border-t border-gray-100 rounded-b-xl text-xs">
                    <span className="font-bold text-blue-900 block mb-1 text-[11px] uppercase tracking-wider">
                      Rate Adjustment Breakdown (Period Slices)
                    </span>
                    <div className="space-y-1">
                      {breakdownEmp.rateBreakdown.map((rb, idx) => (
                        <div key={idx} className="flex justify-between items-center text-gray-700">
                          <span>
                            {rb.from} &rarr; {rb.to}{" "}
                            <span className="text-gray-400">({rb.totalDays} days @ Rs. {fmt(rb.rate)})</span>
                          </span>
                          <strong className="text-gray-900">Rs. {fmt(rb.gross)}</strong>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-black text-gray-600 uppercase tracking-wider rounded-t-xl">
                  Attendance
                </div>
                <div className="p-4 grid grid-cols-3 divide-x divide-gray-100 text-center">
                  <div>
                    <span className="block text-2xl font-black text-gray-800">
                      {breakdownEmp.fullDays}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase">
                      Full Days
                    </span>
                  </div>
                  <div>
                    <span className="block text-2xl font-black text-gray-800">
                      {breakdownEmp.halfDays}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase">
                      Half Days
                    </span>
                  </div>
                  <div>
                    <span className="block text-2xl font-black text-gray-800">
                      {breakdownEmp.absentDays}
                    </span>
                    <span className="text-[10px] font-bold text-gray-400 uppercase">
                      Absent
                    </span>
                  </div>
                </div>
              </div>

              {/* Advance deductions — per date, mirroring the Cash Advances screen */}
              <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
                <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-black text-gray-600 uppercase tracking-wider flex justify-between rounded-t-xl">
                  <span>Advance Deductions</span>
                  <span className="text-orange-700">
                    −Rs. {fmt(breakdownEmp.advanceDeducted)}
                  </span>
                </div>
                {!breakdownEmp.advanceDetails ||
                breakdownEmp.advanceDetails.length === 0 ? (
                  <div className="p-4 text-xs font-medium text-gray-400 italic text-center">
                    No advances deducted for this period.
                  </div>
                ) : (
                  <ul className="divide-y divide-gray-50">
                    {breakdownEmp.advanceDetails.map((adv) => {
                      const deducted = Number(adv.amount || 0);
                      const original = Number(adv.originalAmount || 0);
                      const isPartial =
                        original > 0 && deducted + 0.01 < original;
                      return (
                        <li
                          key={adv.id}
                          className="p-3 px-4 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-bold text-gray-600 text-[11px] bg-gray-100 px-2.5 py-1 rounded-md whitespace-nowrap">
                              {adv.date}
                            </span>
                            {isPartial && (
                              <span className="text-[10px] font-black uppercase tracking-wider text-blue-700 bg-blue-50 border border-blue-100 px-1.5 py-0.5 rounded">
                                Partial
                              </span>
                            )}
                          </div>
                          <div className="text-right flex-shrink-0">
                            <span className="font-black text-red-600">
                              −Rs. {fmt(deducted)}
                            </span>
                            {original > 0 && (
                              <span className="block text-[10px] font-semibold text-gray-400">
                                of Rs. {fmt(original)} advance
                              </span>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>

              {/* Payment summary — what we owed, what we recovered, what we paid */}
              <div className="bg-white border border-gray-200 rounded-xl shadow-sm">
                <div className="px-4 py-3 space-y-2">
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-bold text-gray-500">
                      Gross Pay (to pay)
                    </span>
                    <span className="font-bold text-gray-800">
                      Rs. {fmt(breakdownEmp.grossPay)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-sm">
                    <span className="font-bold text-gray-500">
                      Advances Deducted
                    </span>
                    <span className="font-bold text-red-600">
                      − Rs. {fmt(breakdownEmp.advanceDeducted)}
                    </span>
                  </div>
                  <div className="border-t border-dashed border-gray-200 pt-2 flex justify-between items-center">
                    <span className="text-xs font-black text-green-900 uppercase tracking-wider">
                      Net Cash Paid
                    </span>
                    <span className="text-2xl font-black text-green-700 drop-shadow-sm">
                      Rs. {fmt(breakdownEmp.netPay)}
                    </span>
                  </div>
                </div>
              </div>

              {breakdownEmp.itemId && (
                <div className="bg-white border border-gray-200 rounded-xl shadow-sm sm:col-span-2">
                  <div className="px-4 py-2 bg-gray-50 border-b border-gray-100 text-xs font-black text-gray-600 uppercase tracking-wider">
                    Employee Signature
                  </div>
                  <div className="p-4">
                    <SignaturePad
                      value={breakdownEmp.signature}
                      onSave={handleSaveSignature}
                      saving={sigSaving}
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="shrink-0 px-4 py-3 border-t border-gray-100 bg-gray-50/60 flex justify-end">
              <button
                type="button"
                onClick={() => exportSlipPdf(breakdownEmp)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-green-700 text-white text-sm font-black hover:bg-green-800 shadow-sm"
              >
                <Download size={15} /> Download PDF
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── HISTORICAL RUN DETAILS MODAL ── */}
      {historicalRun && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="absolute inset-0 bg-black/40 backdrop-blur-sm"
            onClick={() => setHistoricalRun(null)}
          />
          <div className="relative z-10 w-full max-w-5xl rounded-[1.5rem] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
            <div className="px-6 py-5 border-b border-gray-100 flex items-center justify-between bg-gray-50/80">
              <div>
                <h3 className="text-lg font-black text-gray-900 flex items-center gap-2">
                  <CheckCircle2 size={20} className="text-blue-600" /> Locked
                  Payroll Run History
                </h3>
                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mt-1">
                  {historicalRun.period} &middot; Farm: {historicalRun.farm}{" "}
                  &middot; {historicalRun.payouts?.length || 0} Staff Paid
                </p>
              </div>
              <button
                onClick={() => setHistoricalRun(null)}
                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-white border border-gray-200 transition-colors shadow-sm bg-gray-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-6 bg-white">
              <table className="w-full text-left whitespace-nowrap bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
                <thead className="bg-gray-50 border-b border-gray-200 sticky top-0 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                  <tr>
                    <th className="py-3 px-4">Employee</th>
                    <th className="py-3 px-4 text-right">Wage/Day</th>
                    <th className="py-3 px-4 text-right">Days W</th>
                    <th className="py-3 px-4 text-right">Gross</th>
                    <th className="py-3 px-4 text-right">Advances</th>
                    <th className="py-3 px-4 text-right">Net Paid</th>
                    <th className="py-3 px-4 text-center">Breakdown</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {historicalRun.payouts?.map((emp) => (
                    <tr
                      key={emp.empId}
                      className="hover:bg-green-50/30 transition-colors"
                    >
                      <td className="py-3.5 px-4 font-bold text-gray-900 text-xs flex items-center gap-3">
                        <div className="w-7 h-7 rounded-full bg-blue-50 text-blue-700 flex items-center justify-center font-bold text-[10px] uppercase">
                          {emp.name.substring(0, 2)}
                        </div>
                        {emp.name}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs font-medium text-gray-600">
                        Rs. {fmt(emp.wagePerDay)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs font-bold text-gray-700">
                        {(emp.fullDays || 0) + (emp.halfDays || 0) / 2}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs text-gray-900 font-bold">
                        Rs. {fmt(emp.grossPay)}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs text-orange-700 font-bold">
                        {emp.advanceDeducted > 0
                          ? `Rs. ${fmt(emp.advanceDeducted)}`
                          : "—"}
                      </td>
                      <td className="py-3.5 px-4 text-right text-xs font-black text-green-700 text-[13px]">
                        Rs. {fmt(emp.netPay)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <button
                          onClick={() =>
                            setBreakdownEmp({
                              ...emp,
                              periodStart: historicalRun.startDate,
                              periodEnd: historicalRun.endDate,
                              paidOn: historicalRun.finalizedAt,
                            })
                          }
                          className="px-3 py-1.5 text-[10px] font-bold text-blue-700 bg-white border border-blue-200 rounded-lg shadow-sm hover:bg-blue-50 transition-colors uppercase tracking-wider flex items-center justify-center gap-1 mx-auto"
                        >
                          <FileCheck size={12} /> View Slip
                        </button>
                      </td>
                    </tr>
                  ))}
                  {(!historicalRun.payouts ||
                    historicalRun.payouts.length === 0) && (
                    <tr>
                      <td
                        colSpan={7}
                        className="py-12 text-center text-xs font-bold text-gray-400"
                      >
                        No staff found for this specific run.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

const thStyle = (align = "left", width) => ({
  padding: "10px 18px",
  fontSize: "10.5px",
  fontWeight: 800,
  color: "#6b7a6b",
  textTransform: "uppercase",
  letterSpacing: "0.7px",
  textAlign: align,
  ...(width ? { width } : {}),
});

const tdStyle = (width) => ({
  padding: "14px 18px",
  verticalAlign: "middle",
  ...(width ? { width } : {}),
});

const pageBtn = (active) => ({
  width: "28px",
  height: "28px",
  borderRadius: "7px",
  border: active ? "none" : "1.5px solid #e5e7eb",
  background: active ? "linear-gradient(135deg, #16a34a, #15803d)" : "#fff",
  color: active ? "#fff" : "#6b7280",
  fontSize: "12px",
  fontWeight: 800,
  cursor: "pointer",
  display: "flex",
  alignItems: "center",
  justifycontent: "center",
  fontFamily: "'Nunito', sans-serif",
  boxShadow: active ? "0 2px 8px rgba(22,163,74,0.3)" : "none",
});
