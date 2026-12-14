// src/services/api.js

const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/$/,
  "",
);

const AUTH_STORAGE_KEY = "mrfarm_auth";

const readStoredAuth = (storage) => {
  if (typeof window === "undefined" || !storage) {
    return null;
  }

  try {
    const raw = storage.getItem(AUTH_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

export const getStoredAuth = () => {
  return (
    readStoredAuth(window.sessionStorage) || readStoredAuth(window.localStorage)
  );
};

export const saveStoredAuth = ({ username, password, remember = false }) => {
  if (typeof window === "undefined") {
    return;
  }

  const payload = JSON.stringify({ username, password });
  const targetStorage = remember ? window.localStorage : window.sessionStorage;
  const otherStorage = remember ? window.sessionStorage : window.localStorage;

  targetStorage.setItem(AUTH_STORAGE_KEY, payload);
  otherStorage.removeItem(AUTH_STORAGE_KEY);
};

export const clearStoredAuth = () => {
  if (typeof window === "undefined") {
    return;
  }

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  window.sessionStorage.removeItem(AUTH_STORAGE_KEY);
};

export const getAuthCredentials = () => {
  const stored = getStoredAuth();
  const username = stored?.username || import.meta.env.VITE_API_USER || "admin";
  const password =
    stored?.password || import.meta.env.VITE_API_PASS || "admin123";

  return { username, password };
};

// Helper function to generate headers with Basic Auth
export const getHeaders = () => {
  const { username, password } = getAuthCredentials();
  const headers = new Headers();
  headers.set("Authorization", "Basic " + btoa(`${username}:${password}`));
  headers.set("Content-Type", "application/json");
  return headers;
};

export const loginWithCredentials = async ({
  username,
  password,
  remember = false,
}) => {
  const headers = new Headers();
  headers.set("Authorization", "Basic " + btoa(`${username}:${password}`));

  const response = await fetch(`${BASE_URL}/ping`, {
    method: "GET",
    headers,
  });

  if (!response.ok) {
    throw new Error("Invalid username or password");
  }

  saveStoredAuth({ username, password, remember });
  return true;
};

const unwrapApiData = (payload) => {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (payload && typeof payload === "object" && "data" in payload) {
    return payload.data;
  }
  return payload;
};

const normalizeCashewSale = (record) => {
  if (!record || typeof record !== "object") {
    return record;
  }

  const normalized = { ...record };

  if ("labor_cost" in normalized && !("laborCost" in normalized)) {
    normalized.laborCost = normalized.labor_cost;
  }

  return normalized;
};

const normalizeGeneralExpenseRecord = (record) => {
  if (!record || typeof record !== "object") {
    return record;
  }

  const normalized = { ...record };

  if ("main_labor" in normalized && !("mainLabor" in normalized))
    normalized.mainLabor = normalized.main_labor;
  if ("food_expenses" in normalized && !("foodExpenses" in normalized))
    normalized.foodExpenses = normalized.food_expenses;
  if ("tractor_driver" in normalized && !("tractorDriver" in normalized))
    normalized.tractorDriver = normalized.tractor_driver;
  if ("bill_amount" in normalized && !("billAmount" in normalized))
    normalized.billAmount = normalized.bill_amount;
  if ("units_used" in normalized && !("unitsUsed" in normalized))
    normalized.unitsUsed = normalized.units_used;
  if ("rate_per_liter" in normalized && !("ratePerLiter" in normalized))
    normalized.ratePerLiter = normalized.rate_per_liter;
  if ("total_cost" in normalized && !("totalCost" in normalized))
    normalized.totalCost = normalized.total_cost;
  if ("cheque_no" in normalized && !("chequeNo" in normalized))
    normalized.chequeNo = normalized.cheque_no;
  if ("cheque_date" in normalized && !("chequeDate" in normalized))
    normalized.chequeDate = normalized.cheque_date;
  if ("permanent_labor_cost" in normalized && !("permanentLaborCost" in normalized))
    normalized.permanentLaborCost = normalized.permanent_labor_cost;
  if ("meter_id" in normalized && !("meterId" in normalized))
    normalized.meterId = normalized.meter_id;
  if ("start_date" in normalized && !("startDate" in normalized))
    normalized.startDate = normalized.start_date;
  if ("end_date" in normalized && !("endDate" in normalized))
    normalized.endDate = normalized.end_date;
  if ("meter_start" in normalized && !("meterStart" in normalized))
    normalized.meterStart = normalized.meter_start;
  if ("meter_end" in normalized && !("meterEnd" in normalized))
    normalized.meterEnd = normalized.meter_end;
  if ("fuel_type" in normalized && !("fuelType" in normalized))
    normalized.fuelType = normalized.fuel_type;

  return normalized;
};

// --- COCONUT SALES ENDPOINTS ---

export const getCoconutSales = async (farm) => {
  try {
    const url =
      farm && farm !== "All"
        ? `${BASE_URL}/sales/coconuts?farm=${farm}`
        : `${BASE_URL}/sales/coconuts`;

    const response = await fetch(url, { method: "GET", headers: getHeaders() });
    if (!response.ok) throw new Error("Failed to fetch coconut sales");
    return unwrapApiData(await response.json()) || [];
  } catch (error) {
    console.error("API Error (getCoconutSales):", error);
    throw error;
  }
};

export const createCoconutSale = async (saleData) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/coconuts`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(saleData),
    });
    if (!response.ok) throw new Error("Failed to create record");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (createCoconutSale):", error);
    throw error;
  }
};

export const updateCoconutSale = async (id, saleData) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/coconuts/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(saleData),
    });
    if (!response.ok) throw new Error("Failed to update record");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (updateCoconutSale):", error);
    throw error;
  }
};

export const deleteCoconutSale = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/coconuts/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to delete record");
    return true;
  } catch (error) {
    console.error("API Error (deleteCoconutSale):", error);
    throw error;
  }
};

// --- CASHEW SALES ENDPOINTS ---

export const getCashewSales = async (year) => {
  try {
    const url = year
      ? `${BASE_URL}/sales/cashews?year=${year}`
      : `${BASE_URL}/sales/cashews`;

    const response = await fetch(url, { method: "GET", headers: getHeaders() });
    if (!response.ok) throw new Error("Failed to fetch cashew sales");
    const data = unwrapApiData(await response.json()) || [];
    return Array.isArray(data) ? data.map(normalizeCashewSale) : data;
  } catch (error) {
    console.error("API Error (getCashewSales):", error);
    throw error;
  }
};

export const createCashewSale = async (saleData) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/cashews`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(saleData),
    });
    if (!response.ok) throw new Error("Failed to create record");
    return normalizeCashewSale(unwrapApiData(await response.json()) || {});
  } catch (error) {
    console.error("API Error (createCashewSale):", error);
    throw error;
  }
};

export const updateCashewSale = async (id, saleData) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/cashews/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(saleData),
    });
    if (!response.ok) throw new Error("Failed to update record");
    return normalizeCashewSale(unwrapApiData(await response.json()) || {});
  } catch (error) {
    console.error("API Error (updateCashewSale):", error);
    throw error;
  }
};

