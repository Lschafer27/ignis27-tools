// Credits Builder: core logic (no DOM). Reads licence/readme text from asset packs, says what each licence asks for,
// and writes credits in several formats. It reads text; it is not legal advice, so every verdict carries the sentence
// it was based on. MIT licence, Ignis27 Studios.

const LICENCE_FILE = /(^|[\\/])[^\\/]*(licen[cs]e|readme|read me|credits?|copying|attribution|terms|notice|about|copyright|eula|info)[^\\/]*$/i;
const TEXT_EXT = /\.(txt|md|markdown|text|html?|rtf|nfo|json)$|(^|[\\/])[^.\\/]+$/i;

/** True for files worth reading: licence/readme/credits text, not too big. */
export function isLicenceFile(path, size = 0) {
  return LICENCE_FILE.test(path) && TEXT_EXT.test(path) && size < 300_000;
}

/** "Free_Pixel-Forest_v1.2" -> "Free Pixel Forest" */
export function prettyName(folder) {
  let s = folder.replace(/\.(zip|rar|7z)$/i, "").replace(/[_]+/g, " ").replace(/(?<=\w)-(?=\w)/g, " ");
  s = s.replace(/\s+v?\d+(\.\d+)+\s*$/i, "").replace(/\s*\((\d+|copy)\)\s*$/i, "").replace(/\s+/g, " ").trim();
  return s ? s[0].toUpperCase() + s.slice(1) : folder;
}

