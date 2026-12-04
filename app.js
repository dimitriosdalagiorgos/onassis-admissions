"use strict";

const { rows, phases } = window.admissions;
const filters = Object.fromEntries(["level", "year", "phase", "grade", "school"].map(id => [id, document.getElementById(id)]));
const charts = document.getElementById("charts");
const layoutButtons = [...document.querySelectorAll("[data-layout]")];
const schoolYears = [...new Set(rows.map(row => row.year))].sort();
const firstYearBySchool = new Map();
for (const year of schoolYears) {
  for (const row of rows) {
    if (row.year === year && !firstYearBySchool.has(row.code)) firstYearBySchool.set(row.code, year);
  }
}
const integer = new Intl.NumberFormat("el-GR");
const decimal = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2 });
const percent = new Intl.NumberFormat("el-GR", { style: "percent", maximumFractionDigits: 1 });
const collator = new Intl.Collator("el");
const tip = document.createElement("div");
tip.className = "tooltip";
tip.id = "plot-details";
tip.setAttribute("role", "tooltip");
tip.hidden = true;
document.body.append(tip);
let view = "scores";
let layout = "years";
let selected = null;

function node(tag, label, className) {
  const element = document.createElement(tag);
  if (label !== undefined) element.textContent = label;
  if (className) element.className = className;
  return element;
}

for (const stage of ["main", "09", "11"]) filters.phase.add(new Option(phases[stage], stage));

function matching(row, includeSchool = true) {
  return row.phase === filters.phase.value
    && (filters.level.value === "all" || row.level === filters.level.value)
    && (filters.year.value === "all" || row.year === filters.year.value)
    && (row.phase === "main" || filters.grade.value === "all" || row.grade === filters.grade.value)
    && (!includeSchool || filters.school.value === "all" || row.code === filters.school.value);
}

function updateSchools() {
  const previous = filters.school.value;
  const choices = new Map(rows.filter(r => matching(r, false)).map(r => [r.code, r.school]));
  filters.school.replaceChildren(new Option("Όλα τα σχολεία", "all"));
  for (const [code, school] of [...choices].sort((a, b) => collator.compare(a[1], b[1]))) {
    filters.school.add(new Option(school, code));
  }
  if (choices.has(previous)) filters.school.value = previous;
}

function isHighlighted(row) {
  return row.code === selected;
}

function amount(value, fmt = integer, qualified = false) {
  return value == null ? "—" : (qualified ? "≥ " : "") + fmt.format(value);
}

function detailsFor(row, mode = view) {
  if (mode === "attendance") {
    const minimum = row.attendanceStatus === "minimum";
    return [["Αιτήσεις", amount(row.applications)], ["Εξετασθέντες", amount(row.attended, integer, minimum)],
      ["Συμμετοχή", amount(row.attendanceRate, percent, minimum)], ["Επιτυχόντες", amount(row.winners)],
      ["Τεκμηρίωση", minimum ? "Κατώτατο όριο" : row.attended == null ? "Μη διαθέσιμη" : "Ακριβές πλήθος"],
      ["Κατάλογος αιτήσεων", row.roster || "—"]];
  }
  const box = row.box;
  return [["Πλήθος βαθμών", amount(box.n)], ["Ελάχιστο", amount(box.min, decimal)],
    ["Πρώτο τεταρτημόριο", amount(box.q1, decimal)], ["Διάμεσος", amount(box.med, decimal)],
    ["Μέση τιμή", amount(box.mean, decimal)], ["Τρίτο τεταρτημόριο", amount(box.q3, decimal)],
    ["Μέγιστο", amount(box.max, decimal)]];
}

function showDetails(button, title, details, event) {
  const detailList = node("dl");
  for (const [label, value] of details) detailList.append(node("dt", label), node("dd", value));
  tip.replaceChildren(node("strong", title), detailList);
  tip.hidden = false;
  const focus = button.getBoundingClientRect();
  const x = event?.pointerType === "mouse" ? event.clientX : focus.left;
  const y = event?.pointerType === "mouse" ? event.clientY : focus.bottom;
  tip.style.left = `${Math.max(12, Math.min(x + 12, window.innerWidth - tip.offsetWidth - 12))}px`;
  tip.style.top = `${y + tip.offsetHeight + 20 < window.innerHeight ? y + 12 : Math.max(12, y - tip.offsetHeight - 12)}px`;
}

