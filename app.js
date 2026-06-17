// Microsoft Fabric Capacity Planner
// Default PAYG list prices (USD/hr) per F-SKU. Editable in the UI.
// RI rates default to PAYG with standard reservation discount (~40.5% off).

const SKUS = [
  { name: "F2",    cu: 2,    payg: 0.36 },
  { name: "F4",    cu: 4,    payg: 0.72 },
  { name: "F8",    cu: 8,    payg: 1.44 },
  { name: "F16",   cu: 16,   payg: 2.88 },
  { name: "F32",   cu: 32,   payg: 5.76 },
  { name: "F64",   cu: 64,   payg: 11.52 },
  { name: "F128",  cu: 128,  payg: 23.04 },
  { name: "F256",  cu: 256,  payg: 46.08 },
  { name: "F512",  cu: 512,  payg: 92.16 },
  { name: "F1024", cu: 1024, payg: 184.32 },
  { name: "F2048", cu: 2048, payg: 368.64 }
];

// Normalize an RI capacity value to a non-negative CU number.
// Accepts numbers, numeric strings, or legacy SKU names ("F64", "NONE").
// Returns 0 for "NONE"/blank/invalid input.
function toRiCu(value) {
  if (value == null || value === "") return 0;
  if (value === "NONE") return 0;
  if (typeof value === "number") return Math.max(0, Math.floor(value) || 0);
  const sku = SKUS.find(s => s.name === value);
  if (sku) return sku.cu;
  return Math.max(0, Math.floor(+value) || 0);
}

// Normalize a per-month RI override. null/undefined means "inherit global".
function toRiOverride(value) {
  if (value == null || value === "") return null;
  return toRiCu(value);
}

// Normalize a demand array to non-negative integers. Falls back to a
// 12-month zero-filled array when the saved value is missing or invalid.
function normalizeDemand(value) {
  if (!Array.isArray(value) || value.length < 1) return Array(12).fill(0);
  return value.map(v => Math.max(0, Math.floor(+v) || 0));
}

// Align an RI-override array to a given length. null means "inherit global".
function alignOverrides(value, len) {
  return Array.from({ length: len }, (_, i) =>
    Array.isArray(value) && i < value.length ? toRiOverride(value[i]) : null);
}

// Number of months covered by a reservation term in years.
function termMonths(term) {
  return (+term === 3 ? 3 : 1) * 12;
}

// Normalize the list of additive RI reservations. Each entry adds `cu` CU
// from `start` (0-based plan-row index) for `termMonths(term)` months. These
// stack on top of the global RI and any per-month override.
function normalizeReservations(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map(r => ({
      start: Math.max(0, Math.floor(+(r && r.start)) || 0),
      term: +(r && r.term) === 3 ? 3 : 1,
      cu: Math.max(0, Math.floor(+(r && r.cu)) || 0)
    }))
    .filter(r => r.cu > 0);
}

// Sum of all reservation CU active at a given plan-row index.
function reservationsCuAt(idx) {
  if (!Array.isArray(state.reservations)) return 0;
  let sum = 0;
  for (const r of state.reservations) {
    if (idx >= r.start && idx < r.start + termMonths(r.term)) sum += r.cu;
  }
  return sum;
}

// The last plan-row index (exclusive) that any reservation reaches. Used to
// extend the plan so the full reserved term is visible in the table/chart.
function reservationsMaxLen() {
  if (!Array.isArray(state.reservations)) return 0;
  return state.reservations.reduce(
    (max, r) => Math.max(max, r.start + termMonths(r.term)), 0);
}

// Normalize a what-if RI start to a 0-based month index within the plan.
// Falls back to 0 (month 1) when missing/invalid, and clamps to the last row.
function normalizeWhatIfStart(value, len) {
  const n = Math.max(0, Math.floor(+value) || 0);
  const maxIdx = Math.max(0, (len || 0) - 1);
  return Math.min(n, maxIdx);
}

const RI_DISCOUNT = { 1: 0.595, 3: 0.595 };

// Base US PAYG rate per CU per hour. F-SKU PAYG = CU * BASE_CU_RATE * region.multiplier.
// RI rate = PAYG * RI_DISCOUNT[term]. Multipliers approximate published Microsoft Fabric
// regional pricing (USD); customers should validate against the Azure pricing page.
const BASE_CU_RATE = 0.18;

const REGIONS = [
  // Americas
  { id: "eastus",            label: "US East",                       mult: 1.00 },
  { id: "eastus2",           label: "US East 2",                     mult: 1.00 },
  { id: "westus",            label: "US West",                       mult: 1.00 },
  { id: "westus2",           label: "US West 2",                     mult: 1.00 },
  { id: "westus3",           label: "US West 3",                     mult: 1.00 },
  { id: "centralus",         label: "US Central",                    mult: 1.00 },
  { id: "northcentralus",    label: "US North Central",              mult: 1.00 },
  { id: "southcentralus",    label: "US South Central",              mult: 1.00 },
  { id: "westcentralus",     label: "US West Central",               mult: 1.00 },
  { id: "canadacentral",     label: "Canada Central",                mult: 1.10 },
  { id: "canadaeast",        label: "Canada East",                   mult: 1.10 },
  { id: "brazilsouth",       label: "Brazil South",                  mult: 1.51 },
  { id: "brazilsoutheast",   label: "Brazil Southeast",              mult: 1.96 },
  // Europe
  { id: "northeurope",       label: "Europe North (Ireland)",        mult: 1.10 },
  { id: "westeurope",        label: "Europe West (Netherlands)",     mult: 1.10 },
  { id: "uksouth",           label: "UK South",                      mult: 1.12 },
  { id: "ukwest",            label: "UK West",                       mult: 1.12 },
  { id: "francecentral",     label: "France Central",                mult: 1.12 },
  { id: "francesouth",       label: "France South",                  mult: 1.46 },
  { id: "germanywestcentral",label: "Germany West Central",          mult: 1.10 },
  { id: "germanynorth",      label: "Germany North",                 mult: 1.43 },
  { id: "norwayeast",        label: "Norway East",                   mult: 1.18 },
  { id: "norwaywest",        label: "Norway West",                   mult: 1.53 },
  { id: "swedencentral",     label: "Sweden Central",                mult: 1.07 },
  { id: "switzerlandnorth",  label: "Switzerland North",             mult: 1.31 },
  { id: "switzerlandwest",   label: "Switzerland West",              mult: 1.71 },
  { id: "polandcentral",     label: "Poland Central",                mult: 1.10 },
  { id: "italynorth",        label: "Italy North",                   mult: 1.12 },
  { id: "spaincentral",      label: "Spain Central",                 mult: 1.10 },
  // Middle East & Africa
  { id: "uaenorth",          label: "UAE North",                     mult: 1.16 },
  { id: "uaecentral",        label: "UAE Central",                   mult: 1.51 },
  { id: "qatarcentral",      label: "Qatar Central",                 mult: 1.16 },
  { id: "israelcentral",     label: "Israel Central",                mult: 1.10 },
  { id: "southafricanorth",  label: "South Africa North",            mult: 1.16 },
  { id: "southafricawest",   label: "South Africa West",             mult: 1.51 },
  // Asia Pacific
  { id: "southeastasia",     label: "Asia Pacific Southeast (Singapore)", mult: 1.18 },
  { id: "eastasia",          label: "Asia Pacific East (Hong Kong)", mult: 1.30 },
  { id: "japaneast",         label: "Japan East",                    mult: 1.26 },
  { id: "japanwest",         label: "Japan West",                    mult: 1.26 },
  { id: "koreacentral",      label: "Korea Central",                 mult: 1.18 },
  { id: "koreasouth",        label: "Korea South",                   mult: 1.18 },
  { id: "centralindia",      label: "Central India",                 mult: 1.12 },
  { id: "southindia",        label: "South India",                   mult: 1.12 },
  { id: "westindia",         label: "West India",                    mult: 1.12 },
  { id: "australiaeast",     label: "Australia East",                mult: 1.18 },
  { id: "australiasoutheast",label: "Australia Southeast",           mult: 1.18 },
  { id: "australiacentral",  label: "Australia Central",             mult: 1.53 },
  { id: "australiacentral2", label: "Australia Central 2",           mult: 1.53 },
  { id: "newzealandnorth",   label: "New Zealand North",             mult: 1.18 },
  { id: "indonesiacentral",  label: "Indonesia Central",             mult: 1.18 },
  { id: "malaysiawest",      label: "Malaysia West",                 mult: 1.18 },
  // Government / sovereign
  { id: "usgovvirginia",     label: "US Gov Virginia",               mult: 1.10 },
  { id: "usgovarizona",      label: "US Gov Arizona",                mult: 1.10 },
  { id: "custom",            label: "Custom (manual prices)",        mult: null }
];

