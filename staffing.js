"use strict";

const { snapshots, composition } = window.staffing;
const [latest] = snapshots;
const oldest = snapshots.at(-1);
const network = composition.find(row => row.region === "Δίκτυο");
const schoolRows = composition.filter(row => row.school);
const regions = composition.filter(row => !row.school && row.region !== "Δίκτυο");
const level = document.getElementById("staffing-level");
const highlight = document.getElementById("staffing-highlight");
const integer = new Intl.NumberFormat("el-GR");
const decimal = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const percent = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("el-GR", { dateStyle: "long", timeZone: "UTC" });
const collator = new Intl.Collator("el");
const demandSteps = Math.max(1, Math.ceil(Math.max(...composition
  .filter(row => Number.isInteger(row.choices)).map(row => row.choices / row.places))));

const tip = document.createElement("div");
tip.className = "tooltip";
tip.setAttribute("role", "tooltip");
tip.hidden = true;
document.body.append(tip);

function node(tag, label, className) {
  const element = document.createElement(tag);
  if (label !== undefined) element.textContent = label;
  if (className) element.className = className;
  return element;
}

function range([low, high], fmt = percent, suffix = "%") {
  return (low === high ? fmt.format(low) : fmt.format(low) + "–" + fmt.format(high)) + suffix;
}

/* ---------- Tooltip, as on the admissions page ---------- */

function showDetails(target, title, details, event) {
  const list = node("dl");
  for (const [label, value] of details) list.append(node("dt", label), node("dd", value));
  tip.replaceChildren(node("strong", title), list);
  tip.hidden = false;
  const box = target.getBoundingClientRect();
  const x = event?.pointerType === "mouse" ? event.clientX : box.left + 12;
  const y = event?.pointerType === "mouse" ? event.clientY : box.bottom;
  tip.style.left = `${Math.max(12, Math.min(x + 12, window.innerWidth - tip.offsetWidth - 12))}px`;
  tip.style.top = `${y + tip.offsetHeight + 20 < window.innerHeight ? y + 12 : Math.max(12, y - tip.offsetHeight - 12)}px`;
}

function hideDetails() { tip.hidden = true; }

function attachDetails(target, title, details) {
  target.tabIndex = 0;
  target.setAttribute("aria-label", `${title}. ${details.map(([label, value]) => `${label}: ${value}`).join(". ")}`);
  target.addEventListener("pointerenter", event => showDetails(target, title, details, event));
  target.addEventListener("pointermove", event => { if (event.pointerType === "mouse") showDetails(target, title, details, event); });
  target.addEventListener("pointerleave", () => { if (document.activeElement !== target) hideDetails(); });
  target.addEventListener("focus", () => showDetails(target, title, details));
  target.addEventListener("blur", hideDetails);
  target.addEventListener("click", event => showDetails(target, title, details, event));
}

/* ---------- Bars ---------- */

function mixBar(share, counts) {
  const [low, high] = share;
  const bar = node("div", undefined, counts ? "mix large" : "mix");
  bar.setAttribute("aria-hidden", "true");
  const widths = [100 - high, high - low, low];
  const labels = counts ?? ["", "", ""];
  ["permanent", "uncertain", "substitute"].forEach((name, i) => {
    if (widths[i] <= 0) return;
    const segment = node("span", labels[i], name);
    segment.style.width = widths[i] + "%";
    bar.append(segment);
  });
  return bar;
}

/* A bar from 0 to value on a scale of `maximum` with `steps` gridlines. */
function metric(label, value, maximum, steps, text, minimum) {
  const cell = node("div");
  cell.append(node("span", label, "mobile-label"));
  const wrap = node("div", undefined, "metric");
  const track = node("div", undefined, "metric-track");
  track.style.setProperty("--steps", steps);
  track.setAttribute("aria-hidden", "true");
  const bar = node("i", undefined, minimum ? "minimum" : "");
  bar.style.left = "0";
  bar.style.width = `${Math.max(0.6, 100 * value / maximum)}%`;
  track.append(bar);
  wrap.append(track, node("span", text, "metric-value"));
  cell.append(wrap);
  return cell;
}

/* ---------- Rows ---------- */

function demandText(row) {
  return (row.complete ? "" : "≥") + decimal.format(row.choices / row.places);
}

function details(row) {
  const lower = row.complete ? "" : "≥";
  const result = [
    ["Θέσεις τετραετούς θητείας", integer.format(row.places)],
    ["Υποψήφιοι με 1η προτίμηση", lower + integer.format(row.choices)],
    ["Υποψήφιοι ανά θέση", demandText(row)],
    ["Θέσεις που καλύφθηκαν", `${integer.format(row.filled)} (${percent.format(100 * row.filled / row.places)}%)`],
    ["Μόνιμοι", `${integer.format(row.permanent)} (${range([100 - row.share[1], 100 - row.share[0]])})`],
    ["Αναπληρωτές", `${range(row.substitutes, integer, "")} (${range(row.share)})`],
  ];
  if (row.substitutes[0] !== row.substitutes[1]) {
    result.push(["Εύρος αναπληρωτών", "Ανάκληση πρόσληψης χωρίς σχολείο"]);
  }
  if (!row.complete) result.push(["Σημείωση", "Λείπει μέρος των πινάκων αιτήσεων"]);
  return result;
}