export const deleteCashewSale = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/cashews/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to delete record");
    return true;
  } catch (error) {
    console.error("API Error (deleteCashewSale):", error);
    throw error;
  }
};

// --- OTHER INCOME ENDPOINTS ---

export const getOtherIncomes = async (farm) => {
  try {
    const url =
      farm && farm !== "All"
        ? `${BASE_URL}/sales/other?farm=${farm}`
        : `${BASE_URL}/sales/other`;

    const response = await fetch(url, { method: "GET", headers: getHeaders() });
    if (!response.ok) throw new Error("Failed to fetch other incomes");
    return unwrapApiData(await response.json()) || [];
  } catch (error) {
    console.error("API Error (getOtherIncomes):", error);
    throw error;
  }
};

export const createOtherIncome = async (data) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/other`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Failed to create record");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (createOtherIncome):", error);
    throw error;
  }
};

export const updateOtherIncome = async (id, data) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/other/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Failed to update record");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (updateOtherIncome):", error);
    throw error;
  }
};

export const deleteOtherIncome = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/sales/other/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to delete record");
    return true;
  } catch (error) {
    console.error("API Error (deleteOtherIncome):", error);
    throw error;
  }
};

// --- HR: EMPLOYEES ENDPOINTS ---

export const getEmployees = async (farm, status = "active") => {
  try {
    const params = [];
    if (status) params.push(`status=${status}`);
    if (farm && farm !== "All") params.push(`farm=${farm}`);
    let url = `${BASE_URL}/hr/employees${params.length ? '?' + params.join('&') : ''}`;

    const response = await fetch(url, { method: "GET", headers: getHeaders() });
    if (!response.ok) throw new Error("Failed to fetch employees");
    return unwrapApiData(await response.json()) || [];
  } catch (error) {
    console.error("API Error (getEmployees):", error);
    throw error;
  }
};

export const createEmployee = async (employeeData) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/employees`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(employeeData),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to create employee");
    }
    return unwrapApiData(payload) || {};
  } catch (error) {
    console.error("API Error (createEmployee):", error);
    throw error;
  }
};

export const updateEmployee = async (id, employeeData) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(employeeData),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to update employee");
    }
    return unwrapApiData(payload) || {};
  } catch (error) {
    console.error("API Error (updateEmployee):", error);
    throw error;
  }
};

export const getEmployeeSalaryHistory = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/salary-history`, {
      headers: getHeaders(),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to fetch salary history");
    }
    return unwrapApiData(payload) || { history: [] };
  } catch (error) {
    console.error("API Error (getEmployeeSalaryHistory):", error);
    throw error;
  }
};

export const addSalaryAdjustment = async (id, data) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/salary-history`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to record salary adjustment");
    }
    return unwrapApiData(payload) || {};
  } catch (error) {
    console.error("API Error (addSalaryAdjustment):", error);
    throw error;
  }
};

export const deleteEmployee = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/employees/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to delete employee");
    return true;
  } catch (error) {
    console.error("API Error (deleteEmployee):", error);
    throw error;
  }
};

export const markHarvestAttendanceBulk = async ({ date, farm, saleId, records }) => {
  try {
    const body = {
      date,
      mode: "merge",
      records: records.map((r) => ({
        empId: r.employeeId,
        status: r.status,
        locationWorked: farm,
        taskType: r.status === "absent" ? null : `${farm} Coconut Harvest`,
        isHarvestDay: r.status === "absent" ? 0 : 1,
        linkedSaleId: r.status === "absent" ? null : saleId,
      })),
    };
    const response = await fetch(`${BASE_URL}/hr/attendance/bulk`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to mark harvest attendance");
    }
    return unwrapApiData(payload) || {};
  } catch (error) {
    console.error("API Error (markHarvestAttendanceBulk):", error);
    throw error;
  }
};

// --- ATTENDANCE ENDPOINTS ---

export const getAttendance = async (date, farm) => {
  try {
    const q = `?date=${encodeURIComponent(date)}${farm ? `&farm=${encodeURIComponent(farm)}` : ""}`;
    const response = await fetch(`${BASE_URL}/hr/attendance${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch attendance");
    const data = unwrapApiData(await response.json()) || [];
    // Each employee may have 0, 1, or 2+ segments for the day (a day can be
    // split across more than one location, e.g. half at MR1 + half at MR2).
    return Array.isArray(data)
      ? data.map((r) => ({
          employeeId: r.employee_id ?? r.employeeId ?? null,
          name: r.name,
          role: r.role ?? null,
          farm: r.home_farm ?? r.farm,
          home_farm: r.home_farm ?? r.farm,
          wagePerDay: r.wage_per_day ?? r.wagePerDay ?? 0,
          segments: Array.isArray(r.segments)
            ? r.segments.map((s) => ({
                attendanceId: s.attendance_id ?? s.attendanceId ?? null,
                status: s.status,
                locationWorked: s.location_worked ?? s.locationWorked ?? null,
                taskType: s.task_type ?? s.taskType ?? null,
                isHarvestDay: Number(s.is_harvest_day ?? s.isHarvestDay ?? 0),
                linkedSaleId: s.linked_sale_id ?? s.linkedSaleId ?? null,
              }))
            : [],
        }))
      : [];
  } catch (error) {
    console.error("API Error (getAttendance):", error);
    throw error;
  }
};

export const saveAttendanceBulk = async (date, records) => {
  try {
    const body = { date, records };
    const response = await fetch(`${BASE_URL}/hr/attendance/bulk`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(body),
    });
    if (!response.ok) throw new Error("Failed to save attendance bulk");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (saveAttendanceBulk):", error);
    throw error;
  }
};

export const getAttendanceHistory = async (employeeId, startDate, endDate) => {
  try {
    const q = `?employeeId=${encodeURIComponent(employeeId)}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(endDate)}`;
    const response = await fetch(`${BASE_URL}/hr/attendance/history${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch attendance history");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (getAttendanceHistory):", error);
    throw error;
  }
};

// Attendance summary for ALL employees over a farm + date window.
export const getAttendanceSummary = async (farm, startDate, endDate) => {
  try {
    const params = [
      `startDate=${encodeURIComponent(startDate)}`,
      `endDate=${encodeURIComponent(endDate)}`,
    ];
    if (farm && farm !== "All") params.push(`farm=${encodeURIComponent(farm)}`);
    const response = await fetch(
      `${BASE_URL}/hr/attendance/summary?${params.join("&")}`,
      { method: "GET", headers: getHeaders() },
    );
    if (!response.ok) throw new Error("Failed to fetch attendance summary");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (getAttendanceSummary):", error);
    throw error;
  }
};