function pricingForRegion(regionId) {
  const r = REGIONS.find(x => x.id === regionId) || REGIONS[0];
  if (r.mult == null) return null; // custom — keep current values
  return SKUS.map(s => {
    const payg = +(s.cu * BASE_CU_RATE * r.mult).toFixed(4);
    return {
      ...s,
      payg,
      ri1: +(payg * RI_DISCOUNT[1]).toFixed(4),
      ri3: +(payg * RI_DISCOUNT[3]).toFixed(4)
    };
  });
}

const MONTHS = ["1","2","3","4","5","6","7","8","9","10","11","12"];
const MONTH_ABBR = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

// Absolute month index helpers (year*12 + monthIndex0). Used by the RI import
// to build a calendar timeline and to render MMM-YY plan labels.
function absMonthFromYM(year, month1) { return year * 12 + (month1 - 1); }
function absMonthFromDate(str) {
  const m = /^(\d{4})-(\d{1,2})/.exec(String(str == null ? "" : str).trim());
  return m ? absMonthFromYM(+m[1], +m[2]) : null;
}
function ymFromAbs(abs) { return { year: Math.floor(abs / 12), month1: (abs % 12) + 1 }; }

// Human-readable label for a plan row. In "date" mode (set by the RI import or
// the mode toggle) it shows MMM-YY anchored to state.startMonth; otherwise a
// 1-based month number.
function monthLabel(i) {
  if (state && state.planMode === "date" && state.startMonth) {
    const base = absMonthFromDate(state.startMonth);
    if (base != null) {
      const { year, month1 } = ymFromAbs(base + i);
      return `${MONTH_ABBR[month1 - 1]}-${String(year).slice(-2)}`;
    }
  }
  return String(i + 1);
}

// Insert a copy of an existing plan row above or below it. The new row
// inherits the source row's demand and RI override, then everything is
// recomputed (row numbers, costs, totals, charts).
//
// In "date" mode the plan is a contiguous calendar, so inserts are only
// allowed at the very top or very bottom (no gaps between consecutive months).
// Inserting at the top shifts the calendar anchor back one month and pushes
// every reservation's start index forward by one to stay aligned.
function insertPlanRow(index, where) {
  if (index < 0 || index >= state.demand.length) return;
  const at = where === "above" ? index : index + 1;

  if (state.planMode === "date") {
    const lastIdx = state.demand.length - 1;
    const atTop = where === "above" && index === 0;
    const atBottom = where === "below" && index === lastIdx;
    if (!atTop && !atBottom) return; // disallow interior inserts in date mode
    if (atTop && state.startMonth) {
      const base = absMonthFromDate(state.startMonth);
      if (base != null) {
        const { year, month1 } = ymFromAbs(base - 1);
        state.startMonth = `${year}-${String(month1).padStart(2, "0")}`;
      }
      if (Array.isArray(state.reservations)) {
        state.reservations.forEach(r => { r.start += 1; });
      }
    }
  }

  state.demand.splice(at, 0, state.demand[index]);
  state.riOverride.splice(at, 0, state.riOverride[index]);
  saveState();
  renderPlan();
}

// Close any open per-row insert menus.
function closeRowMenus() {
  document.querySelectorAll("[data-row-menu], [data-ri-menu]").forEach(m => { m.hidden = true; });
}

// Commit the value typed in a row's RI override input as an additive reserved
// instance: it adds `cu` CU from that row for the term length (1 or 3 years),
// extends the plan if the term reaches past the current last month, and shows
// up in every covered month's RI CU. Recomputes the table, totals, and charts.
function addReservation(index, term) {
  if (index < 0 || index >= state.demand.length) return;
  const input = document.querySelector(`input[data-override="${index}"]`);
  const cu = Math.max(0, parseInt((input && input.value || "").replace(/[^0-9]/g, ""), 10) || 0);
  if (cu <= 0) return;
  state.reservations.push({ start: index, term: +term === 3 ? 3 : 1, cu });
  syncPlanLength();
  saveState();
  renderPlan();
}

// Per-browser anonymous profile id. localStorage is already scoped per origin
// and per browser profile (incognito has its own), so this just namespaces
// stored state with a stable random id unique to this browser.
const PROFILE_ID_KEY = "fabricCapacityPlanner.profileId";
const STORAGE_PREFIX = "fabricCapacityPlanner.v2:";

function getProfileId() {
  let id = null;
  try { id = localStorage.getItem(PROFILE_ID_KEY); } catch {}
  if (!id) {
    id = (crypto && crypto.randomUUID)
      ? crypto.randomUUID()
      : "p-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
    try { localStorage.setItem(PROFILE_ID_KEY, id); } catch {}
  }
  return id;
}
function storageKey() {
  return STORAGE_PREFIX + getProfileId();
}