function hideDetails() { tip.hidden = true; }

function attachDetails(button, title, details) {
  button.setAttribute("aria-label", `${title}. ${details.map(([label, value]) => `${label} ${value}`).join(". ")}`);
  button.addEventListener("pointerenter", event => showDetails(button, title, details, event));
  button.addEventListener("pointerleave", () => { if (document.activeElement !== button) hideDetails(); });
  button.addEventListener("focus", () => showDetails(button, title, details));
  button.addEventListener("blur", hideDetails);
  button.addEventListener("click", event => showDetails(button, title, details, event));
}

function mark(kind, start, stop) {
  const item = node("i", undefined, kind);
  item.style.left = `${start}%`;
  if (stop !== undefined) item.style.width = `${Math.max(0, stop - start)}%`;
  item.setAttribute("aria-hidden", "true");
  return item;
}

function schoolLabel(row) {
  const school = filters.level.value === "all" ? row.school : row.school.replace(/^(Λύκειο|Γυμνάσιο) /, "");
  return row.phase === "main" ? school : `${school} · ${row.grade}`;
}

function axisLabels(maximum) {
  const labels = node("div", undefined, "axis-labels");
  labels.setAttribute("aria-hidden", "true");
  for (let step = 0; step <= 4; step++) labels.append(node("span", amount(Math.round(maximum * step / 4))));
  return labels;
}

function hasMarks(row, mode = view) {
  return Boolean(row && (mode === "scores" ? row.box : row.applications !== null || row.attended !== null));
}

function plotCell(group, year, maximum, mode = view) {
  const row = group.records.get(year);
  if (!hasMarks(row, mode)) {
    let message = "Χωρίς διαθέσιμα στοιχεία";
    if (year < firstYearBySchool.get(group.school.code)) message = "Εκτός δικτύου το έτος αυτό";
    else if (mode === "scores" && row?.restricted) message = "Μικρή ομάδα";
    return node("span", message, "plot-missing");
  }
  const button = node("button", undefined, "track");
  button.type = "button";
  if (mode === "scores") {
    const b = row.box;
    button.append(mark("whisker", b.whislo, b.whishi), mark("cap", b.whislo), mark("cap", b.whishi),
      mark("box", b.q1, b.q3), mark("median", b.med));
  } else {
    if (row.applications != null) button.append(mark("applications-bar", 0, 100 * row.applications / maximum));
    if (row.attended != null) button.append(mark(`attendance-bar ${row.attendanceStatus}`, 0, 100 * row.attended / maximum));
  }
  attachDetails(button, `${row.school} · ${row.year} · ${row.grade}`, detailsFor(row, mode));
  return button;
}

function groupBySchool(records) {
  const groups = new Map();
  for (const row of records) {
    const key = `${row.code}:${row.grade}`;
    if (!groups.has(key)) groups.set(key, { school: row, records: new Map() });
    groups.get(key).records.set(row.year, row);
  }
  return [...groups.values()].sort((a, b) => firstYearBySchool.get(a.school.code)
    .localeCompare(firstYearBySchool.get(b.school.code))
    || collator.compare(schoolLabel(a.school), schoolLabel(b.school)));
}

function yearComparison(groups, years, maximum) {
  const panel = node("div", undefined, "chart year-comparison");
  panel.style.setProperty("--year-count", years.length);
  const header = node("div", undefined, "comparison-heading");
  header.append(node("span", "Σχολείο", "chart-key"));
  for (const year of years) {
    const column = node("div");
    column.append(node("h3", year), axisLabels(maximum));
    header.append(column);
  }
  panel.append(header);
  for (const group of groups) {
    const line = node("div", undefined, `comparison-row${isHighlighted(group.school) ? " highlighted" : ""}`);
    line.dataset.school = group.school.code;
    line.append(schoolToggle(group.school, schoolLabel(group.school)));
    for (const year of years) line.append(plotCell(group, year, maximum));
    line.addEventListener("click", event => {
      if (!event.target.closest(".school-toggle")) toggleSchool(group.school.code);
    });
    panel.append(line);
  }
  return panel;
}

