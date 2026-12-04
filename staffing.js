"use strict";

const snapshots = window.staffing;
const labels = ["Διετής θητεία", "Τετραετής θητεία", "Αποσπάσεις από τελικές πράξεις", "Δημοσιευμένες τοποθετήσεις αναπληρωτών"];
const statuses = { na: "Μη εφαρμόσιμο", hidden: "Απόκρυψη" };
const year = document.getElementById("staffing-year");
const level = document.getElementById("staffing-level");
const school = document.getElementById("staffing-school");
const formatDate = new Intl.DateTimeFormat("el-GR", { dateStyle: "long", timeZone: "UTC" });
const scale = Math.max(1, ...snapshots.flatMap(snapshot => snapshot.schools.flatMap(row => row.counts.filter(Number.isInteger))));

function valueLabel(value) {
  return Number.isInteger(value) ? String(value) : statuses[value] ?? "Μη διαθέσιμο";
}

function element(tag, value) {
  const node = document.createElement(tag);
  node.textContent = value;
  return node;
}

function render() {
  const snapshot = snapshots.find(item => item.date === year.value);
  const candidates = snapshot.schools.filter(row => !level.value || row.level === level.value)
    .sort((a, b) => a.school.localeCompare(b.school, "el"));
  const selectedSchool = school.value;
  school.replaceChildren(new Option("Όλα τα σχολεία", ""), ...candidates.map(row => new Option(row.school, row.school)));
  if (candidates.some(row => row.school === selectedSchool)) school.value = selectedSchool;
  const visible = candidates.filter(row => !school.value || row.school === school.value);

  document.getElementById("staffing-date").textContent = `Απογραφή ${formatDate.format(new Date(snapshot.date))}`;
  document.getElementById("staffing-totals").replaceChildren(...snapshot.totals.map((value, i) => {
    const card = document.createElement("dl");
    card.className = "staffing-total";
    card.append(element("dt", labels[i]), element("dd", valueLabel(value)));
    return card;
  }));
  document.getElementById("staffing-coverage").textContent = `${visible.length} από ${snapshot.schools.length} σχολεία του έτους`;
  document.getElementById("staffing-rows").replaceChildren(...visible.map(row => {
    const tr = document.createElement("tr");
    const heading = element("th", row.school);
    heading.scope = "row";
    tr.append(heading);
    for (const value of row.counts) {
      const td = element("td", valueLabel(value));
      td.className = "staffing-value";
      if (Number.isInteger(value)) {
        const bar = document.createElement("span");
        bar.className = "staffing-bar";
        bar.setAttribute("aria-hidden", "true");
        bar.style.width = `${100 * value / scale}%`;
        td.append(bar);
      } else {
        td.classList.add("staffing-unavailable");
      }
      tr.append(td);
    }
    return tr;
  }));
}

year.replaceChildren(...snapshots.map(snapshot => new Option(snapshot.year, snapshot.date)));
for (const filter of [year, level, school]) filter.addEventListener("change", render);
render();
