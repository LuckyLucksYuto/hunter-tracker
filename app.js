// ===== 1. The species list =====
// Species with a released Great One, checked 2 Dec 2026.
// Update this when the game adds more (Scimitar-Horned Oryx is due 9 Dec 2026).
const SPECIES = [
  "Black Bear",
  "Fallow Deer",
  "Jaguar",
  "Moose",
  "Mule Deer",
  "Red Deer",
  "Red Fox",
  "Ring-necked Pheasant",
  "Roe Deer",
  "Tahr",
  "Taruca",
  "Whitetail Deer",
  "Wild Boar",
];

// ===== 2. Loading saved data =====
// localStorage is a small storage box inside the browser. It only stores text,
// so we turn our data into text with JSON.stringify and back with JSON.parse.
const SAVE_KEY = "greatOneTracker";

function loadData() {
  try {
    const text = localStorage.getItem(SAVE_KEY);
    if (text) {
      return JSON.parse(text);
    }
  } catch (error) {
    // If storage is blocked or the data is broken, just start fresh.
  }
  // First visit: nothing saved yet, so make an empty starting state.
  return {
    selected: SPECIES[0],
    counts: {},     // e.g. { "Red Deer": 42 }
    greatOnes: [],  // e.g. [ { species: "Red Deer", kills: 437, date: "2026-12-02" } ]
  };
}

function saveData() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch (error) {
    // Storage blocked (e.g. private browsing). The page still works, it just won't remember.
  }
}

let data = loadData();

// ===== 3. Grabbing the parts of the page we need =====
const speciesSelect = document.getElementById("species");
const countText = document.getElementById("count");
const plusButton = document.getElementById("plus");
const minusButton = document.getElementById("minus");
const greatOneButton = document.getElementById("greatOne");
const logList = document.getElementById("log");
const emptyLog = document.getElementById("emptyLog");

// Fill the dropdown with one <option> per species.
for (const name of SPECIES) {
  const option = document.createElement("option");
  option.value = name;
  option.textContent = name;
  speciesSelect.appendChild(option);
}

// ===== 4. Small helpers =====
// Count for the selected species. "|| 0" means: if there's no count yet, use 0.
function currentCount() {
  return data.counts[data.selected] || 0;
}

// Redraw everything on screen from the data. Called after every change.
function render() {
  speciesSelect.value = data.selected;
  countText.textContent = currentCount();

  logList.innerHTML = "";
  for (const g of data.greatOnes) {
    const item = document.createElement("li");
    item.textContent = `${g.species}: ${g.kills} kills (${g.date})`;
    logList.appendChild(item);
  }
  // Show the "None yet" message only when the list is empty.
  emptyLog.hidden = data.greatOnes.length > 0;
}

// ===== 5. What each button does =====
speciesSelect.addEventListener("change", () => {
  data.selected = speciesSelect.value;
  saveData();
  render();
});

plusButton.addEventListener("click", () => {
  data.counts[data.selected] = currentCount() + 1;
  saveData();
  render();
});

minusButton.addEventListener("click", () => {
  if (currentCount() > 0) {
    data.counts[data.selected] = currentCount() - 1;
    saveData();
    render();
  }
});

greatOneButton.addEventListener("click", () => {
  const kills = currentCount();
  const ok = confirm(`Log a Great One ${data.selected} after ${kills} kills? This resets the counter to 0.`);
  if (!ok) return;

  data.greatOnes.push({
    species: data.selected,
    kills: kills,
    date: new Date().toISOString().slice(0, 10), // e.g. "2026-12-02"
  });
  data.counts[data.selected] = 0; // start the next grind
  saveData();
  render();
});

// Draw the page once when it first loads.
render();
