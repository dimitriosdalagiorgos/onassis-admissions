"use strict";

const { rows, phases } = window.admissions;
const filters = Object.fromEntries(["level", "year", "phase", "grade", "school"].map(id => [id, document.getElementById(id)]));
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

function amount(value, fmt = integer, qualified = false) {
  return value == null ? "—" : (qualified ? "≥ " : "") + fmt.format(value);
}

function detailsFor(row) {
  if (view === "attendance") {
    const minimum = row.attendanceStatus === "minimum";
    return [["Αιτήσεις", amount(row.applications)], ["Εξετασθέντες", amount(row.attended, integer, minimum)],
      ["Συμμετοχή", amount(row.attendanceRate, percent, minimum)], ["Επιτυχόντες", amount(row.winners)],
      ["Τεκμηρίωση", minimum ? "Κατώτατο όριο" : row.attended == null ? "Μη διαθέσιμη" : "Πλήρης κάλυψη"],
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

function drawChart(year, selected, maximum) {
  const panel = node("section", undefined, "chart");
  panel.append(node("h3", year));
  if (!selected.length) {
    panel.append(node("p", "Δεν υπάρχουν διαθέσιμα στοιχεία για αυτό το φίλτρο.", "empty"));
    return panel;
  }
  const axis = node("div", undefined, "axis");
  axis.append(node("span", view === "scores" ? "Βαθμός /100" : "Μαθητές"));
  const labels = node("div", undefined, "axis-inner");
  for (let step = 0; step <= 4; step++) labels.append(node("span", amount(Math.round(maximum * step / 4))));
  axis.append(labels);
  panel.append(axis);
  for (const row of selected) {
    const line = node("div", undefined, `mark-row${row.kozani ? " kozani" : ""}`);
    line.append(node("div", schoolLabel(row), "mark-label"));
    const button = node("button", undefined, "track");
    button.type = "button";
    if (view === "scores") {
      const b = row.box;
      button.append(mark("whisker", b.whislo, b.whishi), mark("cap", b.whislo), mark("cap", b.whishi),
        mark("box", b.q1, b.q3), mark("median", b.med));
    } else {
      if (row.applications != null) button.append(mark("applications-bar", 0, 100 * row.applications / maximum));
      if (row.attended != null) button.append(mark(`attendance-bar ${row.attendanceStatus}`, 0, 100 * row.attended / maximum));
    }
    attachDetails(button, `${row.school} · ${row.year} · ${row.grade}`, detailsFor(row));
    line.append(button);
    panel.append(line);
  }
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
  const visible = rows.filter(r => matching(r)).sort((a, b) => collator.compare(a.school, b.school)
    || a.year.localeCompare(b.year) || collator.compare(a.grade, b.grade));
  const chartable = visible.filter(r => view === "scores" ? r.box : r.applications !== null || r.attended !== null);
  const maximum = view === "scores" ? 100 : Math.max(4, Math.ceil(Math.max(0, ...chartable.map(
    r => Math.max(r.applications ?? 0, r.attended ?? 0))) / 4) * 4);
  const years = filters.year.value === "all" ? ["2025–26", "2026–27"] : [filters.year.value];
  document.getElementById("charts").replaceChildren(...years.map(year => drawChart(year, chartable.filter(r => r.year === year), maximum)));
  document.getElementById("chart-note").textContent = view === "scores"
    ? `${phases[filters.phase.value]}. Πέρασε τον δείκτη πάνω από ένα διάγραμμα ή επίλεξέ το με Tab για να δεις τις τιμές.`
    : `${phases[filters.phase.value]}. Ανοιχτόχρωμη μπάρα για τις αιτήσεις, πράσινη για τη συμμετοχή. Η διακεκομμένη άκρη δηλώνει κατώτατο όριο.`;
  document.getElementById("coverage").textContent = `${amount(visible.length)} εγγραφές σχολείου, έτους και τάξης. ${amount(chartable.length)} εμφανίζονται στο διάγραμμα.`;
  const body = document.getElementById("results-body");
  body.replaceChildren(...visible.map(row => {
    const tr = node("tr", undefined, row.kozani ? "kozani" : undefined);
    const heading = node("th", row.school);
    heading.scope = "row";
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
document.addEventListener("keydown", event => { if (event.key === "Escape") hideDetails(); });
render();
