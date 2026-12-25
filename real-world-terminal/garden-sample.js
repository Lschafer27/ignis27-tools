// Real World Terminal · Garden: starter seed packets and the made-up example garden (from the Tilth prototype).
import * as C from "./garden.js";
import { toCm } from "./units.js";
import { parseISO } from "./days.js";

// name, family, motif, spacing in inches, method, days indoors, days to maturity, counted from, days of picking, tender, notes
// Spacing and days to maturity: Colorado State University Extension's planting guide; kale: University of Missouri Extension G6201.
// Days indoors: tomato 42 (6 wk) and pepper 56 (8 wk) sit in CSU's "Age of Transplant" ranges (5-7 and 6-8 weeks).
// Days of picking and seed counts are ordinary round placeholders, not sourced. See README.md.
// Checked 2026-12-24 against https://extension.colostate.edu/resource/vegetable-planting-guide/ (reviewed Sept 2024) and
// https://extension.missouri.edu/publications/g6201 (kale: 8 in between plants, 50-65 days); see tests/reference/extension_planting_2026-12-24.json.
const ROWS = [
  ["Tomato", "Nightshade (Solanaceae)", "tomato", 24, "indoors", 42, 65, "transplant", 50, true, "Spacing is for plants on a stake or trellis."],
  ["Pepper", "Nightshade (Solanaceae)", "pepper", 18, "indoors", 56, 70, "transplant", 45, true, ""],
  ["Lettuce", "Daisy (Asteraceae)", "lettuce", 8, "direct", 0, 60, "sow", 14, false, "Leaf type."],
  ["Carrot", "Carrot (Apiaceae)", "carrot", 3, "direct", 0, 70, "sow", 21, false, ""],
  ["Radish", "Cabbage (Brassicaceae)", "radish", 2, "direct", 0, 30, "sow", 7, false, ""],
  ["Bush bean", "Pea (Fabaceae)", "bean", 6, "direct", 0, 60, "sow", 21, true, ""],
  ["Pea", "Pea (Fabaceae)", "pea", 4, "direct", 0, 65, "sow", 14, false, ""],
  ["Cucumber", "Gourd (Cucurbitaceae)", "cucumber", 6, "direct", 0, 55, "sow", 35, true, "Spacing is for plants on a trellis. Sprawling plants need far more room."],
  ["Zucchini", "Gourd (Cucurbitaceae)", "squash", 36, "direct", 0, 50, "sow", 45, true, ""],
  ["Kale", "Cabbage (Brassicaceae)", "kale", 8, "direct", 0, 60, "sow", 45, false, "Spacing is the distance along a row."],
  ["Onion", "Onion (Amaryllidaceae)", "onion", 4, "sets", 0, 110, "sow", 14, false, "Grown from sets (small bulbs)."],
  ["Beet", "Amaranth (Amaranthaceae)", "beet", 4, "direct", 0, 60, "sow", 21, false, ""],
];
const SEEDS = { Tomato: 25, Pepper: 25, Lettuce: 200, Carrot: 300, Radish: 100, "Bush bean": 50, Pea: 80, Cucumber: 20, Zucchini: 10, Kale: 100, Onion: 50, Beet: 60 };

export function starterPackets(g) {
  for (const [name, family, motif, inches, method, indoorDays, days, countFrom, harvestDays, tender, notes] of ROWS) {
    C.addPacket(g, { name, variety: "", family, motif, spacing: toCm(inches, "in"), method, indoorDays, days, countFrom, harvestDays, tender, seeds: SEEDS[name], perSpot: 1, notes, typical: true });
  }
}
export function blankGarden(today) { const g = C.emptyGarden(parseISO(today).y); starterPackets(g); return g; }

