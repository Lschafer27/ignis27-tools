// Rainlight scenes: what fills the screen. The same list as Rainlight in the studio's game launcher, cut down to the
// pictures that may be shown on the web. The pictures themselves are not in this repo (their licences allow use in an
// app, not handing the files on), so the website adds them in scenes/ with a manifest.json naming the ones it has.
// With no manifest (this repo, the offline copy) the app falls back to the views drawn in views.js. No DOM here.

export const SCENE_GROUPS = ["Café", "Cosy Rooms", "Meadows", "Woods", "Water & Sky", "Night"];

const MEADOW = { birds: 0.35, wind: 0.18 };
const WOOD = { birds: 0.28, wind: 0.22 };
const SEA = { waves: 0.45, wind: 0.14 };
const RIVER = { stream: 0.45, birds: 0.2 };
const NIGHT = { crickets: 0.35, wind: 0.1 };
const NIGHT_SEA = { waves: 0.35, crickets: 0.12 };

// id, name, group, accent, starting sounds, blurb, and how it moves: "video" loops scenes/<id>.mp4; still ones drift.
// times: a still scene with day / dusk / night pictures (scenes/<id>_day.jpg ...), picked by your clock.
// own: one of the Cosy Rooms, made for Rainlight (AI-generated, then chosen and prepared by hand), kept in own/ (always there); the rest come from the site's licensed scenes/ folder.
const O = (group, id, name, tint, mix, blurb, glass = 0) => ({ id, name, group, tint, mix, blurb, video: false, glass, pixel: false, own: true });
const S = (group, id, name, tint, mix, blurb, more = {}) => ({ id, name, group, tint, mix, blurb, video: false, glass: 0, pixel: group !== "Café", ...more });