// Full per-employee history (attendance + advances + payroll) in a date window.
export const getEmployeeHistory = async (id, { from, to } = {}) => {
  try {
    const params = [];
    if (from) params.push(`from=${encodeURIComponent(from)}`);
    if (to) params.push(`to=${encodeURIComponent(to)}`);
    const q = params.length ? `?${params.join("&")}` : "";
    const response = await fetch(`${BASE_URL}/hr/employees/${id}/history${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch employee history");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (getEmployeeHistory):", error);
    throw error;
  }
};

export const updateAttendance = async (attendanceId, data) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/attendance/${attendanceId}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(data),
    });
    if (!response.ok) throw new Error("Failed to update attendance");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (updateAttendance):", error);
    throw error;
  }
};

// --- ADVANCES (HR) ENDPOINTS ---

export const getAdvances = async (params = {}) => {
  try {
    const qs = [];
    if (params.status) qs.push(`status=${encodeURIComponent(params.status)}`);
    if (params.empId) qs.push(`empId=${encodeURIComponent(params.empId)}`);
    const q = qs.length ? `?${qs.join("&")}` : "";
    const response = await fetch(`${BASE_URL}/hr/advances${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch advances");
    const raw = unwrapApiData(await response.json()) || [];
    // Normalize backend fields to frontend-friendly shape
    if (!Array.isArray(raw)) return [];
    return raw.map((r) => ({
      id: String(r.id ?? r.advance_id ?? r._id ?? ""),
      empId: String(r.employee_id ?? r.empId ?? r.employeeId ?? ""),
      name: r.employee_name ?? r.name ?? r.employeeName ?? "",
      role: r.role ?? r.job_role ?? "",
      date: r.date || r.created_at || "",
      amount:
        typeof r.amount === "string" ? parseFloat(r.amount) : (r.amount ?? 0),
      repaidAmount: Number(r.repaid_amount ?? r.repaidAmount ?? 0),
      status:
        (r.status || "").toString().toLowerCase() === "deducted"
          ? "Deducted"
          : (r.status || "").toString().toLowerCase() === "unpaid"
            ? "Unpaid"
            : r.status || "",
      chequeNo: r.cheque_no ?? r.chequeNo ?? null,
      chequeDate: r.cheque_date ?? r.chequeDate ?? null,
      notes: r.notes ?? "",
    }));
  } catch (error) {
    console.error("API Error (getAdvances):", error);
    throw error;
  }
};

export const createAdvance = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/advances`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error("Failed to create advance");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (createAdvance):", error);
    throw error;
  }
};

export const updateAdvance = async (id, payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/advances/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error(await parseApiError(response, "Failed to update advance"));
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (updateAdvance):", error);
    throw error;
  }
};

// --- PAYROLL ENDPOINTS ---

export const getPayrollPreview = async ({ startDate, endDate, farm, payFrequency }) => {
  try {
    const qs = [];
    if (startDate) qs.push(`startDate=${encodeURIComponent(startDate)}`);
    if (endDate) qs.push(`endDate=${encodeURIComponent(endDate)}`);
    if (farm) qs.push(`farm=${encodeURIComponent(farm)}`);
    if (payFrequency) qs.push(`payFrequency=${encodeURIComponent(payFrequency)}`);
    const q = qs.length ? `?${qs.join("&")}` : "";

    const response = await fetch(`${BASE_URL}/hr/payroll/preview${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch payroll preview");

    const payload = unwrapApiData(await response.json()) || {};
    const payouts = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.payouts)
        ? payload.payouts
        : [];

    return payouts.map((row) => ({
      empId: String(
        row.empId ?? row.employee_id ?? row.employeeId ?? row.id ?? "",
      ),
      name: row.name ?? row.employee_name ?? row.employeeName ?? "",
      role: row.role ?? row.job_role ?? "",
      farm: row.farm ?? row.homeFarm ?? "",

      wagePerDay: Number(
        row.wagePerDay ?? row.wage ?? row.base_wage ?? row.wage_per_day ?? 0,
      ),

      basicRate: Number(row.basicRate ?? 0),
      basicPay: Number(row.basicPay ?? 0),
      allowancePay: Number(row.allowancePay ?? 0),

      fullDays: Number(row.fullDays ?? 0),
      halfDays: Number(row.halfDays ?? 0),
      absentDays: Number(row.absentDays ?? 0),

      grossPay: Number(row.gross ?? row.grossPay ?? 0),
      advanceDeducted: Number(row.advanceDeducted ?? 0),
      advanceOutstanding: Number(
        row.advanceOutstanding ?? row.advanceDeducted ?? 0,
      ),
      advanceDetails: Array.isArray(row.advanceDetails) ? row.advanceDetails : [],
      netPay: Number(row.netPay ?? row.net_pay ?? 0),

      isFinalized: Boolean(row.isFinalized),
      paidFrom: row.paidFrom ?? null,
      paidTo: row.paidTo ?? null,

      harvestDays: Number(row.harvestDays ?? 0),
      harvestLaborCost: Number(row.harvestLaborCost ?? 0),
    }));
  } catch (error) {
    console.error("API Error (getPayrollPreview):", error);
    throw error;
  }
};

export const finalizePayroll = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/payroll/finalize`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error("Failed to finalize payroll");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (finalizePayroll):", error);
    throw error;
  }
};

// Batch-driven poultry payroll: preview computes each poultry worker's pay for
// a batch (monthly salary × batch-days ÷ 30, less advances). Finalize records a
// real payroll run tagged to the batch.
export const getBatchPayrollPreview = async (batchId) => {
  try {
    const response = await fetch(
      `${BASE_URL}/hr/payroll/batch/preview?batchId=${encodeURIComponent(batchId)}`,
      { method: "GET", headers: getHeaders() },
    );
    if (!response.ok) throw new Error("Failed to fetch batch payroll preview");
    const payload = unwrapApiData(await response.json()) || {};
    const payouts = Array.isArray(payload.payouts) ? payload.payouts : [];
    return {
      batch: payload.batch || {},
      startDate: payload.startDate ?? "",
      endDate: payload.endDate ?? "",
      days: Number(payload.days ?? 0),
      basicRate: Number(payload.basicRate ?? 0),
      payouts: payouts.map((row) => ({
        empId: String(row.empId ?? row.employee_id ?? row.id ?? ""),
        name: row.name ?? row.employee_name ?? "",
        monthlySalary: Number(row.monthlySalary ?? 0),
        wagePerDay: Number(row.wagePerDay ?? 0),
        days: Number(row.days ?? row.attendanceDays ?? 0),
        attendanceDays: Number(row.attendanceDays ?? row.days ?? 0),
        totalGross: Number(row.totalGross ?? 0),
        paidGross: Number(row.paidGross ?? 0),
        basicPay: Number(row.basicPay ?? 0),
        allowancePay: Number(row.allowancePay ?? 0),
        grossPay: Number(row.grossPay ?? 0),
        advanceDeducted: Number(row.advanceDeducted ?? 0),
        advanceOutstanding: Number(row.advanceOutstanding ?? 0),
        advanceDetails: Array.isArray(row.advanceDetails) ? row.advanceDetails : [],
        netPay: Number(row.netPay ?? 0),
        alreadyPaid: Boolean(row.alreadyPaid),
        paidNet: row.paidNet == null ? null : Number(row.paidNet),
        paidAdvance: Number(row.paidAdvance ?? 0),
        paidBasic: Number(row.paidBasic ?? 0),
        paidAllowance: Number(row.paidAllowance ?? 0),
        itemId: row.itemId ?? null,
        signature: row.signature ?? null,
        signedAt: row.signedAt ?? row.signed_at ?? null,
      })),
    };
  } catch (error) {
    console.error("API Error (getBatchPayrollPreview):", error);
    throw error;
  }
};

export const finalizeBatchPayroll = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/payroll/batch/finalize`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await response.json();
    if (!response.ok || data?.success === false) {
      throw new Error(data?.error?.message || "Failed to run batch payroll");
    }
    return unwrapApiData(data) || {};
  } catch (error) {
    console.error("API Error (finalizeBatchPayroll):", error);
    throw error;
  }
};