const defaultState = () => ({
  hoursPerMonth: 730,
  riCu: 64,
  riTerm: 1,
  region: "eastus",
  pricing: pricingForRegion("eastus"),
  demand: Array(12).fill(0),
  // null = inherit global riCu; otherwise a CU number
  riOverride: Array(12).fill(null),
  whatIfSku: "F256",
  whatIfTerm: 1,
  // 0-based plan-row index where the what-if RI starts. Months before this are
  // billed as full PAYG; from this month on the what-if RI applies. 0 = month 1.
  whatIfStart: 0,
  topupIncrement: "F2",
  targetUtilization: 100,
  // Calendar anchor "YYYY-MM" for month 1. null => plain 1..N labels.
  startMonth: null,
  // "month" => 1..N labels; "date" => MMM-YY labels (set by RI import).
  planMode: "month",
  // Additive RI reservations: [{ start, term, cu }] created via the override + button.
  reservations: [],
  // Enterprise Agreement discounts (percent off list rates).
  paygDiscount: 0,
  riDiscount: 0,
  // Pricing table display unit: "hour" => $/hr; "month" => $/month (rate × hoursPerMonth).
  priceUnit: "hour"
});

// Clamp a discount percentage to the 0–100 range, allowing decimals.
function clampDiscount(v) {
  const n = parseFloat(v);
  if (!isFinite(n)) return 0;
  return Math.max(0, Math.min(100, Math.round(n * 100) / 100));
}

// Keep only digits and a single decimal point (for live percentage typing).
function sanitizeDecimal(str) {
  let s = String(str).replace(/[^0-9.]/g, "");
  const dot = s.indexOf(".");
  if (dot !== -1) {
    s = s.slice(0, dot + 1) + s.slice(dot + 1).replace(/\./g, "");
  }
  return s;
}

// Multiplier to convert a stored $/hr rate into the active display unit.
function priceUnitFactor() {
  return state.priceUnit === "month" ? Math.max(1, +state.hoursPerMonth || 730) : 1;
}

// Short unit suffix shown in pricing column headers ("$/hr" or "$/mo").
function priceUnitSuffix() {
  return state.priceUnit === "month" ? "$/mo" : "$/hr";
}

// Number of decimals to show for editable price inputs. Per-month values are
// much larger, so fewer decimals keep the cells readable.
function priceUnitStep() {
  return state.priceUnit === "month" ? "0.01" : "0.0001";
}

// Convert a stored $/hr rate to the display unit, rounded for the editable input.
function rateToDisplay(perHour) {
  const v = (+perHour || 0) * priceUnitFactor();
  return state.priceUnit === "month" ? +v.toFixed(2) : +v.toFixed(4);
}

// Convert a value typed in the display unit back to the stored $/hr rate.
function displayToRate(value) {
  const v = Math.max(0, +value || 0);
  return v / priceUnitFactor();
}

// Format a discounted price (passed as a stored $/hr rate) in the active unit.
function fmtUnitRate(perHour) {
  const v = (+perHour || 0) * priceUnitFactor();
  return state.priceUnit === "month" ? v.toFixed(2) : v.toFixed(4);
}

function loadState() {
  try {
    const raw = localStorage.getItem(storageKey());
    if (!raw) return defaultState();
    const saved = JSON.parse(raw);
    const base = defaultState();
    const demand = normalizeDemand(saved.demand);
    return {
      ...base,
      ...saved,
      // Migrate legacy SKU-name RI values to numeric CUs.
      riCu: toRiCu(saved.riCu != null ? saved.riCu : saved.riSku),
      pricing: Array.isArray(saved.pricing) && saved.pricing.length === base.pricing.length
        ? saved.pricing : base.pricing,
      demand,
      riOverride: alignOverrides(saved.riOverride, demand.length),
      startMonth: typeof saved.startMonth === "string" ? saved.startMonth : base.startMonth,
      planMode: saved.planMode === "date" ? "date" : "month",
      reservations: normalizeReservations(saved.reservations),
      paygDiscount: clampDiscount(saved.paygDiscount),
      riDiscount: clampDiscount(saved.riDiscount),
      priceUnit: saved.priceUnit === "month" ? "month" : "hour",
      whatIfStart: normalizeWhatIfStart(saved.whatIfStart, demand.length)
    };
  } catch {
    return defaultState();
  }
}

function saveState() {
  try { localStorage.setItem(storageKey(), JSON.stringify(state)); } catch {}
}

migrateLegacyKey();
const state = loadState();

const $ = sel => document.querySelector(sel);
const money = n => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const money2 = n => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 });

function getSku(name) {
  return state.pricing.find(s => s.name === name);
}

function smallestSkuFor(cuNeeded) {
  if (cuNeeded <= 0) return null;
  return state.pricing.find(s => s.cu >= cuNeeded) || state.pricing[state.pricing.length - 1];
}

// Size the PAYG top-up as N units of the chosen increment SKU, scaled so the
// shortfall consumes at most `targetUtilization` percent of the provisioned CU.
function computeTopup(shortfall) {
  if (shortfall <= 0) return null;
  const inc = getSku(state.topupIncrement) || state.pricing[0];
  const util = Math.max(1, Math.min(100, +state.targetUtilization || 100)) / 100;
  const needed = shortfall / util;
  const units = Math.max(1, Math.ceil(needed / inc.cu));
  const cu = units * inc.cu;
  return {
    incrementName: inc.name,
    units,
    cu,
    paygPerHour: units * inc.payg * paygFactor(),
    label: units === 1 ? inc.name : `${units} × ${inc.name}`
  };
}

function riHourly(sku, term) {
  return term === 3 ? sku.ri3 : sku.ri1;
}

// Net price multipliers after applying Enterprise Agreement discounts.
function paygFactor() {
  return 1 - clampDiscount(state.paygDiscount) / 100;
}
function riFactor() {
  return 1 - clampDiscount(state.riDiscount) / 100;
}

// RI $/hour per single CU, derived from the pricing table so Custom edits and
// region selection are respected. Picks the first SKU with a positive CU.
function riHourlyPerCu(term) {
  const ref = state.pricing.find(s => s.cu > 0) || state.pricing[0];
  if (!ref || !ref.cu) return 0;
  return (riHourly(ref, term) / ref.cu) * riFactor();
}

