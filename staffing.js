"use strict";

const { snapshots, composition, kozaniSelection, kozaniSecondments } = window.staffing;
const [latest] = snapshots;
const oldest = snapshots.at(-1);
const network = composition.find(row => row.region === "Δίκτυο");
const schoolRows = composition.filter(row => row.school);
const regions = composition.filter(row => !row.school && row.region !== "Δίκτυο");
const level = document.getElementById("staffing-level");
const demandScale = Math.max(1, ...composition.filter(row => Number.isInteger(row.choices))
  .map(row => row.choices / row.places));
const integer = new Intl.NumberFormat("el-GR");
const decimal = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 2, minimumFractionDigits: 2 });
const percent = new Intl.NumberFormat("el-GR", { maximumFractionDigits: 1 });
const dateFormat = new Intl.DateTimeFormat("el-GR", { dateStyle: "long", timeZone: "UTC" });
const selectionSource = "https://dedimos.minedu.gov.gr/wp-content/uploads/2026/08/ΑΠΟΦΑΣΗ-ΚΥΡΩΣΗΣ-ΠΙΝΑΚΩΝ-ΑΠΟΣΠΑΣΕΩΝ-ΔΗΜΩΣ-2026-27_ΑΝΑΚ_signed.pdf#page=4";

function node(tag, value = "", className = "") {
  const item = document.createElement(tag);
  item.textContent = value;
  item.className = className;
  return item;
}

function shareText([low, high]) {
  return low === high ? percent.format(low) + "%" : percent.format(low) + "–" + percent.format(high) + "%";
}

function mix(share, counts) {
  const [low, high] = share;
  const bar = node("div", "", counts ? "staffing-mix large" : "staffing-mix");
  if (counts) {
    bar.setAttribute("role", "img");
    bar.setAttribute("aria-label", counts[0] + " τοποθετήσεις μονίμων και " + counts[1] + " αναπληρωτών");
  } else {
    bar.setAttribute("aria-hidden", "true");
  }
  const widths = [100 - high, high - low, low];
  const values = counts ? [counts[0], "", counts[1]] : ["", "", ""];
  ["permanent", "uncertain", "substitute"].forEach((name, i) => {
    if (!widths[i]) return;
    const segment = node("span", values[i], name);
    segment.style.width = widths[i] + "%";
    bar.append(segment);
  });
  return bar;
}

function chartRow(row) {
  const isSchool = Boolean(row.school);
  const isKozani = row.school === "ΓΕΛ Κοζάνης";
  const line = node("div", "", "staffing-row" + (isSchool ? "" : " staffing-region-head") + (isKozani ? " kozani" : ""));
  line.append(node("strong", row.school || row.region));
  const demand = node("div");
  demand.append(node("span", "Πρώτες προτιμήσεις / θέση", "staffing-mobile-label"));
  const demandChart = node("div", "", "staffing-demand");
  if (Number.isInteger(row.choices)) {
    const ratio = row.choices / row.places;
    const track = node("div", "", "staffing-demand-track" + (row.complete ? "" : " partial"));
    track.setAttribute("aria-hidden", "true");
    track.style.setProperty("--reference", 100 / demandScale + "%");
    const width = node("span");
    width.style.width = 100 * ratio / demandScale + "%";
    track.append(width);
    const label = node("span", (row.complete ? "" : "≥") + decimal.format(ratio));
    label.setAttribute("aria-label", "Πρώτες προτιμήσεις ανά θέση " + label.textContent);
    label.title = row.choices + " πρώτες προτιμήσεις για " + row.places + " θέσεις";
    demandChart.append(track, label);
  } else {
    demandChart.append(node("span", "1–4 / " + row.places));
  }
  demand.append(demandChart);
  line.append(demand);
  const coverage = node("div");
  coverage.append(node("span", "Κάλυψη θητείας", "staffing-mobile-label"),
    node("span", (row.filled === "small" ? "1–4" : row.filled) + " / " + row.places));
  line.append(coverage);
  const share = node("div", "", "staffing-share");
  const shareValue = node("span", shareText(row.share));
  shareValue.setAttribute("aria-label", "Μερίδιο αναπληρωτών " + shareValue.textContent);
  share.append(mix(row.share), shareValue);
  line.append(share);
  return line;
}

