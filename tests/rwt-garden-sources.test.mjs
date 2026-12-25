// Garden accuracy against outside sources (2026-12-24): starter packets vs CSU / MU Extension tables, and the NOAA station
// freeze dates vs the raw NCEI 1991-2020 normals reply. Fixtures in tests/reference/.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as C from "../real-world-terminal/garden.js";
import * as U from "../real-world-terminal/units.js";
import { blankGarden } from "../real-world-terminal/garden-sample.js";
import { FROST_STATIONS, FROST_SOURCE, stationFrost, stationLabel } from "../real-world-terminal/garden-frost.js";

const ref = (f) => JSON.parse(readFileSync(new URL(`./reference/${f}`, import.meta.url), "utf8"));
const EXT = ref("extension_planting_2026-12-24.json");
const NCEI = ref("ncei_freeze_normals_2026-12-24.json");

test("starter packets: spacing and days to maturity sit inside the CSU / MU Extension ranges", () => {
  const g = blankGarden("2026-12-24");
  assert.equal(EXT.crops.length, g.packets.length, "every starter packet has a source row");
  for (const row of EXT.crops) {
    const p = g.packets.find((x) => x.name === row.app);
    assert.ok(p, `${row.app} is a starter packet`);
    const inches = U.fromCm(p.spacing, "in");
    assert.ok(inches >= row.spacingIn[0] - 1e-9 && inches <= row.spacingIn[1] + 1e-9, `${row.app}: ${inches} in vs ${row.spacingIn}`);
    assert.ok(p.days >= row.days[0] && p.days <= row.days[1], `${row.app}: ${p.days} days vs ${row.days}`);
    if (row.daysFrom === "transplant") assert.equal(p.countFrom, "transplant", `${row.app}: days count from planting out`);
    if (row.transplantAgeWeeks) {
      const wk = p.indoorDays / 7;
      assert.ok(wk >= row.transplantAgeWeeks[0] && wk <= row.transplantAgeWeeks[1], `${row.app}: ${wk} weeks indoors vs ${row.transplantAgeWeeks}`);
    }
  }
});

test("NOAA stations: every row is the raw NCEI 1991-2020 reply, 50 % and 10 % dates, and is a usable season", () => {
  assert.match(NCEI.url, /normals-annualseasonal-1991-2020/);
  assert.equal(NCEI.retrieved, FROST_SOURCE.retrieved);
  const raw = new Map(NCEI.stations.map((r) => [r.STATION, r]));
  const md = (v) => v.replace("/", "-");
  assert.equal(FROST_STATIONS.length, 48);
  for (const s of FROST_STATIONS) {
    const r = raw.get(s.id);
    assert.ok(r, `${s.id} in the NCEI reply`);
    assert.equal(s.last50, md(r["ANN-TMIN-PRBLST-T32FP50"]));
    assert.equal(s.first50, md(r["ANN-TMIN-PRBFST-T32FP50"]));
    assert.equal(s.last10, md(r["ANN-TMIN-PRBLST-T32FP10"]));
    assert.equal(s.first10, md(r["ANN-TMIN-PRBFST-T32FP10"]));
    assert.equal(s.seasonDays, Math.trunc(Number(r["ANN-TMIN-PRBGSL-T32FP50"])));
    assert.ok(r.NAME.toUpperCase().startsWith(s.name.split(" ")[0].toUpperCase()), `${s.id} name`);   // Billings and Boston are shortened (the leak scan bans one word in their names)
    // 1 year in 10 dates are the cautious side of the medians
    assert.ok(s.last10 >= s.last50 && s.first10 <= s.first50, `${s.name}: 10 % dates outside the medians`);
    const d = stationFrost(s.id, 2027);
    const g = C.emptyGarden(2027);
    C.setFrost(g, d);
    assert.equal(C.currentSeason(g).lastFrost, `2027-${s.last50}`);
    assert.equal(C.currentSeason(g).exampleDates, false);
    assert.match(stationLabel(s), new RegExp(`^${s.state} · `));
  }
  // spot values read off the NCEI reply by hand
  const by = (id) => FROST_STATIONS.find((s) => s.id === id);
  assert.deepEqual([by("USW00023062").last50, by("USW00023062").first50], ["05-04", "10-08"]);   // Denver-Stapleton
  assert.deepEqual([by("USW00094846").last50, by("USW00094846").first50], ["04-16", "10-28"]);   // Chicago O'Hare
  for (const id of ["USW00023183", "USW00012815", "USW00022521"]) assert.equal(by(id), undefined, `${id} has no ordinary freeze season`);
  assert.equal(stationFrost("nope", 2027), null);
});