export const getPayrollRunDetails = async (id) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/payroll/history/${id}`, { method: "GET", headers: getHeaders() });
    if (!response.ok) throw new Error("Failed to fetch payroll run details");
    const payload = unwrapApiData(await response.json()) || {};
    const payouts = Array.isArray(payload.payouts) ? payload.payouts : [];

    return {
      run: payload.run || {},
      payouts: payouts.map((row) => ({
        empId: String(row.empId ?? row.employee_id ?? row.employeeId ?? row.id ?? ""),
        name: row.name ?? row.employee_name ?? row.employeeName ?? "",
        role: row.role ?? row.job_role ?? "",
        farm: row.employee_farm ?? row.farm ?? row.homeFarm ?? "",

        wagePerDay: Number(row.wage ?? row.base_wage ?? row.wage_per_day ?? row.wagePerDay ?? 0),

        basicRate: Number(row.basicRate ?? 0),
        basicPay: Number(row.basicPay ?? 0),
        allowancePay: Number(row.allowancePay ?? 0),
        homeFarm: row.homeFarm ?? row.home_farm ?? "",

        fullDays: Number(row.fullDays ?? 0),
        halfDays: Number(row.halfDays ?? 0),
        absentDays: Number(row.absentDays ?? 0),

        grossPay: Number(row.gross ?? row.grossPay ?? 0),
        advanceDeducted: Number(row.advanceDeducted ?? 0),
        advanceDetails: Array.isArray(row.advanceDetails) ? row.advanceDetails : [],
        netPay: Number(row.netPay ?? row.net_pay ?? 0),
        itemId: row.itemId ?? row.item_id ?? null,
        signature: row.signature ?? null,
        signedAt: row.signedAt ?? row.signed_at ?? null,
      }))
    };
  } catch (error) {
    console.error("API Error (getPayrollRunDetails):", error);
    throw error;
  }
};

// Save (or clear with null/empty) a drawn employee signature on a payslip item.
// Undo one settled salary payment: hands back the advances it deducted and
// removes the payslip, so the employee can be paid again correctly.
export const undoPayrollPayment = async (itemId) => {
  const response = await fetch(`${BASE_URL}/hr/payroll/items/${itemId}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to undo payment"));
  return unwrapApiData(await response.json()) || {};
};

export const savePayslipSignature = async (itemId, signature) => {
  const response = await fetch(`${BASE_URL}/hr/payroll/items/${itemId}/signature`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ signature }),
  });
  const data = await response.json();
  if (!response.ok || data?.success === false) {
    throw new Error(data?.error?.message || "Failed to save signature");
  }
  return unwrapApiData(data) || {};
};