function computeMonth(cuRequired, monthIdx) {
  const override = state.riOverride[monthIdx];
  const baseRi = override != null ? override : (+state.riCu || 0);
  // Additive reservations created via the override + button stack on top of
  // the base/override RI for every month within their term.
  const reservedExtra = reservationsCuAt(monthIdx);
  const riCu = baseRi + reservedExtra;
  const riCost = riCu > 0 ? riHourlyPerCu(state.riTerm) * riCu * state.hoursPerMonth : 0;

  const shortfall = Math.max(0, cuRequired - riCu);
  const topup = computeTopup(shortfall);
  const paygCost = topup ? topup.paygPerHour * state.hoursPerMonth : 0;

  return {
    riName: riCu > 0 ? `${riCu} CU` : "None",
    riCu, baseRi, reservedExtra, riCost,
    shortfall,
    topupName: topup ? topup.label : "—",
    topupCu: topup ? topup.cu : 0,
    paygCost,
    total: riCost + paygCost
  };
}

function renderControls() {
  const noneOption = `<option value="NONE">None (PAYG only)</option>`;
  const skuOptions = noneOption + state.pricing
    .map(s => `<option value="${s.name}">${s.name} (${s.cu} CU)</option>`)
    .join("");

  const riInput = $("#riCu");
  if (riInput) riInput.value = state.riCu || "";

  const regionSel = $("#region");
  regionSel.innerHTML = REGIONS
    .map(r => `<option value="${r.id}">${r.label}</option>`)
    .join("");
  regionSel.value = state.region;

  $("#hoursPerMonth").value = state.hoursPerMonth;
  $("#riTerm").value = state.riTerm;

  const wiSel = $("#whatIfSku");
  if (wiSel) {
    wiSel.innerHTML = skuOptions;
    wiSel.value = state.whatIfSku;
  }
  const wiTerm = $("#whatIfTerm");
  if (wiTerm) wiTerm.value = state.whatIfTerm;

  const incSel = $("#topupIncrement");
  if (incSel) {
    incSel.innerHTML = state.pricing
      .map(s => `<option value="${s.name}">${s.name} (${s.cu} CU)</option>`)
      .join("");
    incSel.value = state.topupIncrement;
  }
  const utilSlider = $("#targetUtilization");
  if (utilSlider) utilSlider.value = state.targetUtilization;
  const utilOut = $("#targetUtilizationOut");
  if (utilOut) utilOut.textContent = `${state.targetUtilization}%`;

  const paygDisc = $("#paygDiscount");
  if (paygDisc) paygDisc.value = state.paygDiscount || "";
  const riDisc = $("#riDiscount");
  if (riDisc) riDisc.value = state.riDiscount || "";
}

// Grow the plan so every reservation's full term is represented as rows.
// New rows default to zero demand and inherit the global RI. Returns true if
// the length changed (so callers can persist state).
function syncPlanLength() {
  const needed = reservationsMaxLen();
  if (needed <= state.demand.length) return false;
  for (let i = state.demand.length; i < needed; i++) {
    state.demand.push(0);
    state.riOverride.push(null);
  }
  return true;
}

// Reflect the current plan mode on the toggle buttons in the plan card header.
function renderModeToggle() {
  const wrap = $("#planMode");
  if (!wrap) return;
  wrap.querySelectorAll("button[data-mode]").forEach(btn => {
    const active = btn.dataset.mode === state.planMode;
    btn.classList.toggle("active", active);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function renderPlan() {
  if (syncPlanLength()) saveState();
  // Keep the what-if RI start within the (possibly resized) plan.
  const clampedStart = normalizeWhatIfStart(state.whatIfStart, state.demand.length);
  if (clampedStart !== state.whatIfStart) { state.whatIfStart = clampedStart; saveState(); }
  renderModeToggle();
  const tbody = $("#planTable tbody");
  let totRi = 0, totPayg = 0;
  const results = [];

  tbody.innerHTML = state.demand.map((cu, i) => {
    const r = computeMonth(cu, i);
    results.push(r);
    totRi += r.riCost;
    totPayg += r.paygCost;
    const shortPill = r.shortfall > 0
      ? `<span class="pill warn">+${r.shortfall} CU</span>`
      : `<span class="pill good">covered</span>`;
    const topup = r.shortfall > 0
      ? `${r.topupName} <span class="sub">(${r.topupCu} CU)</span>`
      : "—";
    const lastIdx = state.demand.length - 1;
    const dateMode = state.planMode === "date";
    // In date mode only the top row may insert above and only the bottom row
    // may insert below — interior inserts would break the calendar sequence.
    const canAbove = !dateMode || i === 0;
    const canBelow = !dateMode || i === lastIdx;
    const insertItems =
      (canAbove ? `<button type="button" data-insert="above" data-row="${i}">Insert row above</button>` : "") +
      (canBelow ? `<button type="button" data-insert="below" data-row="${i}">Insert row below</button>` : "");
    const rowActions = insertItems
      ? `<span class="row-actions">
            <button type="button" class="row-add-btn" data-add-row="${i}" title="Insert a row" aria-label="Insert a row">+</button>
            <span class="row-menu" data-row-menu="${i}" hidden>${insertItems}</span>
          </span>`
      : "";
    const riCell = r.reservedExtra > 0
      ? `${r.riCu} <span class="sub">(${r.baseRi}+${r.reservedExtra})</span>`
      : `${r.riCu}`;
    return `
      <tr>
        <td class="month-cell">
          <span class="row-num">${monthLabel(i)}</span>
          ${rowActions}
        </td>
        <td><input type="number" min="0" step="1" data-month="${i}" value="${cu}" onclick="this.select()"></td>
        <td class="override-cell">
          <input type="text" inputmode="numeric" pattern="[0-9]*" data-override="${i}"
                 value="${state.riOverride[i] != null ? state.riOverride[i] : ""}"
                 placeholder="${state.riCu || 0}" onclick="this.select()">
          <span class="ri-add-actions">
            <button type="button" class="ri-add-btn" data-ri-add="${i}" title="Add this as a reserved instance" aria-label="Add reserved instance" hidden>+</button>
            <span class="ri-add-menu" data-ri-menu="${i}" hidden>
              <button type="button" data-ri-term="1" data-row="${i}">1 year</button>
              <button type="button" data-ri-term="3" data-row="${i}">3 year</button>
            </span>
          </span>
        </td>
        <td>${riCell}</td>
        <td>${shortPill}</td>
        <td>${topup}</td>
        <td>${money2(r.riCost)}</td>
        <td>${money2(r.paygCost)}</td>
        <td><strong>${money2(r.total)}</strong></td>
      </tr>`;
  }).join("");

  $("#totRi").textContent  = money(totRi);
  $("#totPayg").textContent = money(totPayg);
  $("#totAll").textContent  = money(totRi + totPayg);

  tbody.querySelectorAll("input[data-month]").forEach(inp => {
    inp.addEventListener("input", e => {
      const i = +e.target.dataset.month;
      state.demand[i] = Math.max(0, +e.target.value || 0);
      saveState();
      const liveResults = state.demand.map((cu, idx) => computeMonth(cu, idx));
      renderWhatIf(liveResults);
      renderChart(liveResults);
    });
    inp.addEventListener("change", () => renderPlan());
    inp.addEventListener("keydown", e => {
      if (e.key !== "Tab" || e.shiftKey) return;
      const i = +e.target.dataset.month;
      if (i >= state.demand.length - 1) return;
      e.preventDefault();
      renderPlan();
      const next = document.querySelector(`input[data-month="${i + 1}"]`);
      if (next) { next.focus(); next.select(); }
    });
  });
  tbody.querySelectorAll("input[data-override]").forEach(inp => {
    inp.addEventListener("input", e => {
      const i = +e.target.dataset.override;
      const cleaned = e.target.value.replace(/[^0-9]/g, "");
      if (cleaned !== e.target.value) e.target.value = cleaned;
      // Typing an override value no longer changes the projection on its own.
      // It reveals a "+" button; the value is only committed as a reserved
      // instance once the user picks a 1-year or 3-year term.
      const addBtn = tbody.querySelector(`.ri-add-btn[data-ri-add="${i}"]`);
      const hasValue = cleaned !== "" && parseInt(cleaned, 10) > 0;
      if (addBtn) addBtn.hidden = !hasValue;
      if (!hasValue) {
        const menu = tbody.querySelector(`[data-ri-menu="${i}"]`);
        if (menu) menu.hidden = true;
      }
    });
  });

  tbody.querySelectorAll(".ri-add-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const i = btn.dataset.riAdd;
      const menu = tbody.querySelector(`[data-ri-menu="${i}"]`);
      const wasOpen = menu && !menu.hidden;
      closeRowMenus();
      if (menu && !wasOpen) menu.hidden = false;
    });
  });
  tbody.querySelectorAll("[data-ri-term]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      addReservation(+btn.dataset.row, +btn.dataset.riTerm);
    });
  });

  tbody.querySelectorAll(".row-add-btn").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      const row = btn.dataset.addRow;
      const menu = tbody.querySelector(`[data-row-menu="${row}"]`);
      const wasOpen = menu && !menu.hidden;
      closeRowMenus();
      if (menu && !wasOpen) menu.hidden = false;
    });
  });
  tbody.querySelectorAll("[data-insert]").forEach(btn => {
    btn.addEventListener("click", e => {
      e.stopPropagation();
      insertPlanRow(+btn.dataset.row, btn.dataset.insert);
    });
  });

  renderChart(results);
  renderWhatIf(results);
}

