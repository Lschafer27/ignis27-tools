import { test } from "node:test";
import assert from "node:assert/strict";
import { classify, findCreator, prettyName, isLicenceFile, buildCredits, analysePack, manualPack } from "../credits-builder/core.js";
import { makeZip } from "../shared/zip.js";
import { listZip, readZipEntry } from "../shared/unzip.js";

test("CC BY 4.0 needs credit, commercial OK", () => {
  const c = classify("This work is licensed under a Creative Commons Attribution 4.0 International License.");
  assert.equal(c.licence, "CC BY 4.0"); assert.equal(c.credit, "required"); assert.equal(c.commercial, "yes");
});

test("CC BY-SA 3.0 warns about share-alike", () => {
  const c = classify("License: CC-BY-SA 3.0");
  assert.equal(c.licence, "CC BY-SA 3.0"); assert.match(c.warnings.join(), /Share-alike/);
});

test("CC BY-NC is non-commercial and excluded by default", () => {
  const p = analysePack("Cute_Forest_Pack", [{ path: "LICENSE.txt", text: "Licensed CC BY-NC 4.0" }]);
  assert.equal(p.commercial, "no"); assert.equal(p.include, false); assert.match(p.warnings[0], /Non-commercial/);
});

test("CC0 credit optional", () => {
  const c = classify("To the extent possible under law, the author has waived all rights. CC0 1.0 Universal");
  assert.equal(c.credit, "optional"); assert.equal(c.commercial, "yes");
});

test("typical itch.io wording: commercial OK, credit not required, no resale", () => {
  const c = classify("You can use these assets in personal and commercial projects.\nCredit is appreciated but not required.\nYou may not resell or redistribute the assets.");
  assert.equal(c.credit, "optional"); assert.equal(c.commercial, "yes");
  assert.match(c.warnings.join(), /No resale/);
});

test("'please credit' reads as asked, not required", () => {
  assert.equal(classify("Free for commercial use. Please credit me if you use it!").credit, "asked");
});

test("'personal use only' is non-commercial", () => {
  assert.equal(classify("These sprites are for personal use only.").commercial, "no");
});

test("OFL font", () => {
  const c = classify("This Font Software is licensed under the SIL Open Font License, Version 1.1.");
  assert.equal(c.licence, "SIL Open Font License");
});

test("no text: unknown with a warning", () => {
  const c = classify("");
  assert.equal(c.credit, "unknown"); assert.match(c.warnings[0], /No licence/);
});

test("finds creator and itch link", () => {
  const w = findCreator("Pixel Forest\nMade by Ana Ruiz\nMore at https://anaruiz.itch.io/pixel-forest");
  assert.equal(w.name, "Ana Ruiz"); assert.equal(w.link, "https://anaruiz.itch.io");
  assert.equal(findCreator("get more at https://someartist.itch.io").name, "someartist");
});

test("names and licence-file filter", () => {
  assert.equal(prettyName("Free_Pixel-Forest_v1.2"), "Free Pixel Forest");
  assert.ok(isLicenceFile("pack/LICENSE.txt", 900)); assert.ok(isLicenceFile("pack/README", 10));
  assert.ok(isLicenceFile("Credits.md")); assert.ok(!isLicenceFile("pack/tree.png", 10)); assert.ok(!isLicenceFile("pack/license.txt", 9_000_000));
});

test("buildCredits groups by creator, required first, and writes a CSV", () => {
  const packs = [
    { name: "Zeta Tiles", creator: "Bo", link: "", licence: "CC0 / public domain", credit: "optional", commercial: "yes", include: true },
    { name: "Alpha Sprites", creator: "Ana", link: "https://ana.itch.io", licence: "CC BY 4.0", credit: "required", commercial: "yes", include: true },
    { name: "Nope", creator: "Cy", link: "", licence: "Non-commercial", credit: "unknown", commercial: "no", include: false, warnings: ["Non-commercial"] },
  ];
  const out = buildCredits(packs, { title: "My Game" });
  assert.ok(out.md.indexOf("Ana") < out.md.indexOf("Bo"));
  assert.ok(!out.md.includes("Nope"));
  assert.match(out.html, /<a href="https:\/\/ana.itch.io">Ana<\/a>/);
  assert.equal(out.csv.split("\r\n")[1].split(",")[0], "Nope");   // warnings first
  assert.ok(!buildCredits(packs, { includeOptional: false }).md.includes("Zeta"));
});

test("unzip reads stored and deflated entries", async () => {
  const enc = new TextEncoder();
  const stored = makeZip([{ name: "Pack/LICENSE.txt", bytes: enc.encode("CC BY 4.0 by Ana") }]);
  const buf = await stored.arrayBuffer();
  const [e] = listZip(buf);
  assert.equal(e.name, "Pack/LICENSE.txt");
  assert.equal(new TextDecoder().decode(await readZipEntry(buf, e)), "CC BY 4.0 by Ana");
  // a deflated entry: patch method 8 into a hand-built archive
  const text = enc.encode("Credit required. ".repeat(40));
  const comp = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer());
  const z = new Uint8Array(await makeZip([{ name: "README.md", bytes: comp }]).arrayBuffer());
  const dv = new DataView(z.buffer);
  dv.setUint16(8, 8, true); dv.setUint32(22, text.length, true);           // local header: method, real size
  const cen = z.findIndex((_, i) => i > 30 && dv.getUint32(i, true) === 0x02014b50);
  dv.setUint16(cen + 10, 8, true); dv.setUint32(cen + 24, text.length, true);
  const [d] = listZip(z.buffer);
  assert.equal(new TextDecoder().decode(await readZipEntry(z.buffer, d)), "Credit required. ".repeat(40));
});