export const SCENES = [
  S("Café", "window_seat", "Window Seat", "#e8a65a", { rain: 0.55, murmur: 0.18, clock: 0.12 }, "A booth by the big window. Lamps low, the street lights blurred by the rain.", { video: true }),
  S("Café", "counter", "Espresso Bar", "#d9894a", { rain: 0.45, simmer: 0.22, murmur: 0.3, cups: 0.2 }, "Stools at the espresso bar, rain beyond the glass, the machine still warm.", { video: true }),
  S("Café", "terrace", "Covered Terrace", "#f0c070", { rain: 0.5, tin: 0.3, thunder: 0.15, wind: 0.12 }, "Under the awning: string lights, wet chairs and the trees dripping.", { video: true }),
  S("Café", "corner_cafe", "Corner Café", "#e0a060", { murmur: 0.28, cups: 0.22, rain: 0.2, clock: 0.1 }, "A quiet café on a side street. It follows your clock: morning light, golden hour, lamps at night.", { times: true, glass: 1 }),

  S("Meadows", "v_meadow_breeze", "Meadow Breeze", "#8fd36a", MEADOW, "A hill of long grass under drifting clouds, the oak at the edge moving a little in the wind.", { video: true }),
  S("Meadows", "v_wildflower_peak", "Wildflower Peak", "#9cc86a", MEADOW, "A green peak over a field of white flowers. Small clouds, nowhere to be."),
  S("Meadows", "v_cloud_meadow", "Cloud Meadow", "#e6b98a", MEADOW, "Towering clouds in peach and blue over a flat green field."),
  S("Meadows", "v_green_valley", "Green Valley", "#7fcf8a", MEADOW, "Soft hills rolling away under one big cloud."),
  S("Meadows", "v_snowcap", "Snowcap Valley", "#a9c8e8", MEADOW, "A snow-topped mountain above pine slopes and a quiet valley."),
  S("Meadows", "v_hedgerow", "Hedgerow", "#9bc47a", MEADOW, "Low hedges and young trees on a grey-green afternoon."),
  S("Meadows", "v_standing_stones", "Rock Spires", "#d8c9a0", MEADOW, "Old rock towers on a grassy rise, clouds piling up behind."),
  S("Meadows", "v_rose_peaks", "Rose Peaks", "#d58fa0", MEADOW, "Pink mountains over a still lake, pines along the shore."),
  S("Meadows", "v_cloud_ridge", "Cloud Ridge", "#9fd4e0", MEADOW, "Brown ridges under a sky of slow white clouds and a few birds."),

  S("Woods", "v_pinewood", "Pinewood", "#6fbf8a", WOOD, "Tall pines against a pink sky, the needles stirring now and then.", { video: true }),
  S("Woods", "v_old_oak", "Old Oak in Autumn", "#e09a5a", WOOD, "A great oak in red and gold leaves, with the woods behind."),
  S("Woods", "v_autumn_pines", "Autumn Pines", "#d98a4a", WOOD, "Dark trunks and orange undergrowth deep in an autumn forest."),
  S("Woods", "v_golden_birches", "Golden Birches", "#e0c04a", WOOD, "Yellow birches against white clouds, the ground thick with heather."),

  S("Water & Sky", "v_open_sea", "Blue Horizon", "#6ab0e0", SEA, "Blue water to the edge of the world and clouds stacked above it."),
  S("Water & Sky", "v_sunset_clouds", "Sunset Clouds", "#f0a070", SEA, "A bank of gold and pink cloud over flat evening water."),
  S("Water & Sky", "v_white_sand", "White Sand", "#70c8e8", SEA, "A strip of beach, a calm bay and big summer clouds."),
  S("Water & Sky", "v_evening_clouds", "Evening Clouds", "#e88a6a", SEA, "Orange cumulus over a purple sea as the light goes."),
  S("Water & Sky", "v_cloud_sea", "Cloud Sea", "#9aa8d8", SEA, "Layer on layer of soft cloud over a pale horizon."),
  S("Water & Sky", "v_falls_at_dusk", "Falls at Dusk", "#7ad0e0", RIVER, "A waterfall pouring into a blue lagoon below violet cliffs."),

  S("Night", "v_night_park", "Night Park", "#7a8ae0", NIGHT, "A park at night with the city lit up behind the trees.", { video: true }),
  S("Night", "v_full_moon", "Full Moon", "#d8d8e8", NIGHT, "A bright full moon in a sky of small stars."),
  S("Night", "v_harvest_moon", "Harvest Moon", "#e8c890", NIGHT, "A big golden moon rising over a line of pines."),
  S("Night", "v_red_moon", "Red Moon", "#d86a6a", NIGHT, "A red moon behind bare branches on a still night."),
  S("Night", "v_blue_moon", "Blue Moon", "#9ab0f0", NIGHT, "A cold blue moon over a bank of night cloud."),
  S("Night", "v_moonlit_sea", "Moonlit Sea", "#6a90e0", NIGHT_SEA, "A small moon through broken cloud over a dark sea."),
  S("Night", "v_northern_lights", "Northern Lights", "#5ad0c0", NIGHT, "Green and blue light hanging over the mountains."),
  S("Night", "v_night_pines", "Night Pines", "#7a90c0", NIGHT, "Pine trees in silhouette and clouds crossing the stars."),

  // The Cosy Rooms (2026-12-15, AI-generated for Rainlight): these ARE in the repo (own/), so every copy has them.
  O("Cosy Rooms", "own_bookshop", "Bookshop Café", "#e0a060", { rain: 0.4, murmur: 0.1, clock: 0.08 }, "Shelves to the ceiling, an empty armchair and a cup of tea, the wet street glowing outside.", 1),
  O("Cosy Rooms", "own_attic_study", "Attic Study", "#7fb07a", { rain: 0.45, clock: 0.08 }, "Rain streaming over the skylight, a green lamp on the desk and the cat asleep on its cushion.", 1),
  O("Cosy Rooms", "own_train", "Train Window", "#c48ad0", { rain: 0.5, wind: 0.08 }, "A coffee on the little table and wet fields sliding by under a purple-orange sky.", 1),
  O("Cosy Rooms", "own_library", "Lamplit Library", "#7cc08a", { rain: 0.35, clock: 0.12, thunder: 0.06 }, "Green-shaded lamps down the long table, rain on the tall arched windows."),
  O("Cosy Rooms", "own_library_gallery", "Library Gallery", "#e0b070", { rain: 0.3, murmur: 0.08, clock: 0.1 }, "Balconies of books, a chandelier, and a chair left pulled out by the window."),
  O("Cosy Rooms", "own_tea_house", "Tea House Veranda", "#8ac070", { rain: 0.4, stream: 0.2, simmer: 0.15, birds: 0.08 }, "Doors open onto a green garden, rain dripping from the roof edge, tea for two on the low table."),
  O("Cosy Rooms", "own_lighthouse", "Lighthouse Room", "#6a90c0", { waves: 0.4, wind: 0.3, thunder: 0.15 }, "A stove glowing and a telescope at the window, the storm sea rolling outside.", 1),
  O("Cosy Rooms", "own_greenhouse", "Rooftop Greenhouse", "#e8a0b0", { rain: 0.35, birds: 0.25 }, "Pots and hanging ferns under the glass, the city waking up pink behind the rain.", 1),
  O("Cosy Rooms", "own_snowy_cabin", "Snowy Cabin", "#8ab0e8", { wind: 0.25, clock: 0.06 }, "The fire going, a blanket on the armchair and snow falling on the frozen lake under the moon."),
];

export const TIMES_OF_DAY = ["day", "dusk", "night"];

/** Which picture of a day / dusk / night scene fits this hour: day 7-16, dusk 16-19, night otherwise. */
export function timeOfDay(hour) {
  return hour >= 7 && hour < 16 ? "day" : hour >= 16 && hour < 19 ? "dusk" : "night";
}

/** The files a scene uses, relative to the app: the picture (for this time of day), its card, and its loop. */
export function sceneFiles(scene, time = "day") {
  const still = scene.times ? `${scene.id}_${time}` : scene.id;
  const dir = scene.own ? "own" : "scenes";
  const packed = (path) => globalThis.RAINLIGHT_FILES?.[path] ?? path;   // the one-file offline copy carries own/ inside it
  return { still: packed(`${dir}/${still}.jpg`), thumb: packed(`${dir}/thumbs/${still}.jpg`), video: scene.video ? `${dir}/${scene.id}.mp4` : "" };
}

export const sceneById = (id) => SCENES.find((s) => s.id === id);
export const inGroup = (group) => SCENES.filter((s) => s.group === group);