function renderPricing() {
  renderPriceUnitToggle();
  const tbody = $("#priceTable tbody");
  const pf = paygFactor();
  const rf = riFactor();
  const step = priceUnitStep();
  tbody.innerHTML = state.pricing.map((s, i) => `
    <tr>
      <td>${s.name}</td>
      <td>${s.cu}</td>
      <td><input type="number" step="${step}" min="0" data-field="payg" data-i="${i}" value="${rateToDisplay(s.payg)}"></td>
      <td class="ea-col">${fmtUnitRate(s.payg * pf)}</td>
      <td><input type="number" step="${step}" min="0" data-field="ri1"  data-i="${i}" value="${rateToDisplay(s.ri1)}"></td>
      <td class="ea-col">${fmtUnitRate(s.ri1 * rf)}</td>
    </tr>
  `).join("");

  tbody.querySelectorAll("input").forEach(inp => {
    inp.addEventListener("input", e => {
      const i = +e.target.dataset.i;
      const f = e.target.dataset.field;
      // Inputs are shown in the active unit; store the underlying $/hr rate.
      state.pricing[i][f] = displayToRate(e.target.value);
      const s = state.pricing[i];
      const cells = e.target.closest("tr").cells;
      cells[3].textContent = fmtUnitRate(s.payg * paygFactor());
      cells[5].textContent = fmtUnitRate(s.ri1 * riFactor());
      saveState(); renderPlan();
    });
  });
}

// Reflect the active price unit on the toggle buttons, column headers, and the
// pricing card heading. Stored rates stay in $/hr; only the display changes.
function renderPriceUnitToggle() {
  const wrap = $("#priceUnit");
  if (wrap) {
    wrap.querySelectorAll("button[data-unit]").forEach(btn => {
      const active = btn.dataset.unit === state.priceUnit;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", active ? "true" : "false");
    });
  }
  const suffix = priceUnitSuffix();
  document.querySelectorAll(".price-unit-hdr").forEach(el => { el.textContent = suffix; });
  const label = $("#priceUnitLabel");
  if (label) label.textContent = state.priceUnit === "month" ? "USD/month" : "USD/hour";
}