test("bullet-list permissions and 'commercial or non-commercial' are commercial OK", () => {
  assert.equal(classify("You Can:\n+ Use the assets (icons) in commercial projects\n+ Use the assets in non-commercial/personal projects").commercial, "yes");
  assert.equal(classify("You may use this loop in any project, commercial or non-commercial, with credit: \"Loop by Labs\"").commercial, "yes");
  assert.equal(classify("You may use this loop in any project, commercial or non-commercial, with credit: \"Loop by Labs\"").credit, "required");
});

test("GPL's own 'noncommercially' wording is not a non-commercial licence", () => {
  assert.equal(classify("GNU General Public License ... this alternative is allowed only occasionally and noncommercially").commercial, "yes");
});

test("'Pack by Name' title line gives the creator", () => {
  assert.equal(findCreator("Forest Tiles by Ana Ruiz\nhttps://anaruiz.itch.io").name, "Ana Ruiz");
  assert.equal(findCreator("UI Pack by Kenney (www.kenney.nl)").name, "Kenney");
});

// ---- wordings from real packs (audit 2026-12-12) ----
test("'free or paid projects' and 'personal or commercial games' allow commercial use", () => {
  assert.equal(classify("License is free with attribution.\nYou CAN use these assets in your own free or paid projects.").commercial, "yes");
  assert.equal(classify("The recipient may use, modify, and include the supplied PNG sprites in personal or commercial games and other interactive projects.").commercial, "yes");
  assert.equal(classify("Use the assets in your projects: games, apps, free or commercial.").commercial, "yes");
  assert.equal(classify("Free for personal use only. Commercial use is not allowed.").commercial, "no");
});

test("'Credit (\"Art by X\") is appreciated but not required' is optional credit", () => {
  assert.equal(classify('Credit ("Art by PixLog") is appreciated but not required.').credit, "optional");
});

test("creators from real licence wording", () => {
  assert.equal(findCreator('Attribution to "thUg-inc" is required.\nContact:\nthug-inc.itch.io').name, "thUg-inc");
  assert.equal(findCreator("Contact\n itch.io: stars-in-a-box.itch.io").link, "https://stars-in-a-box.itch.io");
  assert.equal(findCreator("Copyright (c) 2022, WeirdoOnTheBus (someone@example.com),\nThe fonts can be bundled, produced by adding to them").name, "WeirdoOnTheBus");
  assert.equal(findCreator("Artist license\nYou may use these brushes for sale. Morrowbench reserves the right to distribute them.").name, "Morrowbench");
  // a bundle lists each font's maker as "X by Y"; the store link names the bundle's maker
  assert.equal(findCreator("# Nb Pixel Font Bundle\nhttps://nimblebeastscollective.itch.io/x\n- AtariGames by Kieran\n- Beanstalk by MistressEllipsis").name, "nimblebeastscollective");
});

test("download names: 'Pack by Creator', version tails and CamelCase", () => {
  const p = analysePack("Aztek Pixel Font by thUg-inc", []);
  assert.equal(p.name, "Aztek Pixel Font"); assert.equal(p.creator, "thUg-inc"); assert.equal(p.kind, "Fonts");
  assert.equal(prettyName("NbPixelFontBundle_v1_0"), "Nb Pixel Font Bundle");
});

test("pack type from file names, and credits grouped by type", () => {
  const art = analysePack("Forest", [{ path: "LICENSE.txt", text: "CC0" }], ["a.png", "b.png", "LICENSE.txt"]);
  const tune = analysePack("Loops", [{ path: "LICENSE.txt", text: "Made by Tobias Lind. CC BY 4.0" }], ["x.ogg", "y.wav"]);
  assert.equal(art.kind, "Art"); assert.equal(tune.kind, "Music and sound");
  const { md } = buildCredits([art, tune], { byType: true });
  assert.ok(md.indexOf("## Art") < md.indexOf("## Music and sound"));
  assert.match(md, /### Tobias Lind/);
});

test("packs added by hand read their licence line and carry a note", () => {
  const p = manualPack({ name: "Night Rain loop", creator: "Sam", licence: "CC BY 4.0", kind: "Music and sound", note: "title music" });
  assert.equal(p.licence, "CC BY 4.0"); assert.equal(p.credit, "required"); assert.equal(p.commercial, "yes"); assert.ok(p.manual);
  assert.match(buildCredits([p]).txt, /Night Rain loop \(CC BY 4\.0\): title music/);
});

test("packs with no creator go last, under 'Other assets'", () => {
  const { md } = buildCredits([{ name: "Mystery", include: true, credit: "unknown" }, { name: "Tiles", creator: "Ana", include: true, credit: "optional" }]);
  assert.ok(md.indexOf("## Ana") < md.indexOf("## Other assets"));
});