function renderSchools() {
  const visible = schoolRows.filter(row => !level.value || row.level === level.value);
  const blocks = regions.flatMap(region => {
    const rows = visible.filter(row => row.region === region.region).sort((a, b) => {
      const ratio = row => Number.isInteger(row.choices) ? row.choices / row.places : -1;
      return ratio(b) - ratio(a) || a.school.localeCompare(b.school, "el");
    });
    if (!rows.length) return [];
    const block = node("div", "", "staffing-region");
    block.setAttribute("role", "group");
    block.setAttribute("aria-label", region.region);
    block.append(level.value ? node("div", region.region, "staffing-row staffing-region-head") : chartRow(region));
    for (const row of rows) block.append(chartRow(row));
    return [block];
  });
  document.getElementById("staffing-regions").replaceChildren(...blocks);
  document.getElementById("staffing-coverage").textContent = visible.length + " από " + schoolRows.length + " σχολεία";
}

document.getElementById("staffing-date").textContent =
  latest.schoolCount + " σχολεία · Απογραφή " + dateFormat.format(new Date(latest.date));

const [subsLow, subsHigh] = network.substitutes;
const substituteCount = subsLow === subsHigh ? integer.format(subsLow) : integer.format(subsLow) + "–" + integer.format(subsHigh);
const totalLow = network.permanent + subsLow;
const totalHigh = network.permanent + subsHigh;
document.getElementById("staffing-network-summary").textContent = (totalLow === totalHigh ? integer.format(totalLow) :
  integer.format(totalLow) + "–" + integer.format(totalHigh)) + " καταγεγραμμένες ενεργές κύριες διοικητικές τοποθετήσεις";
const labels = node("div", "", "staffing-network-labels");
labels.append(node("span", shareText([100 - network.share[1], 100 - network.share[0]]) + " Μόνιμοι"),
  node("span", shareText(network.share) + " Αναπληρωτές"));
document.getElementById("staffing-network-mix").append(labels, mix(network.share, [integer.format(network.permanent), substituteCount]));

const counts = document.getElementById("staffing-counts");
["διετούς θητείας", "τετραετούς θητείας", "αποσπάσεις από τελικές πράξεις"].forEach((label, i) => {
  const item = node("li");
  item.append(node("strong", integer.format(latest.totals[i])), " " + label);
  counts.append(item);
});

const comparison = document.getElementById("staffing-comparison");
for (const [label, first, last] of [
  ["Σχολεία του δικτύου", oldest.schoolCount, latest.schoolCount],
  ["Δημοσιευμένες σχολικές τοποθετήσεις αναπληρωτών", oldest.totals[3], latest.totals[3]],
]) {
  const field = node("div");
  field.append(node("dt", label), node("dd", integer.format(first) + " → " + integer.format(last)));
  comparison.append(field);
}
comparison.setAttribute("aria-label", oldest.year + " έως " + latest.year);
comparison.after(node("p", oldest.year + " → " + latest.year, "staffing-muted"));

document.getElementById("staffing-tenure-summary").textContent =
  "≥" + integer.format(network.choices) + " πρώτες προτιμήσεις · " + network.filled + " από " +
  network.places + " προκηρυχθείσες θέσεις με ενεργή αντιστοίχιση (" +
  percent.format(100 * network.filled / network.places) + "%)";

if (kozaniSelection || kozaniSecondments) {
  const note = document.getElementById("staffing-kozani");
  const line = node("p");
  const source = node("a", "Κυρωμένος πίνακας ΔΕΔΗΜΩΣ, σελ. 4");
  source.href = selectionSource;
  line.append(node("strong", "ΓΕΛ Κοζάνης"), " · ");
  if (Number.isInteger(kozaniSecondments)) {
    line.append(integer.format(kozaniSecondments), kozaniSecondments === 1 ? " απόσπαση" : " αποσπάσεις",
      " από τις τελικές πράξεις της ΠΔΕ Δυτικής Μακεδονίας.");
  } else {
    line.append(integer.format(kozaniSelection), " στον κυρωμένο πίνακα επιλογής για απόσπαση. ", source);
  }
  note.append(line);
  note.hidden = false;
}

level.addEventListener("change", renderSchools);
renderSchools();