function renderChart(results) {
  if (!results) results = state.demand.map((cu, i) => computeMonth(cu, i));
  const W = 800, H = 320;
  const pad = { l: 50, r: 16, t: 14, b: 28 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const n = results.length;
  const groupW = innerW / n;
  const barW = Math.max(4, Math.min(48, groupW - 12));
  const labelStep = Math.max(1, Math.ceil(n / 14));

  const max = Math.max(1, ...results.map(r => r.riCost + r.paygCost));
  // round up to a nice number
  const niceMax = (() => {
    const pow = Math.pow(10, Math.floor(Math.log10(max)));
    const steps = [1, 2, 2.5, 5, 10];
    for (const s of steps) if (s * pow >= max) return s * pow;
    return 10 * pow;
  })();

  const y = v => pad.t + innerH - (v / niceMax) * innerH;

  const gridLines = [];
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (niceMax * i) / ticks;
    const yy = y(v);
    gridLines.push(`<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/>`);
    gridLines.push(`<text class="tick" x="${pad.l - 6}" y="${yy + 3}" text-anchor="end">${money(v)}</text>`);
  }

  const bars = results.map((r, i) => {
    const gx = pad.l + i * groupW + (groupW - barW) / 2;
    const riH = (r.riCost / niceMax) * innerH;
    const pgH = (r.paygCost / niceMax) * innerH;
    const total = r.riCost + r.paygCost;
    const topY = pad.t + innerH - riH - pgH;
    return `
      <rect class="bar-ri"   x="${gx}" y="${pad.t + innerH - riH}" width="${barW}" height="${riH}">
        <title>${monthLabel(i)} RI: ${money2(r.riCost)}</title>
      </rect>
      <rect class="bar-payg" x="${gx}" y="${topY}"                 width="${barW}" height="${pgH}">
        <title>${monthLabel(i)} PAYG: ${money2(r.paygCost)}</title>
      </rect>
      ${total > 0 && n <= 18 ? `<text class="total-label" x="${gx + barW / 2}" y="${topY - 4}" text-anchor="middle">${money(total)}</text>` : ""}
      ${i % labelStep === 0 ? `<text class="month-label" x="${gx + barW / 2}" y="${H - 10}">${monthLabel(i)}</text>` : ""}
    `;
  }).join("");

  $("#chart").innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${gridLines.join("")}
      <line class="axis" x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${pad.t + innerH}"/>
      <line class="axis" x1="${pad.l}" x2="${W - pad.r}" y1="${pad.t + innerH}" y2="${pad.t + innerH}"/>
      ${bars}
    </svg>`;
}

function computeWhatIfMonth(cuRequired, monthIdx) {
  // Before the chosen start month the what-if scenario has no reservation, so
  // it costs the same as full PAYG. From the start month on, the what-if RI is
  // active and PAYG tops up only the shortfall above it.
  const start = normalizeWhatIfStart(state.whatIfStart, state.demand.length);
  if (monthIdx != null && monthIdx < start) {
    return computeNoRiMonth(cuRequired);
  }
  const ri = getSku(state.whatIfSku);
  const riCu = ri ? ri.cu : 0;
  const riCost = ri ? riHourly(ri, state.whatIfTerm) * riFactor() * state.hoursPerMonth : 0;
  const shortfall = Math.max(0, cuRequired - riCu);
  const topup = computeTopup(shortfall);
  const paygCost = topup ? topup.paygPerHour * state.hoursPerMonth : 0;
  return { riCost, paygCost, total: riCost + paygCost, shortfall };
}

// Full PAYG with no reservation: the entire month's demand is met by PAYG
// top-up SKUs (no RI cost at all). Used for the "PAYG only" comparison line.
function computeNoRiMonth(cuRequired) {
  const topup = computeTopup(Math.max(0, cuRequired));
  const paygCost = topup ? topup.paygPerHour * state.hoursPerMonth : 0;
  return { riCost: 0, paygCost, total: paygCost, shortfall: Math.max(0, cuRequired) };
}

function niceCeil(v) {
  if (v <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  for (const s of [1, 2, 2.5, 5, 10]) if (s * pow >= v) return s * pow;
  return 10 * pow;
}

function renderWhatIf(currentResults) {
  const host = $("#whatIfChart");
  if (!host) return;

  const n = state.demand.length;
  const start = normalizeWhatIfStart(state.whatIfStart, n);
  populateWhatIfStart(start);

  // Three comparison curves, each indexed by month:
  //   noRi → full PAYG, no reservation at all
  //   cur  → the current capacity plan (RI + per-month PAYG top-up)
  //   wi   → what-if: full PAYG until `start`, then the what-if RI + top-up
  const noRi = state.demand.map(cu => computeNoRiMonth(cu).total);
  const cur  = currentResults.map(r => r.total);
  const wi   = state.demand.map((cu, i) => computeWhatIfMonth(cu, i).total);

  const noRiTotal = noRi.reduce((a, b) => a + b, 0);
  const curTotal  = cur.reduce((a, b) => a + b, 0);
  const wiTotal   = wi.reduce((a, b) => a + b, 0);
  const savings   = noRiTotal - wiTotal; // what-if savings vs paying full PAYG

  $("#kpiNoRi").textContent    = money(noRiTotal);
  $("#kpiCurrent").textContent = money(curTotal);
  $("#kpiWhatIf").textContent  = money(wiTotal);
  const kpi = $("#kpiSavings");
  kpi.textContent = (savings >= 0 ? "" : "−") + money(Math.abs(savings));
  kpi.classList.toggle("good", savings > 0);
  kpi.classList.toggle("bad",  savings < 0);

  const W = 800, H = 320;
  const pad = { l: 60, r: 16, t: 14, b: 36 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;

  const max = Math.max(1, ...noRi, ...cur, ...wi);
  const niceMax = niceCeil(max);

  const x = i => pad.l + (innerW * i) / Math.max(1, n - 1);
  const y = v => pad.t + innerH - (v / niceMax) * innerH;

  const gridLines = [];
  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (niceMax * i) / ticks;
    const yy = y(v);
    gridLines.push(`<line class="grid" x1="${pad.l}" x2="${W - pad.r}" y1="${yy}" y2="${yy}"/>`);
    gridLines.push(`<text class="tick" x="${pad.l - 6}" y="${yy + 3}" text-anchor="end">${money(v)}</text>`);
  }

  const xLabels = Array.from({ length: n }, (_, i) =>
    i % Math.max(1, Math.ceil(n / 14)) === 0
      ? `<text class="x-label" x="${x(i)}" y="${H - 14}">${monthLabel(i)}</text>` : ""
  ).join("");
  const xAxisTitle = `<text class="x-label" x="${pad.l + innerW / 2}" y="${H - 2}">Month</text>`;

  // Vertical marker at the what-if RI start month (omitted when it begins at
  // month 1, where it would sit on the Y axis and add no information).
  const startMarker = start > 0 && start < n
    ? `<line class="wi-start" x1="${x(start)}" x2="${x(start)}" y1="${pad.t}" y2="${pad.t + innerH}"/>
       <text class="wi-start-label" x="${x(start)}" y="${pad.t + 10}" text-anchor="middle">RI start ${monthLabel(start)}</text>`
    : "";

  const path = arr => "M " + arr.map((v, i) => `${x(i)} ${y(v)}`).join(" L ");
  const dots = (arr, cls) => arr.map((v, i) =>
    `<circle class="${cls}" cx="${x(i)}" cy="${y(v)}" r="3"><title>${monthLabel(i)}: ${money2(v)}</title></circle>`
  ).join("");

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${gridLines.join("")}
      <line class="axis" x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${pad.t + innerH}"/>
      <line class="axis" x1="${pad.l}" x2="${W - pad.r}" y1="${pad.t + innerH}" y2="${pad.t + innerH}"/>
      ${startMarker}
      <path class="line-nori" d="${path(noRi)}"/>
      <path class="line-cur"  d="${path(cur)}"/>
      <path class="line-wi"   d="${path(wi)}"/>
      ${dots(noRi, "dot-nori")}
      ${dots(cur,  "dot-cur")}
      ${dots(wi,   "dot-wi")}
      ${xLabels}
      ${xAxisTitle}
    </svg>`;
}

// Fill the "Start RI from" selector with one option per plan month, using the
// same labels as the plan (MMM-YY in date mode, 1..N otherwise).
function populateWhatIfStart(selected) {
  const sel = $("#whatIfStart");
  if (!sel) return;
  const n = state.demand.length;
  sel.innerHTML = Array.from({ length: n }, (_, i) =>
    `<option value="${i}">${monthLabel(i)}</option>`).join("");
  sel.value = String(Math.min(selected, Math.max(0, n - 1)));
}