function chartRow(row) {
  const isSchool = Boolean(row.school);
  const line = node("div", undefined, "staffing-row" + (isSchool ? "" : " region")
    + (isSchool && row.code === highlight.value ? " highlighted" : ""));
  const name = isSchool ? row.school : `${row.region} · σύνολο`;
  line.append(node("div", name, "mark-label"));
  const demand = metric("Υποψήφιοι με 1η προτίμηση ανά θέση", row.choices / row.places, demandSteps, demandSteps,
    demandText(row), !row.complete);
  demand.querySelector(".metric-track").classList.add("demand");
  line.append(demand);
  line.append(metric("Θέσεις θητείας που καλύφθηκαν", 100 * row.filled / row.places, 100, 2,
    `${integer.format(row.filled)} / ${integer.format(row.places)}`));
  const mix = node("div");
  mix.append(node("span", "Μόνιμοι / Αναπληρωτές", "mobile-label"), mixBar(row.share));
  line.append(mix);
  attachDetails(line, name, details(row));
  return line;
}

function renderSchools() {
  hideDetails();
  const visible = schoolRows.filter(row => !level.value || row.level === level.value);
  const ratio = row => row.choices / row.places;
  const blocks = regions.flatMap(region => {
    const rows = visible.filter(row => row.region === region.region)
      .sort((a, b) => ratio(b) - ratio(a) || collator.compare(a.school, b.school));
    if (!rows.length) return [];
    const block = node("div", undefined, "staffing-region");
    block.setAttribute("role", "group");
    block.setAttribute("aria-label", region.region);
    // Regional totals cover both levels, so show only the heading when filtered.
    block.append(level.value ? node("div", region.region, "staffing-region-title") : chartRow(region));
    for (const row of rows) block.append(chartRow(row));
    return [block];
  });
  document.getElementById("staffing-regions").replaceChildren(...blocks);
}

/* ---------- Network panel ---------- */

document.getElementById("staffing-date").textContent =
  `Απογραφή ${dateFormat.format(new Date(latest.date))} · ${latest.year} · ${latest.schoolCount} σχολεία`;

const substitutes = range(network.substitutes, integer, "");
const total = range(network.substitutes.map(n => n + network.permanent), integer, "");
document.getElementById("staffing-network-summary").textContent =
  `${total} τοποθετήσεις εκπαιδευτικών σε ισχύ: ${integer.format(network.permanent)} μόνιμοι και ${substitutes} αναπληρωτές.`;
const labels = node("div", undefined, "network-labels");
labels.append(node("span", `Μόνιμοι ${range([100 - network.share[1], 100 - network.share[0]])}`, "permanent"),
  node("span", `Αναπληρωτές ${range(network.share)}`, "substitute"));
document.getElementById("staffing-network-mix").append(labels,
  mixBar(network.share, [integer.format(network.permanent), "", substitutes]));

function stat(list, label, value, note) {
  const row = node("div");
  const dd = node("dd", value);
  if (note) dd.append(" ", node("small", note));
  row.append(node("dt", label), dd);
  list.append(row);
}

const counts = document.getElementById("staffing-counts");
const [twoYear, fourYear, secondments] = latest.totals;
stat(counts, "Διετής θητεία", integer.format(twoYear));
stat(counts, "Τετραετής θητεία", integer.format(fourYear));
stat(counts, "Απόσπαση", integer.format(secondments));
stat(counts, "Σύνολο μονίμων", integer.format(network.permanent));

document.getElementById("staffing-years").textContent = `Από το ${oldest.year} στο ${latest.year}`;
const comparison = document.getElementById("staffing-comparison");
const change = (first, last) => (first === "na" ? "—" : integer.format(first)) + " → " + integer.format(last);
stat(comparison, "Σχολεία", change(oldest.schoolCount, latest.schoolCount));
stat(comparison, "Μόνιμοι με διετή θητεία", change(oldest.totals[0], latest.totals[0]));
stat(comparison, "Μόνιμοι με τετραετή θητεία", change(oldest.totals[1], latest.totals[1]),
  oldest.totals[1] === "na" ? "νέος θεσμός" : undefined);
stat(comparison, "Μόνιμοι με απόσπαση", change(oldest.totals[2], latest.totals[2]));
stat(comparison, "Προσλήψεις αναπληρωτών", change(oldest.totals[3], latest.totals[3]));

/* ---------- School chart ---------- */

document.getElementById("staffing-tenure-summary").textContent =
  `Το ${latest.year} προκηρύχθηκαν ${integer.format(network.places)} θέσεις τετραετούς θητείας. ` +
  `Τις διεκδίκησαν ως 1η προτίμηση τουλάχιστον ${integer.format(network.choices)} υποψήφιοι ` +
  `και καλύφθηκαν ${integer.format(network.filled)} (${percent.format(100 * network.filled / network.places)}%).`;

const axis = document.getElementById("demand-axis");
for (let step = 0; step <= demandSteps; step++) {
  const tick = node("span", step === 1 ? "1 ανά θέση" : integer.format(step), step === 1 ? "parity" : undefined);
  tick.style.left = `${100 * step / demandSteps}%`;
  axis.append(tick);
}

for (const row of [...schoolRows].sort((a, b) => collator.compare(a.school, b.school))) {
  highlight.add(new Option(row.school, row.code));
}
const stored = new URLSearchParams(location.search).get("school");
if (schoolRows.some(row => row.code === stored)) highlight.value = stored;

level.addEventListener("change", renderSchools);
highlight.addEventListener("change", () => {
  const chosen = schoolRows.find(row => row.code === highlight.value);
  if (chosen && level.value && chosen.level !== level.value) level.value = "";
  const url = new URL(location.href);
  if (highlight.value) url.searchParams.set("school", highlight.value); else url.searchParams.delete("school");
  history.replaceState(null, "", url);
  renderSchools();
});
window.addEventListener("scroll", hideDetails, true);
document.addEventListener("keydown", event => { if (event.key === "Escape") hideDetails(); });
renderSchools();