export const getPayrollHistory = async ({ year, farm }) => {
  try {
    const qs = [];
    if (year) qs.push(`year=${encodeURIComponent(year)}`);
    if (farm) qs.push(`farm=${encodeURIComponent(farm)}`);
    const q = qs.length ? `?${qs.join("&")}` : "";

    const response = await fetch(`${BASE_URL}/hr/payroll/history${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch payroll history");

    const payload = unwrapApiData(await response.json()) || [];
    const historyRows = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.data)
        ? payload.data
        : [];
    return historyRows.map((row) => {
      const startDate = row.start_date ?? row.startDate ?? ""; // ← was only checking startDate
      const endDate = row.end_date ?? row.endDate ?? ""; // ← was only checking endDate

      return {
        id: String(row.id ?? ""),
        period: startDate && endDate ? `${startDate} to ${endDate}` : "",
        farm: row.farm ?? "",
        employeeCount: Number(row.employee_count ?? row.employeeCount ?? 0), // ← was missing employee_count
        totalGross: Number(row.total_gross ?? row.totalGross ?? 0),
        totalBasic: Number(row.total_basic ?? row.totalBasic ?? 0),
        totalAllowance: Number(row.total_allowance ?? row.totalAllowance ?? 0),
        totalDeductions: Number(
          row.total_deductions ?? row.totalDeductions ?? 0,
        ),
        totalNet: Number(
          row.total_net_paid ?? row.totalNet ?? row.total_net ?? 0,
        ), // ← was missing total_net_paid
        finalizedAt: row.finalized_at ?? row.finalizedAt ?? "", // ← was missing finalized_at
        startDate,
        endDate,
      };
    });
  } catch (error) {
    console.error("API Error (getPayrollHistory):", error);
    throw error;
  }
};

// NEW — add to api.js after getPayrollHistory
export const getFinalizedEmployees = async ({ farm, startDate, endDate }) => {
  try {
    const qs = [];
    if (farm) qs.push(`farm=${encodeURIComponent(farm)}`);
    if (startDate) qs.push(`startDate=${encodeURIComponent(startDate)}`);
    if (endDate) qs.push(`endDate=${encodeURIComponent(endDate)}`);
    const q = qs.length ? `?${qs.join("&")}` : "";

    const response = await fetch(`${BASE_URL}/hr/payroll/finalized${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    console.log("getFinalizedEmployees response status:", response);

    // If endpoint doesn't exist yet (404), return empty — fall back to sessionStorage
    if (response.status === 404) return [];
    if (!response.ok) throw new Error("Failed to fetch finalized employees");

    const json = await response.json();
    const payload = json?.data ?? unwrapApiData(json) ?? [];
    const rows = Array.isArray(payload) ? payload : [];

    // Expecting: [{ empId: 1 }, { empId: 3 }] or [{ emp_id: 1 }]
    return rows
      .map((row) =>
        String(
          row.empId ?? row.emp_id ?? row.employeeId ?? row.employee_id ?? "",
        ),
      )
      .filter(Boolean);
  } catch {
    return []; // Always degrade gracefully
  }
};

// --- MANAGER SALARY ENDPOINTS ---

export const getManagerSalaries = async (year) => {
  try {
    const q = year ? `?year=${encodeURIComponent(year)}` : "";
    const response = await fetch(`${BASE_URL}/hr/manager-salary${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch manager salaries");

    const payload = unwrapApiData(await response.json()) || [];
    const rows = Array.isArray(payload)
      ? payload
      : Array.isArray(payload.data)
        ? payload.data
        : [];

    return rows.map((row) => ({
      id: String(row.id ?? row.manager_salary_id ?? row.managerSalaryId ?? ""),
      empId: String(row.empId ?? row.employee_id ?? row.employeeId ?? ""),
      employeeName: row.employee_name ?? row.employeeName ?? row.name ?? "",
      month: Number(row.month ?? 0),
      year: Number(row.year ?? year ?? 0),
      amount: Number(row.amount ?? 0),
      chequeNo: row.chequeNo ?? row.cheque_no ?? "",
      chequeDate: row.chequeDate ?? row.cheque_date ?? null,
      createdAt: row.created_at ?? row.createdAt ?? "",
    }));
  } catch (error) {
    console.error("API Error (getManagerSalaries):", error);
    throw error;
  }
};

export const createManagerSalary = async (payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/manager-salary`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error("Failed to create manager salary");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (createManagerSalary):", error);
    throw error;
  }
};

export const updateManagerSalary = async (id, payload) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/manager-salary/${id}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error("Failed to update manager salary");
    return unwrapApiData(await response.json()) || {};
  } catch (error) {
    console.error("API Error (updateManagerSalary):", error);
    throw error;
  }
};

// --- BASIC SALARY RATE (EPF/ETF split) ---

export const getBasicRate = async () => {
  try {
    const response = await fetch(`${BASE_URL}/hr/basic-rate`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch basic rate");
    const payload = unwrapApiData(await response.json()) || {};
    return {
      current: Number(payload.current ?? 0),
      history: Array.isArray(payload.history)
        ? payload.history.map((r) => ({
            id: String(r.id ?? ""),
            basicPerDay: Number(r.basic_per_day ?? r.basicPerDay ?? 0),
            effectiveFrom: r.effective_from ?? r.effectiveFrom ?? "",
            createdAt: r.created_at ?? r.createdAt ?? "",
          }))
        : [],
    };
  } catch (error) {
    console.error("API Error (getBasicRate):", error);
    throw error;
  }
};

export const createBasicRate = async ({ basicPerDay, effectiveFrom }) => {
  try {
    const response = await fetch(`${BASE_URL}/hr/basic-rate`, {
      method: "POST",
      headers: getHeaders(),
      body: JSON.stringify({ basicPerDay, effectiveFrom }),
    });
    const payload = await response.json();
    if (!response.ok) {
      throw new Error(payload?.error?.message || "Failed to save basic rate");
    }
    return unwrapApiData(payload) || {};
  } catch (error) {
    console.error("API Error (createBasicRate):", error);
    throw error;
  }
};

// --- SALARY / EPF REPORT ---

export const getSalaryReport = async ({ month, year, farm } = {}) => {
  try {
    const qs = [];
    if (month) qs.push(`month=${encodeURIComponent(month)}`);
    if (year) qs.push(`year=${encodeURIComponent(year)}`);
    if (farm) qs.push(`farm=${encodeURIComponent(farm)}`);
    const q = qs.length ? `?${qs.join("&")}` : "";

    const response = await fetch(`${BASE_URL}/hr/salary-report${q}`, {
      method: "GET",
      headers: getHeaders(),
    });
    if (!response.ok) throw new Error("Failed to fetch salary report");
    const payload = unwrapApiData(await response.json()) || {};
    return {
      month: Number(payload.month ?? month ?? 0),
      year: Number(payload.year ?? year ?? 0),
      farm: payload.farm ?? farm ?? "all",
      basicRate: Number(payload.basicRate ?? 0),
      rows: Array.isArray(payload.rows)
        ? payload.rows.map((r) => ({
            empId: String(r.empId ?? ""),
            name: r.name ?? "",
            role: r.role ?? "",
            farm: r.farm ?? "",
            grossPay: Number(r.grossPay ?? 0),
            basicPay: Number(r.basicPay ?? 0),
            allowancePay: Number(r.allowancePay ?? 0),
            netPay: Number(r.netPay ?? 0),
          }))
        : [],
      totals: {
        gross: Number(payload.totals?.gross ?? 0),
        basic: Number(payload.totals?.basic ?? 0),
        allowance: Number(payload.totals?.allowance ?? 0),
        net: Number(payload.totals?.net ?? 0),
      },
    };
  } catch (error) {
    console.error("API Error (getSalaryReport):", error);
    throw error;
  }
};

// --- POULTRY MANAGEMENT ENDPOINTS ---

// --- POULTRY: INVESTOR ENDPOINTS ---

export const getInvestors = async () => {
  const response = await fetch(`${BASE_URL}/poultry/investors`, {
    headers: getHeaders(),
  });
  return unwrapApiData(await response.json()) || [];
};

export const getInvestorById = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/investors/${id}`, {
    headers: getHeaders(),
  });
  return unwrapApiData(await response.json()) || {};
};

export const createInvestor = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/investors`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  return unwrapApiData(await response.json()) || {};
};

// --- POULTRY: BATCH ENDPOINTS ---

export const getPoultryBatches = async (status = "active") => {
  const response = await fetch(`${BASE_URL}/poultry/batches?status=${status}`, {
    headers: getHeaders(),
  });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryBatch = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/batches`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create batch");
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryBatch = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/batches/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update batch");
  return unwrapApiData(await response.json()) || {};
};

// Finalise a batch: records the net amount received and marks it completed.
export const completePoultryBatch = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/batches/${id}/complete`, {
    method: "POST",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to complete batch"));
  return unwrapApiData(await response.json()) || {};
};

// --- POULTRY: FEED ENDPOINTS ---

export const getPoultryFeed = async (batchId) => {
  const url = batchId
    ? `${BASE_URL}/poultry/feed?batchId=${batchId}`
    : `${BASE_URL}/poultry/feed`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryFeed = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/feed`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to record feed");
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryFeed = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update feed"));
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryFeed = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to delete feed record"));
  return true;
};

// --- POULTRY: SALES ENDPOINTS ---

export const getPoultrySales = async (batchId) => {
  const url = batchId
    ? `${BASE_URL}/poultry/sales?batchId=${batchId}`
    : `${BASE_URL}/poultry/sales`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultrySale = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/sales`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to record sale");
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultrySale = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/sales/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update sale");
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultrySale = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/sales/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete sale record");
  return true;
};

// --- POULTRY: MEDICINE ENDPOINTS ---

export const getPoultryMedicine = async (batchId) => {
  const url = batchId
    ? `${BASE_URL}/poultry/medicine?batchId=${batchId}`
    : `${BASE_URL}/poultry/medicine`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryMedicine = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to record medicine"));
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryMedicine = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update medicine"));
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryMedicine = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to delete medicine record"));
  return true;
};

// --- POULTRY: FEED & MEDICINE USAGE / STOCK ---

const parseApiError = async (response, fallback) => {
  try {
    const payload = await response.json();
    return payload?.error?.message || fallback;
  } catch {
    return fallback;
  }
};

export const getPoultryFeedStock = async (batchId) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/stock?batchId=${batchId}`, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const getPoultryFeedUsage = async (batchId) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/usage?batchId=${batchId}`, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryFeedUsage = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/usage`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to record feed usage"));
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryFeedUsage = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/usage/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update feed usage"));
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryFeedUsage = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/feed/usage/${id}`, { method: "DELETE", headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to delete feed usage record");
  return true;
};

export const getPoultryMedicineStock = async (batchId) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/stock?batchId=${batchId}`, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const getPoultryMedicineUsage = async (batchId) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/usage?batchId=${batchId}`, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryMedicineUsage = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/usage`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to record medicine usage"));
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryMedicineUsage = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/usage/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update medicine usage"));
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryMedicineUsage = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/medicine/usage/${id}`, { method: "DELETE", headers: getHeaders() });
  if (!response.ok) throw new Error("Failed to delete medicine usage record");
  return true;
};

