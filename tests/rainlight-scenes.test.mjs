import { test } from "node:test";
import assert from "node:assert/strict";
import { SCENES, SCENE_GROUPS, timeOfDay, sceneFiles, sceneById, inGroup } from "../rainlight/scenes.js";
import { SOUND_IDS } from "../rainlight/ambience.js";

test("every scene is complete, in a known group, with known sounds", () => {
  const ids = new Set();
  for (const s of SCENES) {
    assert.ok(!ids.has(s.id), `duplicate ${s.id}`);
    ids.add(s.id);
    assert.ok(SCENE_GROUPS.includes(s.group), `${s.id} group`);
    assert.match(s.tint, /^#[0-9a-f]{6}$/i, `${s.id} tint`);
    assert.ok(s.name && s.blurb.length > 20, `${s.id} text`);
    const sounds = Object.entries(s.mix);
    assert.ok(sounds.length >= 2, `${s.id} has sounds`);
    for (const [id, v] of sounds) { assert.ok(SOUND_IDS.includes(id), `${s.id}: ${id}`); assert.ok(v > 0 && v <= 1); }
  }
  for (const g of SCENE_GROUPS) assert.ok(inGroup(g).length >= 4, `${g} has scenes`);
  assert.equal(sceneById("counter").name, "Espresso Bar");
});

test("time of day: day 7-16, dusk 16-19, night otherwise", () => {
  assert.deepEqual([0, 6.9, 7, 15.9, 16, 18.9, 19, 23.5].map(timeOfDay), ["night", "night", "day", "day", "dusk", "dusk", "night", "night"]);
});

test("files: stills, cards and loops by id; day / dusk / night pictures for the corner café", () => {
  assert.deepEqual(sceneFiles(sceneById("window_seat")), { still: "scenes/window_seat.jpg", thumb: "scenes/thumbs/window_seat.jpg", video: "scenes/window_seat.mp4" });
  assert.deepEqual(sceneFiles(sceneById("corner_cafe"), "dusk"), { still: "scenes/corner_cafe_dusk.jpg", thumb: "scenes/thumbs/corner_cafe_dusk.jpg", video: "" });
  assert.equal(sceneFiles(sceneById("v_full_moon")).video, "");
});

test("our own paintings live in own/ and every one has its picture and card in the repo", async () => {
  const { existsSync } = await import("node:fs");
  const own = SCENES.filter((s) => s.own);
  assert.ok(own.length >= 9);
  for (const s of own) {
    const f = sceneFiles(s);
    assert.ok(f.still.startsWith("own/") && f.video === "", s.id);
    for (const p of [f.still, f.thumb]) assert.ok(existsSync(new URL("../rainlight/" + p, import.meta.url)), p);
  }
});
