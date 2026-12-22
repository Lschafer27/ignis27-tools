// Real World Terminal · Pets: the example household it opens on (from the Habitat prototype). Every name, date, number and
// target in here is made up so the screens have something in them. The targets are placeholders, not care advice.
import * as C from "./pets.js";
import * as D from "./days.js";

export const NAMES = { cat: "Pimento", gecko: "Tangelo", fish: "Gnocchi" };

export function sampleHousehold(today) {
  const h = C.emptyHousehold();
  h.example = true;
  h.units = "g";
  h.owner = { name: "Sam (example)", phone: "555-0142", vet: "Example Animal Clinic", vetPhone: "555-0199", emergency: "Example 24-hour clinic, 555-0177", notes: "Spare key is with the neighbour at number 12 (example)." };
  const day = (n) => D.addDays(today, n), mon = (n) => D.addMonths(today, n);

  // ---- a cat ----
  const cat = C.addPet(h, { name: NAMES.cat, kind: "cat", species: "Domestic shorthair", sex: "Female, spayed", born: D.addMonths(today, -74), markings: "Orange tabby, white chin", chip: "Example 000-000",
    sitter: "Hides under the bed when the doorbell rings; leave her be. Indoor only: check the window latch.", magnet: 0 });
  const breakfast = C.addFeed(h, cat.id, { label: "Breakfast", food: "Wet food (owner's usual)", amount: "Half a pouch", time: "07:30", start: day(-60), rule: { unit: "day", n: 1 } });
  const supper = C.addFeed(h, cat.id, { label: "Supper", food: "Dry food", amount: "One scoop", time: "18:00", start: day(-60), rule: { unit: "day", n: 1 } });
  for (let i = 13; i >= 1; i--) {
    C.setFed(h, breakfast.id, day(-i), true, "07:" + String(20 + (i % 3) * 5).padStart(2, "0"));
    if (i !== 3) C.setFed(h, supper.id, day(-i), true, "18:05");
  }
  C.setFed(h, breakfast.id, today, true, "07:35");
  [4620, 4580, 4540, 4555, 4500, 4470].forEach((g, i) => C.addWeight(h, cat.id, { date: D.addDays(mon(i - 5), -3), value: g, unit: "g" }));
  C.addHealth(h, cat.id, { kind: "visit", date: day(-140), title: "Yearly check-up (example)", who: "Example Animal Clinic", notes: "Example record. Write down what your vet said here.", cost: 65 });
  C.addHealth(h, cat.id, { kind: "vaccination", date: day(-140), end: day(225), title: "Example vaccine name", who: "Example Animal Clinic", notes: "Next due date as written on the vet's card." });
  C.addHealth(h, cat.id, { kind: "medication", date: day(-20), title: "Example ear drops", dose: "As on the label (example)", end: day(4), who: "Example Animal Clinic", notes: "Example course: finish it even if the ear looks better, if the vet said so." });
  const flea = C.addReminder(h, cat.id, { title: "Flea treatment", start: D.addDays(mon(-2), -2), rule: { unit: "month", n: 1 }, note: "Product and dose as your vet advised." });
  C.completeReminder(h, flea.id, D.addDays(mon(-1), -2));
  const litter = C.addReminder(h, cat.id, { title: "Change all the litter", start: day(-21), rule: { unit: "week", n: 1 } });
  C.completeReminder(h, litter.id, day(-14)); C.completeReminder(h, litter.id, day(-7));
  const drops = C.addReminder(h, cat.id, { title: "Ear drops", start: day(-20), rule: { unit: "day", n: 1, until: day(4) }, note: "Example course." });
  C.completeReminder(h, drops.id, day(-1));

  // ---- a leopard gecko ----
  const gecko = C.addPet(h, { name: NAMES.gecko, kind: "lizard", species: "Leopard gecko", sex: "Male", born: D.addMonths(today, -30), markings: "Yellow with dark spots, regrown tail tip",
    sitter: "Only open the front doors, never lift the lid while he's basking. Wash hands after handling.", magnet: 1 });
  const insects = C.addFeed(h, gecko.id, { label: "Insects", food: "Live insects (owner's usual)", amount: "As many as the owner's note says", time: "19:00", start: day(-20), rule: { unit: "day", n: 2 }, notes: "Example note: dust as the owner does." });
  for (let i = 20; i >= 2; i -= 2) C.setFed(h, insects.id, day(-i), true, "19:10");
  const warm = C.addParam(h, gecko.id, { name: "Warm side", unit: "°C", min: 30, max: 33 });
  const cool = C.addParam(h, gecko.id, { name: "Cool side", unit: "°C", min: 24, max: 27 });
  const hum = C.addParam(h, gecko.id, { name: "Humidity", unit: "%", min: 30, max: 40 });
  const gReads = [[-9, 31.5, 25.2, 36], [-7, 32.1, 25.8, 38], [-5, 29.1, 24.6, 35], [-3, 31.8, 25.5, 46], [-1, 32.4, 25.1, 39], [0, 31.9, 25.4, 37]];
  for (const [d, a, b, c] of gReads) C.addReading(h, gecko.id, { date: day(d), time: d === 0 ? "07:45" : "20:00", values: { [warm.id]: a, [cool.id]: b, [hum.id]: c }, note: d === -3 ? "Misted the hide box" : d === -5 ? "Cold night" : "" });
  [56, 58, 59.5, 59, 61, 62].forEach((g, i) => C.addWeight(h, gecko.id, { date: D.addDays(mon(i - 5), i === 5 ? -2 : -5), value: g, unit: "g" }));
  C.addHealth(h, gecko.id, { kind: "visit", date: day(-300), title: "New-pet check (example)", who: "Example Exotics Vet", notes: "Example record.", cost: 48 });
  const deep = C.addReminder(h, gecko.id, { title: "Deep clean the enclosure", start: day(-25), rule: { unit: "month", n: 1 } });
  C.completeReminder(h, deep.id, day(-24));
  C.addReminder(h, gecko.id, { title: "Check thermostat probe", start: day(-12), rule: { unit: "week", n: 1, days: [D.weekday(day(-12))] } });
  const wk = h.reminders[h.reminders.length - 1]; C.completeReminder(h, wk.id, day(-12)); C.completeReminder(h, wk.id, day(-5));

  // ---- a betta ----
  const fish = C.addPet(h, { name: NAMES.fish, kind: "fish", species: "Betta", sex: "Male", born: null, markings: "Blue and red, long fins",
    sitter: "One pinch only. If the water looks cloudy, don't add anything; call me.", magnet: 2 });
  const days = [0, 1, 2, 3, 4, 5];
  const pellets = C.addFeed(h, fish.id, { label: "Pellets", food: "Pellets (owner's usual)", amount: "A small pinch", time: "08:00", start: day(-30), rule: { unit: "week", n: 1, days }, notes: "Example schedule with no Sunday feed." });
  for (let i = 10; i >= 1; i--) if (C.feedsOn(h, day(-i), fish.id).length) C.setFed(h, pellets.id, day(-i), true, "08:10");
  const fp = [["Water temperature", "°C", 25, 27], ["pH", "", 6.5, 7.5], ["Ammonia", "ppm", null, 0], ["Nitrite", "ppm", null, 0], ["Nitrate", "ppm", null, 20]].map(([name, unit, min, max]) => C.addParam(h, fish.id, { name, unit, min, max }));
  const fReads = [[-21, 26.1, 7.0, 0, 0, 10], [-14, 25.8, 7.1, 0, 0, 15], [-7, 26.4, 7.2, 0.25, 0, 20], [-1, 26.0, 7.0, 0, 0, 25]];
  for (const [d, ...v] of fReads) C.addReading(h, fish.id, { date: day(d), time: "09:00", values: Object.fromEntries(fp.map((p, i) => [p.id, v[i]])), note: d === -7 ? "Water change after this test" : "" });
  const water = C.addReminder(h, fish.id, { title: "Partial water change", start: day(-26), rule: { unit: "week", n: 1 } });
  for (const d of [-26, -19, -12]) C.completeReminder(h, water.id, day(d));
  const test = C.addReminder(h, fish.id, { title: "Test the water", start: day(-21), rule: { unit: "week", n: 1 } });
  for (const d of [-21, -14, -7]) C.completeReminder(h, test.id, day(d));

  // ---- the household ----
  const order = C.addReminder(h, null, { title: "Order pet food", start: day(-40), rule: { unit: "day", n: 21 }, note: "Cat food and fish pellets." });
  C.completeReminder(h, order.id, day(-19));
  return h;
}

export function blankHousehold() { return C.emptyHousehold(); }