// --- POULTRY: MORTALITY ENDPOINTS ---

export const getPoultryMortality = async (batchId, date) => {
  let url = `${BASE_URL}/poultry/mortality`;
  const params = [];
  if (batchId) params.push(`batchId=${batchId}`);
  if (date) params.push(`date=${date}`);
  if (params.length) url += `?${params.join("&")}`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const savePoultryMortality = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/mortality`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to save mortality");
  return unwrapApiData(await response.json()) || [];
};

export const updatePoultryMortality = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/mortality/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update mortality");
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryMortality = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/mortality/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete mortality");
  return unwrapApiData(await response.json()) || {};
};

// --- POULTRY: EXPENSES ENDPOINTS ---

export const getPoultryExpenses = async (batchId) => {
  let url = `${BASE_URL}/poultry/expenses`;
  if (batchId) url += `?batchId=${batchId}`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultryExpense = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/expenses`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create expense");
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultryExpense = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/expenses/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update expense");
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultryExpense = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/expenses/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete expense");
  return true;
};

// --- POULTRY: SUPPLIER EXPENSES ENDPOINTS ---

export const getPoultrySupplierExpenses = async (batchId) => {
  let url = `${BASE_URL}/poultry/supplier-expenses`;
  if (batchId) url += `?batchId=${batchId}`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createPoultrySupplierExpense = async (data) => {
  const response = await fetch(`${BASE_URL}/poultry/supplier-expenses`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create supplier expense");
  return unwrapApiData(await response.json()) || {};
};

export const updatePoultrySupplierExpense = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/supplier-expenses/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update supplier expense");
  return unwrapApiData(await response.json()) || {};
};

export const deletePoultrySupplierExpense = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/supplier-expenses/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete supplier expense");
  return true;
};

// --- POULTRY: SETTLEMENT ENDPOINT ---

export const getPoultrySettlement = async (batchId) => {
  const response = await fetch(
    `${BASE_URL}/poultry/settlement?batchId=${batchId}`,
    { headers: getHeaders() },
  );
  return unwrapApiData(await response.json());
};

// --- POULTRY: INVESTOR DELETE ---

