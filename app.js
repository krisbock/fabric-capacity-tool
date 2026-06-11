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

// Human-readable label for a plan row (1-based sequence number).
function monthLabel(i) {
  return String(i + 1);
}

// Insert a copy of an existing plan row above or below it. The new row
// inherits the source row's demand and RI override, then everything is
// recomputed (row numbers, costs, totals, charts).
function insertPlanRow(index, where) {
  if (index < 0 || index >= state.demand.length) return;
  const at = where === "above" ? index : index + 1;
  state.demand.splice(at, 0, state.demand[index]);
  state.riOverride.splice(at, 0, state.riOverride[index]);
  saveState();
  renderPlan();
}

// Close any open per-row insert menus.
function closeRowMenus() {
  document.querySelectorAll("[data-row-menu]").forEach(m => { m.hidden = true; });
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
  topupIncrement: "F2",
  targetUtilization: 100,
  // Enterprise Agreement discounts (percent off list rates).
  paygDiscount: 0,
  riDiscount: 0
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

// Format a USD/hour rate for the read-only discounted price cells.
function fmtRate(n) {
  return (+n || 0).toFixed(4);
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
      paygDiscount: clampDiscount(saved.paygDiscount),
      riDiscount: clampDiscount(saved.riDiscount)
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
  const riCu = override != null ? override : (+state.riCu || 0);
  const riCost = riCu > 0 ? riHourlyPerCu(state.riTerm) * riCu * state.hoursPerMonth : 0;

  const shortfall = Math.max(0, cuRequired - riCu);
  const topup = computeTopup(shortfall);
  const paygCost = topup ? topup.paygPerHour * state.hoursPerMonth : 0;

  return {
    riName: riCu > 0 ? `${riCu} CU` : "None",
    riCu, riCost,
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

function renderPlan() {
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
    return `
      <tr>
        <td class="month-cell">
          <span class="row-num">${monthLabel(i)}</span>
          <span class="row-actions">
            <button type="button" class="row-add-btn" data-add-row="${i}" title="Insert a row" aria-label="Insert a row">+</button>
            <span class="row-menu" data-row-menu="${i}" hidden>
              <button type="button" data-insert="above" data-row="${i}">Insert row above</button>
              <button type="button" data-insert="below" data-row="${i}">Insert row below</button>
            </span>
          </span>
        </td>
        <td><input type="number" min="0" step="1" data-month="${i}" value="${cu}" onclick="this.select()"></td>
        <td>
          <input type="text" inputmode="numeric" pattern="[0-9]*" data-override="${i}"
                 value="${state.riOverride[i] != null ? state.riOverride[i] : ""}"
                 placeholder="${state.riCu || 0}" onclick="this.select()">
        </td>
        <td>${r.riCu}</td>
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
      state.riOverride[i] = cleaned === "" ? null : Math.max(0, parseInt(cleaned, 10) || 0);
      saveState();
      const liveResults = state.demand.map((cu, idx) => computeMonth(cu, idx));
      renderWhatIf(liveResults);
      renderChart(liveResults);
    });
    inp.addEventListener("change", () => renderPlan());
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
  const tbody = $("#priceTable tbody");
  const pf = paygFactor();
  const rf = riFactor();
  tbody.innerHTML = state.pricing.map((s, i) => `
    <tr>
      <td>${s.name}</td>
      <td>${s.cu}</td>
      <td><input type="number" step="0.0001" min="0" data-field="payg" data-i="${i}" value="${s.payg}"></td>
      <td class="ea-col">${fmtRate(s.payg * pf)}</td>
      <td><input type="number" step="0.0001" min="0" data-field="ri1"  data-i="${i}" value="${s.ri1}"></td>
      <td class="ea-col">${fmtRate(s.ri1 * rf)}</td>
    </tr>
  `).join("");

  tbody.querySelectorAll("input").forEach(inp => {
    inp.addEventListener("input", e => {
      const i = +e.target.dataset.i;
      const f = e.target.dataset.field;
      state.pricing[i][f] = Math.max(0, +e.target.value || 0);
      const s = state.pricing[i];
      const cells = e.target.closest("tr").cells;
      cells[3].textContent = fmtRate(s.payg * paygFactor());
      cells[5].textContent = fmtRate(s.ri1 * riFactor());
      saveState(); renderPlan();
    });
  });
}

function renderChart(results) {
  if (!results) results = state.demand.map((cu, i) => computeMonth(cu, i));
  const W = 800, H = 320;
  const pad = { l: 50, r: 16, t: 14, b: 28 };
  const innerW = W - pad.l - pad.r;
  const innerH = H - pad.t - pad.b;
  const n = results.length;
  const groupW = innerW / n;
  const barW = Math.max(10, Math.min(48, groupW - 12));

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
      ${total > 0 ? `<text class="total-label" x="${gx + barW / 2}" y="${topY - 4}" text-anchor="middle">${money(total)}</text>` : ""}
      <text class="month-label" x="${gx + barW / 2}" y="${H - 10}">${monthLabel(i)}</text>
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

function computeWhatIfMonth(cuRequired) {
  const ri = getSku(state.whatIfSku);
  const riCu = ri ? ri.cu : 0;
  const riCost = ri ? riHourly(ri, state.whatIfTerm) * riFactor() * state.hoursPerMonth : 0;
  const shortfall = Math.max(0, cuRequired - riCu);
  const topup = computeTopup(shortfall);
  const paygCost = topup ? topup.paygPerHour * state.hoursPerMonth : 0;
  return { riCost, paygCost, total: riCost + paygCost, shortfall };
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

  const cur = currentResults.map(r => r.total);
  const wi  = state.demand.map(cu => computeWhatIfMonth(cu).total);
  const curTotal = cur.reduce((a, b) => a + b, 0);
  const wiTotal  = wi.reduce((a, b) => a + b, 0);
  const savings  = curTotal - wiTotal;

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
  const n = cur.length;

  const max = Math.max(1, ...cur, ...wi);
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
    `<text class="x-label" x="${x(i)}" y="${H - 14}">${i + 1}</text>`
  ).join("");
  xLabels.length && 0;
  const xAxisTitle = `<text class="x-label" x="${pad.l + innerW / 2}" y="${H - 2}">Month</text>`;

  const path = arr => "M " + arr.map((v, i) => `${x(i)} ${y(v)}`).join(" L ");
  const dots = (arr, cls) => arr.map((v, i) =>
    `<circle class="${cls}" cx="${x(i)}" cy="${y(v)}" r="3"><title>Month ${i + 1}: ${money2(v)}</title></circle>`
  ).join("");

  host.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">
      ${gridLines.join("")}
      <line class="axis" x1="${pad.l}" x2="${pad.l}" y1="${pad.t}" y2="${pad.t + innerH}"/>
      <line class="axis" x1="${pad.l}" x2="${W - pad.r}" y1="${pad.t + innerH}" y2="${pad.t + innerH}"/>
      <path class="line-cur" d="${path(cur)}"/>
      <path class="line-wi"  d="${path(wi)}"/>
      ${dots(cur, "dot-cur")}
      ${dots(wi,  "dot-wi")}
      ${xLabels}
      ${xAxisTitle}
    </svg>`;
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
      whatIfSku: state.whatIfSku,
      whatIfTerm: state.whatIfTerm,
      topupIncrement: state.topupIncrement,
      targetUtilization: state.targetUtilization,
      paygDiscount: state.paygDiscount,
      riDiscount: state.riDiscount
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
        paygDiscount: clampDiscount(incomingPaygDiscount),
        riDiscount: clampDiscount(incomingRiDiscount)
      };
      Object.assign(state, merged);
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

function bindControls() {
  document.addEventListener("click", closeRowMenus);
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
    saveState(); renderPlan();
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
  $("#whatIfSku").addEventListener("change", e => {
    state.whatIfSku = e.target.value; saveState(); renderPlan();
  });
  $("#whatIfTerm").addEventListener("change", e => {
    state.whatIfTerm = +e.target.value; saveState(); renderPlan();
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