function schoolComparison(group, years, maximum) {
  const panel = node("section", undefined, `chart school-comparison${isHighlighted(group.school) ? " highlighted" : ""}`);
  panel.dataset.school = group.school.code;
  const heading = node("h3");
  heading.append(schoolToggle(group.school, schoolLabel(group.school)));
  panel.append(heading);
  panel.addEventListener("click", event => {
    if (!event.target.closest(".school-toggle")) toggleSchool(group.school.code);
  });
  const axis = node("div", undefined, "school-year-row");
  axis.append(node("span", "Έτος", "chart-key"), axisLabels(maximum));
  panel.append(axis);
  for (const year of years) {
    const line = node("div", undefined, "school-year-row");
    line.append(node("span", year, "mark-label"), plotCell(group, year, maximum));
    panel.append(line);
  }
  return panel;
}

function schoolToggle(school, label) {
  const button = node("button", label, "mark-label school-toggle");
  button.type = "button";
  button.dataset.toggle = school.code;
  button.setAttribute("aria-expanded", String(school.code === selected));
  button.setAttribute("aria-controls", "school-detail");
  button.title = school.code === selected ? "Κλείσιμο προβολής σχολείου" : "Άνοιγμα προβολής σχολείου";
  button.addEventListener("click", () => toggleSchool(school.code));
  return button;
}