export const deleteInvestor = async (id) => {
  const response = await fetch(`${BASE_URL}/poultry/investors/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete investor");
  return true;
};

export const updateInvestor = async (id, data) => {
  const response = await fetch(`${BASE_URL}/poultry/investors/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update investor");
  return unwrapApiData(await response.json()) || {};
};

// --- OPERATIONS: FERTILIZER ENDPOINTS ---

export const getFertilizers = async (farm, year) => {
  let url = `${BASE_URL}/fertilizer?`;
  if (farm && farm !== "All") url += `farm=${farm}&`;
  if (year) url += `year=${year}`;

  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const getFertilizerDue = async () => {
  const response = await fetch(`${BASE_URL}/fertilizer/due`, {
    headers: getHeaders(),
  });
  return unwrapApiData(await response.json()) || [];
};

export const createFertilizer = async (data) => {
  const response = await fetch(`${BASE_URL}/fertilizer`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to record fertilizer usage"));
  return unwrapApiData(await response.json()) || {};
};

export const updateFertilizer = async (id, data) => {
  const response = await fetch(`${BASE_URL}/fertilizer/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update fertilizer usage"));
  return unwrapApiData(await response.json()) || {};
};

export const deleteFertilizer = async (id) => {
  const response = await fetch(`${BASE_URL}/fertilizer/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to delete fertilizer record"));
  return true;
};

// Shared estate-wide fertilizer stock: purchases in, usage (per farm) out.
export const getFertilizerStock = async () => {
  const response = await fetch(`${BASE_URL}/fertilizer/stock`, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const getFertilizerPurchases = async (year) => {
  const url = year ? `${BASE_URL}/fertilizer/purchases?year=${year}` : `${BASE_URL}/fertilizer/purchases`;
  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createFertilizerPurchase = async (data) => {
  const response = await fetch(`${BASE_URL}/fertilizer/purchases`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to record fertilizer purchase"));
  return unwrapApiData(await response.json()) || {};
};

export const updateFertilizerPurchase = async (id, data) => {
  const response = await fetch(`${BASE_URL}/fertilizer/purchases/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to update fertilizer purchase"));
  return unwrapApiData(await response.json()) || {};
};

export const deleteFertilizerPurchase = async (id) => {
  const response = await fetch(`${BASE_URL}/fertilizer/purchases/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error(await parseApiError(response, "Failed to delete fertilizer purchase"));
  return true;
};

const USE_MOCK_DATA = false;

const mockOwnerData = [
  {
    id: 1,
    date: "2026-05-01",
    type: "leasing",
    description: "TAFE Tractor Monthly Lease",
    amount: "45000.00",
    accountNo: "ACC-7788",
    referenceNo: "LEASE-2026-05",
  },
  {
    id: 2,
    date: "2026-05-15",
    type: "loan_repayment",
    description: "BOC Agricultural Loan",
    amount: "120000.00",
    accountNo: "ACC-1122",
    referenceNo: "LN-8899",
  },
];

// const mockChequeData = [
//   {
//     id: 101,
//     date: "2026-05-24",
//     chequeNo: "CHQ-00400",
//     amount: "80000.00",
//     payee: "Sathosa Agri",
//     category: "Poultry Feed",
//     status: "Cleared",
//   },
//   {
//     id: 102,
//     date: "2026-05-28",
//     chequeNo: "CHQ-00301",
//     amount: "12500.00",
//     payee: "CEB",
//     category: "Utility Bill",
//     status: "Pending",
//   },
//   {
//     id: 103,
//     date: "2026-06-01",
//     chequeNo: "CHQ-00200",
//     amount: "8000.00",
//     payee: "SolarTech",
//     category: "Maintenance",
//     status: "Pending",
//   },
// ];

// --- FINANCE ENDPOINTS ---

export const getOwnerFinancials = async (year) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(mockOwnerData), 400));
  const response = await fetch(`${BASE_URL}/finance/owner?year=${year}`, {
    headers: getHeaders(),
  });
  return unwrapApiData(await response.json()) || [];
};

export const createOwnerFinancial = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 600),
    );
  const response = await fetch(`${BASE_URL}/finance/owner`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  return unwrapApiData(await response.json());
};

export const updateOwnerFinancial = async (id, data) => {
  const response = await fetch(`${BASE_URL}/finance/owner/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update owner financial record");
  return unwrapApiData(await response.json());
};

export const deleteOwnerFinancial = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 400));
  const response = await fetch(`${BASE_URL}/finance/owner/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

export const searchCheques = async (chequeNo) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_cheques") || "[]");
    return mock.filter(c => !chequeNo || c.chequeNo.toLowerCase().includes(chequeNo.toLowerCase()));
  }
  const response = await fetch(
    `${BASE_URL}/finance/cheques?chequeNo=${chequeNo || ""}`,
    { headers: getHeaders() },
  );

  const result = unwrapApiData(await response.json()) || [];

  return result.map((item) => ({
    id: item.id,
    sourceTable: item.source_table || (item.source === 'advances' || item.source === 'manager_salaries' || item.source === 'maintenance_expenses' || item.source === 'ceb_bills' || item.source === 'machinery_expenses' || item.source === 'poultry_feed' ? item.source : 'cheques'),
    chequeNo: item.cheque_no,
    cheque_date: item.cheque_date,
    payee: item.payee || item.description,
    category: item.category || item.source,
    amount: item.amount,
    status: item.status || "Pending",
  }));
};

export const createCheque = async (data) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_cheques") || "[]");
    const newCheque = {
      id: Date.now(),
      chequeNo: data.chequeNo,
      cheque_date: data.chequeDate,
      payee: data.payee,
      category: data.category,
      amount: data.amount,
      status: data.status || "Pending",
      sourceTable: "cheques",
    };
    mock.push(newCheque);
    localStorage.setItem("mock_cheques", JSON.stringify(mock));
    return newCheque;
  }
  const response = await fetch(`${BASE_URL}/finance/cheques`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create cheque");
  const item = unwrapApiData(await response.json());
  return {
    id: item.id,
    sourceTable: "cheques",
    chequeNo: item.cheque_no,
    cheque_date: item.cheque_date,
    payee: item.payee || item.description,
    category: item.category || item.source,
    amount: item.amount,
    status: item.status || "Pending",
  };
};

export const updateCheque = async (id, data, sourceTable = "cheques") => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_cheques") || "[]");
    const updated = mock.map((c) => (c.id === id ? { ...c, ...data } : c));
    localStorage.setItem("mock_cheques", JSON.stringify(updated));
    return data;
  }
  const response = await fetch(`${BASE_URL}/finance/cheques/${id}?sourceTable=${sourceTable}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update cheque");
  return unwrapApiData(await response.json());
};

export const deleteCheque = async (id, sourceTable = "cheques") => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_cheques") || "[]");
    const filtered = mock.filter((c) => c.id !== id);
    localStorage.setItem("mock_cheques", JSON.stringify(filtered));
    return true;
  }
  const response = await fetch(`${BASE_URL}/finance/cheques/${id}?sourceTable=${sourceTable}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete cheque");
  return true;
};

// --- ASSET & WARRANTY ENDPOINTS ---

// (Assuming USE_MOCK_DATA is still defined at the top of your file)

const mockAssetData = [
  {
    id: 1,
    name: "TAFE 45DI Tractor",
    farm: "MR1",
    purchaseDate: "2025-06-15",
    warrantyMonths: 24,
    purchaseCost: 1850000.0,
    supplier: "TAFE Motors Lanka",
    notes: "Main field tractor",
  },
  {
    id: 2,
    name: "Honda Water Pump 3HP",
    farm: "MR2",
    purchaseDate: "2023-01-10",
    warrantyMonths: 12,
    purchaseCost: 85000.0,
    supplier: "Browns Hardware",
    notes: "Irrigation pump (MR2)",
  },
  {
    id: 3,
    name: "Solar Inverter 5kW",
    farm: "MR2",
    purchaseDate: "2026-02-01",
    warrantyMonths: 60,
    purchaseCost: 350000.0,
    supplier: "SolarTech PVT",
    notes: "Off-grid setup",
  },
];

export const getAssets = async (farm, status) => {
  if (USE_MOCK_DATA) {
    return new Promise((res) =>
      setTimeout(() => {
        let filtered = [...mockAssetData];
        if (farm && farm !== "All")
          filtered = filtered.filter((a) => a.farm === farm);
        // Mock basic status filtering
        if (status && status === "under-warranty") {
          filtered = filtered.filter((a) => {
            const expiry = new Date(a.purchaseDate);
            expiry.setMonth(expiry.getMonth() + parseInt(a.warrantyMonths));
            return expiry >= new Date();
          });
        }
        res(filtered);
      }, 400),
    );
  }

  let url = `${BASE_URL}/assets?`;
  if (farm && farm !== "All") url += `farm=${farm}&`;
  if (status && status !== "All") url += `status=${status}`;

  const response = await fetch(url, { headers: getHeaders() });
  return unwrapApiData(await response.json()) || [];
};

export const createAsset = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 600),
    );

  const response = await fetch(`${BASE_URL}/assets`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create asset");
  return unwrapApiData(await response.json());
};

export const updateAsset = async (id, data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res({ id, ...data }), 600));

  const response = await fetch(`${BASE_URL}/assets/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update asset");
  return unwrapApiData(await response.json());
};

export const deleteAsset = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 400));

  const response = await fetch(`${BASE_URL}/assets/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// --- GENERAL EXPENSES ENDPOINTS ---

// (Assuming USE_MOCK_DATA, BASE_URL, getHeaders, unwrapApiData are defined above)

// 1. HARVEST EXPENSES
export const getHarvestExpenses = async (farm, year) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(
    `${BASE_URL}/expenses/harvest?farm=${farm}&year=${year}`,
    { headers: getHeaders() },
  );
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload)
    ? payload.map(normalizeGeneralExpenseRecord)
    : [];
};
export const createHarvestExpense = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/expenses/harvest`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create harvest expense");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const updateHarvestExpense = async (id, data) => {
  const response = await fetch(`${BASE_URL}/expenses/harvest/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update harvest expense");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const deleteHarvestExpense = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/expenses/harvest/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// 2. MAINTENANCE EXPENSES