function exportCsv() {
  const rows = [["Month","CU required","RI CU","Shortfall CU","PAYG SKU","PAYG CU","Hours","RI cost (USD)","PAYG cost (USD)","Total (USD)"]];
  let totRi = 0, totPayg = 0;
  state.demand.forEach((cu, i) => {
    const r = computeMonth(cu, i);
    totRi += r.riCost; totPayg += r.paygCost;
    rows.push([monthLabel(i), cu, r.riCu, r.shortfall,
      r.shortfall > 0 ? r.topupName : "", r.shortfall > 0 ? r.topupCu : 0,
      state.hoursPerMonth, r.riCost.toFixed(2), r.paygCost.toFixed(2), r.total.toFixed(2)]);
  });
  rows.push(["Total","","","","","","", totRi.toFixed(2), totPayg.toFixed(2), (totRi + totPayg).toFixed(2)]);

  const csv = rows.map(r => r.map(v => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  }).join(",")).join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fabric-capacity-plan-${localDateStamp()}.csv`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

const CONFIG_FORMAT = "fabric-capacity-planner.config";
const CONFIG_VERSION = 1;

function localDateStamp(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function exportConfig() {
  const payload = {
    format: CONFIG_FORMAT,
    version: CONFIG_VERSION,
    exportedAt: new Date().toISOString(),
    state: {
      hoursPerMonth: state.hoursPerMonth,
      riCu: state.riCu,
      riTerm: state.riTerm,
      region: state.region,
      pricing: state.pricing,
      demand: state.demand,
      riOverride: state.riOverride,
      startMonth: state.startMonth,
      planMode: state.planMode,
      reservations: state.reservations,
      whatIfSku: state.whatIfSku,
      whatIfTerm: state.whatIfTerm,
      whatIfStart: state.whatIfStart,
      topupIncrement: state.topupIncrement,
      targetUtilization: state.targetUtilization,
      paygDiscount: state.paygDiscount,
      riDiscount: state.riDiscount,
      priceUnit: state.priceUnit
    }
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `fabric-capacity-config-${localDateStamp()}.json`;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

function importConfigFromFile(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const parsed = JSON.parse(reader.result);
      const incoming = parsed && parsed.state ? parsed.state : parsed;
      if (!incoming || typeof incoming !== "object") throw new Error("Invalid config file.");
      if (parsed.format && parsed.format !== CONFIG_FORMAT) {
        if (!confirm("This file isn't tagged as a Fabric Capacity Planner config. Import anyway?")) return;
      }
      // Discounts may live under state (current format) or at the top level
      // (older/flat exports). Pick whichever is present.
      const incomingPaygDiscount = incoming.paygDiscount != null ? incoming.paygDiscount : parsed.paygDiscount;
      const incomingRiDiscount = incoming.riDiscount != null ? incoming.riDiscount : parsed.riDiscount;
      const base = defaultState();
      const demand = normalizeDemand(incoming.demand);
      const merged = {
        ...base,
        ...incoming,
        riCu: toRiCu(incoming.riCu != null ? incoming.riCu : incoming.riSku),
        pricing: Array.isArray(incoming.pricing) && incoming.pricing.length === base.pricing.length
          ? incoming.pricing : base.pricing,
        demand,
        riOverride: alignOverrides(incoming.riOverride, demand.length),
        startMonth: typeof incoming.startMonth === "string" ? incoming.startMonth : base.startMonth,
        planMode: incoming.planMode === "date" ? "date" : "month",
        reservations: normalizeReservations(incoming.reservations),
        paygDiscount: clampDiscount(incomingPaygDiscount),
        riDiscount: clampDiscount(incomingRiDiscount),
        priceUnit: incoming.priceUnit === "month" ? "month" : "hour",
        whatIfStart: normalizeWhatIfStart(incoming.whatIfStart, demand.length)
      };
      Object.assign(state, merged);
      syncPlanLength();
      saveState();
      $("#bulkCu").value = "";
      renderControls();
      renderPricing();
      renderPlan();
    } catch (err) {
      alert("Could not import config: " + err.message);
    }
  };
  reader.onerror = () => alert("Could not read file.");
  reader.readAsText(file);
}

// Minimal RFC-4180-ish CSV line parser (handles quoted fields and "" escapes).
function parseCsvLine(line) {
  const out = [];
  let cur = "", quoted = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (quoted) {
      if (c === '"') {
        if (line[i + 1] === '"') { cur += '"'; i++; }
        else quoted = false;
      } else cur += c;
    } else if (c === '"') {
      quoted = true;
    } else if (c === ",") {
      out.push(cur); cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out;
}

// Import an Azure reservations CSV export and build the RI capacity timeline:
// switches the plan to "date" mode, sets month 1 to the earliest reservation's
// purchase month (shown as MMM-YY), and adds each reservation as an additive
// entry (state.reservations) spanning its own term. The plan length extends to
// the latest expiry; each month's RI CU is the sum of every reservation active
// that month. computeMonth then prices that CU and recalculates totals/charts.
function importReservationsFromFile(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = "";
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const text = String(reader.result).replace(/^\uFEFF/, "");
      const lines = text.split(/\r?\n/).filter(l => l.trim() !== "");
      if (lines.length < 2) throw new Error("No reservation rows found.");

      const header = parseCsvLine(lines[0]).map(h => h.trim().toLowerCase());
      const ci = {
        purchase: header.indexOf("purchase date"),
        expiration: header.indexOf("expiration date"),
        term: header.indexOf("term"),
        qty: header.indexOf("quantity"),
        region: header.indexOf("region")
      };
      if (ci.purchase < 0 || ci.qty < 0 || (ci.expiration < 0 && ci.term < 0)) {
        throw new Error("Missing required columns (Purchase date, Quantity, and Expiration date or Term).");
      }

      const reservations = [];
      for (let i = 1; i < lines.length; i++) {
        const f = parseCsvLine(lines[i]);
        const startAbs = absMonthFromDate(f[ci.purchase]);
        const qty = Math.max(0, Math.round(+f[ci.qty] || 0));
        if (startAbs == null || qty <= 0) continue;
        // Prefer the explicit Expiration date column to determine the final
        // covered month; fall back to Purchase date + Term when it's absent.
        let expiryAbs = ci.expiration >= 0 ? absMonthFromDate(f[ci.expiration]) : null;
        if (expiryAbs == null) {
          const termStr = ci.term >= 0 ? (f[ci.term] || "").trim() : "";
          const termMatch = /P(\d+)Y/i.exec(termStr);
          if (!termMatch) continue;
          expiryAbs = startAbs + (+termMatch[1]) * 12;
        }
        if (expiryAbs <= startAbs) continue;
        reservations.push({
          startAbs,
          expiryAbs,
          qty,
          region: ci.region >= 0 ? (f[ci.region] || "").trim().toLowerCase() : ""
        });
      }
      if (!reservations.length) throw new Error("No valid reservations could be parsed.");

      const earliest = Math.min(...reservations.map(r => r.startAbs));
      const latestExpiry = Math.max(...reservations.map(r => r.expiryAbs));
      const n = latestExpiry - earliest; // last active month = index n - 1
      if (n < 1) throw new Error("Reservation dates produced an empty timeline.");

      const { year, month1 } = ymFromAbs(earliest);
      state.startMonth = `${year}-${String(month1).padStart(2, "0")}`;
      state.planMode = "date";
      // Imported reservations become additive entries anchored to plan-row
      // indices (0 = earliest purchase month). Each covers its own term, so a
      // month's RI CU is the sum of every reservation active that month. The
      // base/global RI is reset to 0 so the import is fully described by these.
      state.riCu = 0;
      state.reservations = reservations.map(r => ({
        start: r.startAbs - earliest,
        term: (r.expiryAbs - r.startAbs) > 12 ? 3 : 1,
        cu: r.qty
      }));
      state.demand = Array.from({ length: n }, (_, i) =>
        i < state.demand.length ? Math.max(0, +state.demand[i] || 0) : 0);
      state.riOverride = Array(n).fill(null);
      syncPlanLength();

      // Align region/pricing to the reservations' region when recognized so
      // the reserved-CU cost reflects the right price list.
      const region = (reservations.find(r => r.region) || {}).region;
      if (region && REGIONS.some(r => r.id === region)) {
        state.region = region;
        const p = pricingForRegion(region);
        if (p) state.pricing = p;
      }

      saveState();
      $("#bulkCu").value = "";
      renderControls();
      renderPricing();
      renderPlan();
      alert(`Imported ${reservations.length} reservation(s).\nPlan spans ${n} months: ${monthLabel(0)} to ${monthLabel(n - 1)}.`);
    } catch (err) {
      alert("Could not import reservations: " + err.message);
    }
  };
  reader.onerror = () => alert("Could not read file.");
  reader.readAsText(file);
}

function bindControls() {
  document.addEventListener("click", closeRowMenus);
  document.querySelectorAll("#planMode button[data-mode]").forEach(btn => {
    btn.addEventListener("click", () => {
      const mode = btn.dataset.mode === "date" ? "date" : "month";
      if (mode === state.planMode) return;
      // Date mode needs a calendar anchor. If none exists yet (e.g. the user
      // never imported reservations), anchor month 1 to the current month.
      if (mode === "date" && !state.startMonth) {
        const now = new Date();
        state.startMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      }
      state.planMode = mode;
      saveState();
      renderPlan();
    });
  });
  document.querySelectorAll("#priceUnit button[data-unit]").forEach(btn => {
    btn.addEventListener("click", () => {
      const unit = btn.dataset.unit === "month" ? "month" : "hour";
      if (unit === state.priceUnit) return;
      state.priceUnit = unit;
      saveState();
      renderPricing();
    });
  });
  $("#riCu").addEventListener("input", e => {
    const cleaned = e.target.value.replace(/[^0-9]/g, "");
    if (cleaned !== e.target.value) e.target.value = cleaned;
    state.riCu = cleaned === "" ? 0 : Math.max(0, parseInt(cleaned, 10) || 0);
    saveState(); renderPlan();
  });
  $("#region").addEventListener("change", e => {
    state.region = e.target.value;
    const newPricing = pricingForRegion(state.region);
    if (newPricing) state.pricing = newPricing;
    saveState(); renderControls(); renderPricing(); renderPlan();
  });
  $("#riTerm").addEventListener("change", e => { state.riTerm = +e.target.value; saveState(); renderControls(); renderPricing(); renderPlan(); });
  $("#hoursPerMonth").addEventListener("input", e => {
    state.hoursPerMonth = Math.max(1, +e.target.value || 730);
    // Per-month price display is derived from hoursPerMonth, so refresh it too.
    saveState(); renderPricing(); renderPlan();
  });
  $("#applyBulk").addEventListener("click", () => {
    const v = Math.max(0, +$("#bulkCu").value || 0);
    state.demand = Array(state.demand.length).fill(v);
    saveState(); renderPlan();
  });
  $("#exportBtn").addEventListener("click", exportCsv);
  $("#exportConfigBtn").addEventListener("click", exportConfig);
  $("#importConfigBtn").addEventListener("click", () => $("#importConfigFile").click());
  $("#importConfigFile").addEventListener("change", importConfigFromFile);
  $("#importRiBtn").addEventListener("click", () => $("#importRiFile").click());
  $("#importRiFile").addEventListener("change", importReservationsFromFile);
  $("#whatIfSku").addEventListener("change", e => {
    state.whatIfSku = e.target.value; saveState(); renderPlan();
  });
  $("#whatIfTerm").addEventListener("change", e => {
    state.whatIfTerm = +e.target.value; saveState(); renderPlan();
  });
  $("#whatIfStart").addEventListener("change", e => {
    state.whatIfStart = normalizeWhatIfStart(e.target.value, state.demand.length);
    saveState(); renderPlan();
  });
  $("#topupIncrement").addEventListener("change", e => {
    state.topupIncrement = e.target.value; saveState(); renderPlan();
  });
  $("#targetUtilization").addEventListener("input", e => {
    state.targetUtilization = Math.max(1, Math.min(100, +e.target.value || 100));
    $("#targetUtilizationOut").textContent = `${state.targetUtilization}%`;
    saveState(); renderPlan();
  });
  $("#paygDiscount").addEventListener("input", e => {
    const cleaned = sanitizeDecimal(e.target.value);
    if (cleaned !== e.target.value) e.target.value = cleaned;
    state.paygDiscount = clampDiscount(cleaned);
    saveState(); renderPricing(); renderPlan();
  });
  $("#riDiscount").addEventListener("input", e => {
    const cleaned = sanitizeDecimal(e.target.value);
    if (cleaned !== e.target.value) e.target.value = cleaned;
    state.riDiscount = clampDiscount(cleaned);
    saveState(); renderPricing(); renderPlan();
  });
  $("#resetBtn").addEventListener("click", () => {
    if (!confirm("Reset all inputs and clear saved data for this profile?")) return;
    localStorage.removeItem(storageKey());
    Object.assign(state, defaultState());
    $("#bulkCu").value = "";
    renderControls(); renderPricing(); renderPlan();
  });
}

renderControls();
renderPricing();
renderPlan();
bindControls();

function migrateLegacyKey() {
  try {
    const legacy = localStorage.getItem("fabricCapacityPlanner.v2");
    if (!legacy) return;
    const target = storageKey();
    if (!localStorage.getItem(target)) {
      localStorage.setItem(target, legacy);
    }
    localStorage.removeItem("fabricCapacityPlanner.v2");
  } catch {}
}