const NO_ATTRIB = /no attribution (is )?(required|needed)|attribution (is )?not (required|needed|necessary)|credit (is )?not (required|needed|necessary)|not required to (give )?credit|without (giving )?(attribution|credit)|attribution is optional|credit is optional|(don'?t|do not) (need|have) to (give )?credit|no credit (is )?(needed|required)|credit(ing)? (me )?(is )?(appreciated|welcome) but not required/i;
const CREDIT_REQ = /(?<!no |not |without )(credit is required|attribution is required|attribution required|credit required|must (give )?(credit|attribution)|you must credit|must be credited|please credit|give (appropriate )?credit|credit (me|the author|the creator)|requires? (attribution|credit)|\bwith (credit|attribution)\b)/i;
// a clear ban on commercial use; a bare "non-commercial" only counts when nothing grants commercial use
const NON_COMMERCIAL = /not (be used )?for (any )?commercial|personal (use )?only|\bno commercial|commercial use (is )?(not allowed|not permitted|prohibited|forbidden)|cc[- ]?by[- ]?nc|for personal projects only|non-?commercial (use|purposes|projects) only|only (for |in )?non-?commercial|(cannot|can't|may not|must not) (be )?use[d]?[^.\n]{0,30}commercial/i;
const NC_WORD = /non[- ]?commercial/i;
const BOTH = /(commercial|personal)\s*(or|and|\/|&)\s*non[- ]?commercial|non[- ]?commercial\s*(or|and|\/|&)\s*commercial/gi;
const COMMERCIAL_OK = /\b(can|may|free to|allowed to|ok to|okay to|permitted to)\b(?!\s+not)[^.\n]{0,60}?(?<!non[- ]?)\bcommercial\b|commercial (use|projects?|games?) (is |are )?(allowed|permitted|ok|okay|fine)|for (both )?(personal and commercial|commercial and personal)|commercial and non-?commercial|free for commercial|(^|\n)\s*[+*•✓✔-]?\s*use\b[^.\n]{0,40}\bin commercial (projects?|games?|work|products?)/i;
const NO_RESALE = /(no|not|don'?t|do not|cannot|can'?t|may not)\s+(re-?sell|redistribut|resell|sell (the|these|this) (assets?|files?|sprites?))/i;

/** Finds the sentence around a match, for evidence. */
function evidence(text, rx) {
  const m = rx.exec(text);
  if (!m) return "";
  const start = Math.max(0, text.lastIndexOf("\n", m.index) + 1, m.index - 160);
  let end = text.indexOf("\n", m.index + m[0].length);
  if (end < 0 || end - m.index > 220) end = Math.min(text.length, m.index + m[0].length + 140);
  return text.slice(start, end).replace(/\s+/g, " ").trim();
}

/**
 * Reads a pack's licence text and returns what it asks for.
 * { licence, credit: "required" | "asked" | "optional" | "unknown", commercial: "yes" | "no" | "unknown",
 *   warnings: [string], evidence: string }
 */
export function classify(text) {
  const t = text || "";
  const out = { licence: "", credit: "unknown", commercial: "unknown", warnings: [], evidence: "" };
  if (!t.trim()) {
    out.warnings.push("No licence or readme found: check the page you downloaded it from.");
    return out;
  }
  const cc = /\bcc[ -]?(by)(?:[ -](sa|nd|nc)(?:[ -](sa|nd))?)?(?:[ -]?(\d\.\d))?\b|creative commons attribution(?:[ -,]*(sharealike|share-alike|noderivatives|no derivatives|non-?commercial)(?:[ -,]*(sharealike|share-alike|noderivatives|no derivatives))?)?(?:[^\n\d]{0,20}(\d\.\d))?/i;
  const norm = (k) => ({ sharealike: "SA", "share-alike": "SA", noderivatives: "ND", "no derivatives": "ND", noncommercial: "NC", "non-commercial": "NC" }[(k || "").toLowerCase()] || (k || "").toUpperCase());
  let m;
  if (/\bcc0\b|cc zero|creative commons zero|public domain|unlicense/i.test(t)) {
    out.licence = "CC0 / public domain"; out.credit = "optional"; out.commercial = "yes";
    out.evidence = evidence(t, /\bcc0\b|cc zero|creative commons zero|public domain|unlicense/i);
  } else if ((m = cc.exec(t))) {
    const parts = [norm(m[2] || m[5]), norm(m[3] || m[6])].filter(Boolean);
    const ver = m[4] || m[7] || "";
    out.licence = "CC BY" + (parts.length ? "-" + parts.join("-") : "") + (ver ? " " + ver : "");
    out.credit = "required"; out.commercial = parts.includes("NC") ? "no" : "yes";
    out.evidence = evidence(t, cc);
    if (parts.includes("NC")) out.warnings.push("Non-commercial: you can't use this in a game you sell or earn money from.");
    if (parts.includes("SA")) out.warnings.push("Share-alike: changed versions of this art must use the same licence.");
    if (parts.includes("ND")) out.warnings.push("No derivatives: you may not modify this work.");
  } else if (/sil open font licen[cs]e|\bofl\b/i.test(t)) {
    out.licence = "SIL Open Font License"; out.credit = "asked"; out.commercial = "yes";
    out.evidence = evidence(t, /sil open font licen[cs]e|\bofl\b/i);
    out.warnings.push("Font licence: ship the licence file with the font; don't sell the font on its own.");
  } else if (/\b(l?gpl|gnu (lesser )?general public licen[cs]e)\b/i.test(t)) {
    out.licence = /lgpl|lesser/i.test(t) ? "LGPL" : "GPL"; out.credit = "required"; out.commercial = "yes";
    out.evidence = evidence(t, /\b(l?gpl|gnu (lesser )?general public licen[cs]e)\b/i);
    out.warnings.push("Copyleft licence: check what it means for your game's code and files before shipping.");
  } else if (/\bmit licen[cs]e\b|permission is hereby granted, free of charge/i.test(t)) {
    out.licence = "MIT"; out.credit = "required"; out.commercial = "yes";
    out.evidence = evidence(t, /\bmit licen[cs]e\b|permission is hereby granted, free of charge/i);
  } else if (/apache licen[cs]e/i.test(t)) {
    out.licence = "Apache 2.0"; out.credit = "required"; out.commercial = "yes"; out.evidence = evidence(t, /apache licen[cs]e/i);
  }
  // free-text licences (most itch.io packs): read what they say
  if (NO_ATTRIB.test(t) && out.credit !== "required") { out.credit = out.credit === "unknown" ? "optional" : out.credit; out.evidence ||= evidence(t, NO_ATTRIB); }
  else if (CREDIT_REQ.test(t) && out.credit !== "required") { out.credit = /please credit|appreciated|would be nice|if you can/i.test(evidence(t, CREDIT_REQ)) ? "asked" : "required"; out.evidence ||= evidence(t, CREDIT_REQ); }
  // open licences (CC0, CC BY, MIT, GPL, OFL...) settle commercial use themselves; GPL's own text says "noncommercially"
  if (!out.licence || out.licence === "Free licence") {
    const plain = t.replace(BOTH, "commercial");
    const nc = NON_COMMERCIAL.test(plain), ok = COMMERCIAL_OK.test(plain);
    if (nc || (NC_WORD.test(plain) && !ok)) {
      out.commercial = "no";
      out.warnings.unshift("Non-commercial: you can't use this in a game you sell or earn money from.");
      out.evidence = evidence(t, nc ? NON_COMMERCIAL : NC_WORD);
    } else if (ok) {
      out.commercial = "yes"; out.evidence ||= evidence(t, COMMERCIAL_OK);
    }
  }
  if (NO_RESALE.test(t)) out.warnings.push("No resale: you can't sell or share the files themselves, only use them in your game.");
  if (!out.licence) out.licence = out.commercial === "no" ? "Non-commercial" : out.commercial === "yes" ? "Free licence" : "";
  if (out.credit === "unknown" && out.commercial === "unknown") out.warnings.push("Couldn't tell what this licence allows: read it yourself.");
  else if (out.commercial === "unknown") out.warnings.push("Commercial use isn't mentioned: check before selling your game.");
  return out;
}

/** Best guess at who made the pack, plus a link: an itch.io / OpenGameArt / site URL in the text, or "by X". */
export function findCreator(text) {
  const t = text || "";
  let name = "", link = "";
  const itch = /https?:\/\/([a-z0-9-]+)\.itch\.io\b[^\s)"'<>]*/i.exec(t);
  const oga = /https?:\/\/opengameart\.org\/users\/([^\s/)"'<>]+)/i.exec(t);
  if (itch && !/^(www|img|static|itch)$/i.test(itch[1])) { link = `https://${itch[1].toLowerCase()}.itch.io`; name = itch[1]; }
  else if (oga) { link = oga[0]; name = decodeURIComponent(oga[1]); }
  for (const rx of [/(?:created|made|designed|drawn|composed|produced|art|music|sounds?)\s+by[:\s]+(?=[A-Z])([\w.&' -]{1,40})/i,
    /^[^\n]{0,80}?\bby\s+(?=[A-Z])([A-Z][\w.&' -]{1,40})/m,   // "Forest Tiles by Ana Ruiz" title lines
    /[Cc]opyright\s*(?:\([Cc]\)|©)?\s*(?:\d{4}[-–,\s\d]*)?\s*(?:[Bb]y\s+)?([A-Z][\w.&' -]{2,40})/, /[Aa]uthor[:\s]+([A-Z][\w.&' -]{1,40})/,
    /credit(?:ing)?\s*[:\-]?\s*["“']([^"”']{2,40})["”']/i]) {
    const m = rx.exec(t);
    if (m) {
      const a = m[1].split("\n")[0].trim().replace(/[ .,'-]+$/, "");
      if (a.length > 1 && !/^(the|this|these|you|all|free|any|copyright|me|us|anyone)\b/i.test(a) && !/affirmer|statement|purpose|applicable|licen[cs]|law\b|rights|warrant/i.test(a)) { name = a; break; }
    }
  }
  return { name, link };
}

const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const csvCell = (s) => /[",\n]/.test(String(s ?? "")) ? `"${String(s).replace(/"/g, '""')}"` : String(s ?? "");

/** Groups included packs by creator, required credits first. */
function grouped(packs) {
  const by = new Map();
  for (const p of packs.filter((p) => p.include)) {
    const key = (p.creator || "").trim() || "Unknown creator";
    if (!by.has(key)) by.set(key, { name: key, link: p.link || "", packs: [] });
    const g = by.get(key);
    if (!g.link && p.link) g.link = p.link;
    g.packs.push(p);
  }
  const need = (g) => g.packs.some((p) => p.credit === "required" || p.credit === "asked");
  return [...by.values()].sort((a, b) => (need(b) - need(a)) || (a.name === "Unknown creator") - (b.name === "Unknown creator") || a.name.localeCompare(b.name));
}

/**
 * packs: [{ name, creator, link, licence, credit, commercial, include, note }]
 * opts: { title, includeOptional }
 * -> { md, txt, html, csv }
 */
export function buildCredits(packs, { title = "Credits", includeOptional = true } = {}) {
  const shown = packs.filter((p) => p.include && (includeOptional || p.credit === "required" || p.credit === "asked"));
  const groups = grouped(shown);
  const line = (p) => p.name + (p.licence ? ` (${p.licence})` : "");
  const md = [`# ${title}`, "", ...groups.flatMap((g) => [
    `## ${g.link ? `[${g.name}](${g.link})` : g.name}`, "", ...g.packs.map((p) => `- ${line(p)}`), ""])].join("\n");
  const txt = [title.toUpperCase(), "", ...groups.flatMap((g) => [
    g.name + (g.link ? `  ${g.link}` : ""), ...g.packs.map((p) => `  ${line(p)}`), ""])].join("\n");
  const html = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title>
<style>body{font:15px/1.6 system-ui,sans-serif;max-width:760px;margin:40px auto;padding:0 20px;color:#222}h1{font-size:28px}h2{font-size:17px;margin:1.4em 0 .3em}
ul{margin:0;padding-left:1.2em}li{margin:2px 0}.lic{color:#666;font-size:13px}a{color:#b4471f}</style></head><body>
<h1>${esc(title)}</h1>
${groups.map((g) => `<h2>${g.link ? `<a href="${esc(g.link)}">${esc(g.name)}</a>` : esc(g.name)}</h2>
<ul>${g.packs.map((p) => `<li>${esc(p.name)}${p.licence ? ` <span class="lic">${esc(p.licence)}</span>` : ""}</li>`).join("")}</ul>`).join("\n")}
</body></html>
`;
  const head = ["Pack", "Creator", "Link", "Licence", "Credit", "Commercial use", "Included", "Warnings", "Files read", "Evidence"];
  const order = (p) => (p.commercial === "no" ? 0 : p.warnings?.length ? 1 : p.credit === "unknown" ? 2 : 3);
  const csv = [head, ...[...packs].sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name)).map((p) => [
    p.name, p.creator, p.link, p.licence, p.credit, p.commercial, p.include ? "yes" : "no", (p.warnings || []).join(" | "), (p.files || []).join(" | "), p.evidence])]
    .map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";
  return { md, txt, html, csv };
}

/** Builds a pack record from its folder name and the licence texts found in it. */
export function analysePack(folder, texts) {
  const all = texts.map((t) => t.text).join("\n\n");
  const c = classify(all), who = findCreator(all);
  return {
    id: folder, name: prettyName(folder), creator: who.name, link: who.link,
    licence: c.licence, credit: c.credit, commercial: c.commercial, warnings: c.warnings, evidence: c.evidence,
    files: texts.map((t) => t.path), include: c.commercial !== "no", note: "",
  };
}