/** An invented garden: this calendar year plus the year before. All dates, harvests and notes are examples. */
export function sampleGarden(today) {
  const year = parseISO(today).y, last = year - 1, inch = (n) => toCm(n, "in");
  const g = C.emptyGarden(last);
  starterPackets(g);
  g.example = true;
  const id = (name) => g.packets.find((p) => p.name === name).id;
  Object.assign(g.seasons[0], { lastFrost: `${last}-05-01`, firstFrost: `${last}-10-10`, exampleDates: true });
  const kitchen = C.addBed(g, { name: "Kitchen bed", w: inch(96), h: inch(48) }).id;
  const square = C.addBed(g, { name: "Square bed", w: inch(48), h: inch(48) }).id;
  const fence = C.addBed(g, { name: "Fence strip", w: inch(72), h: inch(24) }).id;
  const sow = (name, date) => C.addPlanting(g, id(name), date).id;
  const put = (planting, bed, x, y) => C.placePlant(g, { planting, bed, x: inch(x), y: inch(y) });
  const row = (planting, bed, x0, x1, step, y) => { for (let x = x0; x <= x1; x += step) put(planting, bed, x, y); };

  const tomato0 = sow("Tomato", `${last}-03-25`);
  put(tomato0, kitchen, 60, 12); put(tomato0, kitchen, 60, 36);
  const bean0 = sow("Bush bean", `${last}-05-10`);
  for (const y of [9, 15, 21, 27]) row(bean0, kitchen, 9, 39, 6, y);
  row(sow("Kale", `${last}-04-15`), square, 8, 40, 8, 8);
  row(sow("Onion", `${last}-04-10`), fence, 4, 68, 4, 6);

  C.newSeason(g, year);
  g.packets.forEach((p) => { p.seeds = SEEDS[p.name]; });   // the example opens with fresh packets
  g.seasons[1].rolled = {};
  const tomato = sow("Tomato", `${year}-03-27`);
  for (const x of [12, 36]) for (const y of [12, 36]) put(tomato, kitchen, x, y);
  row(sow("Pepper", `${year}-03-15`), kitchen, 58, 82, 24, 10);
  const lettuce = sow("Lettuce", `${year}-04-10`);
  for (const y of [28, 36, 44]) row(lettuce, kitchen, 52, 92, 8, y);
  put(sow("Zucchini", `${year}-05-10`), square, 18, 18);
  const bean = sow("Bush bean", `${year}-05-12`);
  for (const y of [3, 9, 15, 21, 27, 33]) put(bean, square, 42, y);
  put(bean, square, 35, 12);   // deliberately too close to the zucchini
  row(sow("Cucumber", `${year}-05-15`), square, 3, 45, 6, 45);
  row(sow("Pea", `${year}-04-01`), fence, 4, 68, 4, 4);
  row(sow("Carrot", `${year}-04-15`), fence, 3, 69, 3, 10);
  const radish = sow("Radish", `${year}-04-05`), again = C.addSuccession(g, radish, 14, `${year}-05-03`);
  row(radish, fence, 2, 22, 2, 14); row(again[0].id, fence, 26, 46, 2, 14); row(again[1].id, fence, 50, 70, 2, 14);
  row(sow("Beet", `${year}-04-20`), fence, 4, 68, 4, 18);
  sow("Bush bean", `${year}-08-20`);   // deliberately too late for the example first frost, and not placed

  const log = (date, type, bed, crop, amount, unit, note = "") => {
    if (date <= today) C.addEntry(g, { date, type, bed, packet: crop ? id(crop) : null, amount, unit, note });
  };
  log(`${last}-05-10`, "sowed", kitchen, "Bush bean", null, null, "Example: four rows along the front");
  log(`${last}-07-14`, "harvested", kitchen, "Bush bean", 1.5, "lb");
  log(`${last}-07-28`, "harvested", kitchen, "Bush bean", 2.25, "lb");
  log(`${last}-08-09`, "harvested", kitchen, "Tomato", 11, "each", "Example: first ripe ones");
  log(`${last}-08-21`, "harvested", kitchen, "Tomato", 4.5, "lb");
  log(`${year}-04-01`, "sowed", fence, "Pea", null, null, "Example: soil still cold and damp");
  log(`${year}-05-08`, "transplanted", kitchen, "Tomato", null, null, "Example: buried the stems to the first leaves");
  log(`${year}-05-11`, "harvested", fence, "Radish", 2, "bunches");
  log(`${year}-06-02`, "watered", kitchen, null, null, null, "Example: a slow soak, no rain this week");
  log(`${year}-06-20`, "harvested", fence, "Pea", 12, "oz");
  log(`${year}-07-22`, "harvested", kitchen, "Tomato", 3.25, "lb");
  log(`${year}-07-30`, "harvested", square, "Zucchini", 5, "each", "Example: check under the leaves more often");
  return g;
}