export const getMaintenanceExpenses = async (farm) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(
    `${BASE_URL}/expenses/maintenance?farm=${farm}`,
    { headers: getHeaders() },
  );
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload)
    ? payload.map(normalizeGeneralExpenseRecord)
    : [];
};
export const createMaintenanceExpense = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/expenses/maintenance`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || errData?.message || "Failed to create maintenance expense");
  }
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const updateMaintenanceExpense = async (id, data) => {
  const response = await fetch(`${BASE_URL}/expenses/maintenance/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || errData?.message || "Failed to update maintenance expense");
  }
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const deleteMaintenanceExpense = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/expenses/maintenance/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// Maintenance categories (admin-extendable): [{ slug, label, is_default }]
export const getMaintenanceCategories = async () => {
  const response = await fetch(`${BASE_URL}/expenses/maintenance-categories`, {
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to load maintenance categories");
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload) ? payload : [];
};
export const createMaintenanceCategory = async (label) => {
  const response = await fetch(`${BASE_URL}/expenses/maintenance-categories`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ label }),
  });
  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || "Failed to add category");
  }
  return unwrapApiData(await response.json());
};

// 3. CEB BILLS
export const getCEBBills = async (farm, year) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(
    `${BASE_URL}/expenses/ceb?farm=${farm}&year=${year}`,
    { headers: getHeaders() },
  );
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload)
    ? payload.map(normalizeGeneralExpenseRecord)
    : [];
};
export const createCEBBill = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/expenses/ceb`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create CEB bill");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const updateCEBBill = async (id, data) => {
  const response = await fetch(`${BASE_URL}/expenses/ceb/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update CEB bill");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const deleteCEBBill = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/expenses/ceb/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// 4. FUEL LOGS
export const getFuelLogs = async () => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(`${BASE_URL}/expenses/fuel`, {
    headers: getHeaders(),
  });
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload)
    ? payload.map(normalizeGeneralExpenseRecord)
    : [];
};
export const createFuelLog = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/expenses/fuel`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create fuel log");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const updateFuelLog = async (id, data) => {
  const response = await fetch(`${BASE_URL}/expenses/fuel/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update fuel log");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const deleteFuelLog = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/expenses/fuel/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// 4b. VEHICLES
export const getVehicles = async () => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(`${BASE_URL}/vehicles`, {
    headers: getHeaders(),
  });
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload) ? payload : [];
};
export const createVehicle = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/vehicles`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create vehicle");
  return unwrapApiData(await response.json());
};
export const deleteVehicle = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/vehicles/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

// 5. MACHINERY EXPENSES
export const getMachineryExpenses = async (year) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res([]), 300));
  const response = await fetch(`${BASE_URL}/expenses/machinery?year=${year}`, {
    headers: getHeaders(),
  });
  const payload = unwrapApiData(await response.json()) || [];
  return Array.isArray(payload)
    ? payload.map(normalizeGeneralExpenseRecord)
    : [];
};
export const createMachineryExpense = async (data) => {
  if (USE_MOCK_DATA)
    return new Promise((res) =>
      setTimeout(() => res({ id: Date.now(), ...data }), 500),
    );
  const response = await fetch(`${BASE_URL}/expenses/machinery`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to create machinery expense");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const updateMachineryExpense = async (id, data) => {
  const response = await fetch(`${BASE_URL}/expenses/machinery/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update machinery expense");
  return normalizeGeneralExpenseRecord(unwrapApiData(await response.json()));
};
export const deleteMachineryExpense = async (id) => {
  if (USE_MOCK_DATA)
    return new Promise((res) => setTimeout(() => res(true), 300));
  const response = await fetch(`${BASE_URL}/expenses/machinery/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

export const getExcelDocuments = async () => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_excel_docs") || "[]");
    return mock.map(d => ({ id: d.id, name: d.name, uploaded_at: d.uploaded_at, updated_at: d.updated_at }));
  }
  const response = await fetch(`${BASE_URL}/excel-documents`, {
    headers: getHeaders(),
  });
  if (!response.ok) {
    throw new Error(`Failed to list archived documents: ${response.statusText}`);
  }
  const payload = unwrapApiData(await response.json());
  return Array.isArray(payload) ? payload : [];
};

export const getExcelDocument = async (id) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_excel_docs") || "[]");
    const doc = mock.find((d) => d.id === Number(id));
    if (!doc) throw new Error("Document not found");
    return doc;
  }
  const response = await fetch(`${BASE_URL}/excel-documents/${id}`, {
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to fetch excel document");
  return unwrapApiData(await response.json());
};

export const createExcelDocument = async (data) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_excel_docs") || "[]");
    const newDoc = {
      id: Date.now(),
      name: data.name,
      content: data.content,
      uploaded_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    mock.push(newDoc);
    localStorage.setItem("mock_excel_docs", JSON.stringify(mock));
    return { id: newDoc.id, name: newDoc.name, message: "Document save successful" };
  }
  const response = await fetch(`${BASE_URL}/excel-documents`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    const err = new Error("Failed to create excel document");
    err.status = response.status;
    throw err;
  }
  return unwrapApiData(await response.json());
};

export const updateExcelDocument = async (id, data) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_excel_docs") || "[]");
    const idx = mock.findIndex((d) => d.id === Number(id));
    if (idx !== -1) {
      if (data.name) mock[idx].name = data.name;
      if (data.content) mock[idx].content = data.content;
      mock[idx].updated_at = new Date().toISOString();
      localStorage.setItem("mock_excel_docs", JSON.stringify(mock));
      return { id: Number(id), message: "Document updated successfully" };
    }
    throw new Error("Document not found");
  }
  const response = await fetch(`${BASE_URL}/excel-documents/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify(data),
  });
  if (!response.ok) throw new Error("Failed to update excel document");
  return unwrapApiData(await response.json());
};

export const deleteExcelDocument = async (id) => {
  if (USE_MOCK_DATA) {
    const mock = JSON.parse(localStorage.getItem("mock_excel_docs") || "[]");
    const filtered = mock.filter((d) => d.id !== Number(id));
    localStorage.setItem("mock_excel_docs", JSON.stringify(filtered));
    return true;
  }
  const response = await fetch(`${BASE_URL}/excel-documents/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  return response.ok;
};

export const moveExcelDocument = async (id, folderId) => {
  const response = await fetch(`${BASE_URL}/excel-documents/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify({ folderId }),
  });
  if (!response.ok) throw new Error("Failed to move document");
  return (await response.json())?.data;
};

export const getExcelFolders = async () => {
  const response = await fetch(`${BASE_URL}/excel-folders`, {
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to load folders");
  const payload = await response.json();
  return payload?.data || [];
};

export const createExcelFolder = async (name) => {
  const response = await fetch(`${BASE_URL}/excel-folders`, {
    method: "POST",
    headers: getHeaders(),
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error("Failed to create folder");
  return (await response.json())?.data;
};

export const renameExcelFolder = async (id, name) => {
  const response = await fetch(`${BASE_URL}/excel-folders/${id}`, {
    method: "PUT",
    headers: getHeaders(),
    body: JSON.stringify({ name }),
  });
  if (!response.ok) throw new Error("Failed to rename folder");
  return (await response.json())?.data;
};

export const deleteExcelFolder = async (id) => {
  const response = await fetch(`${BASE_URL}/excel-folders/${id}`, {
    method: "DELETE",
    headers: getHeaders(),
  });
  if (!response.ok) throw new Error("Failed to delete folder");
  return (await response.json())?.data;
};