function toggleSchool(code) {
  const refocus = document.activeElement?.closest?.("[data-toggle], .track, #school-detail") !== null;
  selected = selected === code ? null : code;
  render();
  const toggle = charts.querySelector(`[data-toggle="${code}"]`);
  if (refocus && toggle) toggle.focus({ preventScroll: true });
  const detail = document.getElementById("school-detail");
  if (detail) detail.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function signedChange(current, previous, fmt) {
  if (current == null || previous == null) return "";
  const difference = current - previous;
  if (Math.abs(difference) < 1e-9) return "χωρίς μεταβολή";
  return `${difference > 0 ? "+" : "−"}${fmt.format(Math.abs(difference))}`;
}

function schoolDetail(code) {
  const shown = rows.filter(r => r.code === code && r.phase === filters.phase.value
    && (r.phase === "main" || filters.grade.value === "all" || r.grade === filters.grade.value))
    .sort((a, b) => a.year.localeCompare(b.year) || collator.compare(a.grade, b.grade));
  const school = shown[0];
  const panel = node("section", undefined, "school-detail");
  panel.id = "school-detail";
  panel.setAttribute("aria-label", `Προβολή σχολείου: ${school.school}`);
  panel.tabIndex = -1;
  const head = node("div", undefined, "detail-head");
  const titles = node("div");
  titles.append(node("p", `${school.level} · ${phases[filters.phase.value]}`, "detail-kicker"), node("h3", school.school));
  const close = node("button", "Κλείσιμο ✕", "detail-close");
  close.type = "button";
  close.addEventListener("click", () => toggleSchool(code));
  head.append(titles, close);
  panel.append(head);
  if (filters.year.value !== "all") {
    panel.append(node("p", "Η προβολή σχολείου δείχνει όλα τα διαθέσιμα σχολικά έτη.", "detail-note"));
  }

  const groups = groupBySchool(shown);
  const plots = node("div", undefined, "detail-plots");
  const attendanceMax = Math.max(4, Math.ceil(Math.max(0, ...shown.map(r => Math.max(r.applications ?? 0, r.attended ?? 0))) / 4) * 4);
  for (const [mode, title, maximum] of [["scores", "Βαθμοί επιτυχόντων (/100)", 100], ["attendance", "Αιτήσεις και συμμετοχή", attendanceMax]]) {
    const block = node("div", undefined, "detail-plot");
    block.append(node("h4", title));
    const axis = node("div", undefined, "school-year-row");
    axis.append(node("span", "Έτος", "chart-key"), axisLabels(maximum));
    block.append(axis);
    for (const group of groups) {
      for (const year of schoolYears) {
        const line = node("div", undefined, "school-year-row");
        const label = filters.phase.value === "main" ? year : `${year} · ${group.school.grade}`;
        line.append(node("span", label, "mark-label"), plotCell(group, year, maximum, mode));
        block.append(line);
      }
    }
    plots.append(block);
  }
  panel.append(plots);

  const wrap = node("div", undefined, "table-wrap detail-table");
  const table = node("table");
  const thead = node("thead");
  const headRow = node("tr");
  for (const label of ["Έτος", "Τάξη", "Αιτήσεις", "Εξετασθέντες", "Συμμετοχή", "Επιτυχόντες", "Διάμεσος", "Μέση τιμή", "Q1–Q3", "Εύρος", "Πηγές"]) {
    const th = node("th", label);
    th.scope = "col";
    headRow.append(th);
  }
  thead.append(headRow);
  const tbody = node("tbody");
  const previousByGrade = new Map();
  for (const row of shown) {
    const tr = node("tr");
    const lower = row.attendanceStatus === "minimum";
    const previous = previousByGrade.get(row.grade);
    const heading = node("th", row.year);
    heading.scope = "row";
    tr.append(heading, node("td", row.grade));
    const cells = [
      [amount(row.applications), signedChange(row.applications, previous?.applications, integer)],
      [amount(row.attended, integer, lower), ""],
      [amount(row.attendanceRate, percent, lower), ""],
      [amount(row.winners), signedChange(row.winners, previous?.winners, integer)],
      [row.restricted ? "Μικρή ομάδα" : amount(row.box?.med, decimal), signedChange(row.box?.med, previous?.box?.med, decimal)],
      [amount(row.box?.mean, decimal), ""],
      [row.box ? `${decimal.format(row.box.q1)}–${decimal.format(row.box.q3)}` : "—", ""],
      [row.box ? `${decimal.format(row.box.min)}–${decimal.format(row.box.max)}` : "—", ""]
    ];
    for (const [value, change] of cells) {
      const td = node("td", value, "number");
      if (change) td.append(node("small", change, "change"));
      tr.append(td);
    }
    const sourceCell = node("td", undefined, "sources");
    addSourceLinks(sourceCell, row);
    if (row.roster) sourceCell.append(node("small", row.roster, "roster"));
    tr.append(sourceCell);
    tbody.append(tr);
    previousByGrade.set(row.grade, row);
  }
  table.append(thead, tbody);
  wrap.append(table);
  panel.append(wrap);
  return panel;
}

function addSourceLinks(cell, row) {
  const labels = { applications: "Αιτήσεις", results: "Επιτυχόντες", waitlist: "Επιλαχόντες", attendance: "Συμμετοχή", lottery: "Κλήρωση ΔΕΠΠΣ" };
  const shown = new Map();
  for (const source of row.sources) {
    const n = (shown.get(source.role) ?? 0) + 1;
    shown.set(source.role, n);
    const a = node("a", `${labels[source.role] ?? "Πηγή"}${n > 1 ? ` (${n})` : ""}`);
    a.href = source.url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    cell.append(a);
  }
  if (!row.sources.length) cell.textContent = "—";
}

function render() {
  hideDetails();
  document.getElementById("grade-filter").hidden = filters.phase.value === "main";
  updateSchools();
  for (const button of layoutButtons) button.setAttribute("aria-pressed", String(button.dataset.layout === layout));
  const visible = rows.filter(r => matching(r)).sort((a, b) => collator.compare(a.school, b.school)
    || a.year.localeCompare(b.year) || collator.compare(a.grade, b.grade));
  const chartable = visible.filter(hasMarks);
  const maximum = view === "scores" ? 100 : Math.max(4, Math.ceil(Math.max(0, ...chartable.map(
    r => Math.max(r.applications ?? 0, r.attended ?? 0))) / 4) * 4);
  const years = filters.year.value === "all" ? schoolYears : [filters.year.value];
  const groups = groupBySchool(visible);
  if (selected && !groups.some(group => group.school.code === selected)) selected = null;
  charts.className = layout === "schools" ? "chart-grid school-grid" : "chart-grid";
  if (!groups.length) {
    charts.replaceChildren(node("p", "Δεν υπάρχουν διαθέσιμα στοιχεία για αυτά τα φίλτρα.", "chart empty"));
  } else if (layout === "years") {
    charts.replaceChildren(yearComparison(groups, years, maximum));
  } else {
    charts.replaceChildren(...groups.map(group => schoolComparison(group, years, maximum)));
  }
  if (selected) {
    const owners = charts.querySelectorAll(`[data-school="${selected}"]`);
    owners[owners.length - 1]?.after(schoolDetail(selected));
  }
  document.getElementById("chart-note").textContent = view === "scores"
    ? `${phases[filters.phase.value]} · Βαθμός /100. Πέρασε τον δείκτη πάνω από ένα διάγραμμα για τις τιμές. Κάνε κλικ σε σχολείο για να ανοίξει η προβολή του.`
    : `${phases[filters.phase.value]} · Πλήθος μαθητών. Ανοιχτόχρωμη μπάρα για τις αιτήσεις, πράσινη για τη συμμετοχή. Η διακεκομμένη άκρη δηλώνει κατώτατο όριο. Κάνε κλικ σε σχολείο για να ανοίξει η προβολή του.`;
  document.getElementById("coverage").textContent = `${amount(visible.length)} εγγραφές σχολείου, έτους και τάξης. ${amount(chartable.length)} εμφανίζονται στο διάγραμμα.`;
  const body = document.getElementById("results-body");
  body.replaceChildren(...visible.map(row => {
    const tr = node("tr", undefined, isHighlighted(row) ? "highlighted" : undefined);
    const heading = node("th");
    heading.scope = "row";
    const link = node("button", row.school, "table-school");
    link.type = "button";
    link.title = "Άνοιγμα προβολής σχολείου";
    link.addEventListener("click", () => {
      if (selected !== row.code) toggleSchool(row.code);
      document.getElementById("school-detail")?.focus({ preventScroll: true });
      document.getElementById("school-detail")?.scrollIntoView({ block: "start", behavior: "smooth" });
    });
    heading.append(link);
    tr.append(heading, node("td", row.year), node("td", row.grade));
    const lower = row.attendanceStatus === "minimum";
    const values = [amount(row.applications), amount(row.attended, integer, lower),
      amount(row.attendanceRate, percent, lower), amount(row.winners),
      row.restricted ? "Μικρή ομάδα" : amount(row.box?.med, decimal)];
    for (const value of values) tr.append(node("td", value, "number"));
    const sourceCell = node("td", undefined, "sources");
    addSourceLinks(sourceCell, row);
    if (row.roster) sourceCell.append(node("small", row.roster, "roster"));
    tr.append(sourceCell);
    return tr;
  }));
  if (!visible.length) {
    const cell = node("td", "Δεν υπάρχουν εγγραφές για αυτά τα φίλτρα.");
    cell.colSpan = 9;
    const emptyRow = node("tr");
    emptyRow.append(cell);
    body.append(emptyRow);
  }
}

for (const control of Object.values(filters)) control.addEventListener("change", render);
for (const button of layoutButtons) {
  button.addEventListener("click", () => {
    layout = button.dataset.layout;
    render();
  });
}
for (const button of document.querySelectorAll("[data-view]")) {
  button.addEventListener("click", () => {
    view = button.dataset.view;
    for (const other of document.querySelectorAll("[data-view]")) {
      other.setAttribute("aria-pressed", String(other === button));
    }
    render();
  });
}
window.addEventListener("scroll", hideDetails, true);
document.addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  if (!tip.hidden) hideDetails();
  else if (selected) toggleSchool(selected);
});
render();
