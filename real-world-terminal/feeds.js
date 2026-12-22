// Real World Terminal · what the newer apps feed into the Calendar, the Today window and the Ctrl+K search: pet
// reminders and vet dates, home upkeep, warranties and use-by dates, bills, tasks and garden dates. No DOM. MIT licence.
import * as D from "./days.js";
import * as R from "./recur.js";
import * as P from "./pets.js";
import * as G from "./garden.js";
import * as H from "./home.js";
import * as M from "./money.js";
import * as X from "./house.js";

/** Every dated thing from the apps between from and to (inclusive), plus anything overdue when from <= today.
 *  Each: { date, title, app, kind, id, late }. Sorted by date. */
export function dueItems(S, from, to, today) {
  const out = [], put = (date, title, app, kind, id) => { if (date && (date >= from || (date < today && from <= today)) && date <= to) out.push({ date, title, app, kind, id, late: date < today }); };
  const h = S.pets;
  if (h) {
    for (const rem of h.reminders) {
      const due = P.nextDue(rem); if (!due) continue;
      const who = rem.pet ? P.petOf(h, rem.pet)?.name + ": " : "";
      for (const d of R.between(rem.rule, rem.start, due, to, 40)) if (d >= from || d === due) put(d, who + rem.title, "pets", "reminder", rem.id);
    }
    for (const x of h.health) if (x.kind === "vaccination" && x.end) put(x.end, `${P.petOf(h, x.pet)?.name}: ${x.title} due`, "pets", "vaccination", x.id);
  }
  if (S.home) {
    for (const u of S.home.upkeep) put(H.upkeepDue(u), u.task, "home", "upkeep", u.id);
    for (const a of S.home.assets) if (a.warrantyEnd && a.warrantyEnd >= from) put(a.warrantyEnd, `${a.name}: warranty ends`, "home", "warranty", a.id);
    for (const k of S.home.kits) for (const i of k.items) if (i.expires && i.expires >= from) put(i.expires, `${i.name} (${k.name}): use by`, "home", "expiry", i.id);
  }
  if (S.money) for (const b of S.money.bills) for (const d of M.billDates(b, to)) if (d >= from || d === M.billNext(b)) put(d, `${b.title} ${M.fmtCents(b.amount, S.money.symbol)}`, "money", "bill", b.id);
  for (const t of S.tasks || []) for (const d of X.taskDates(t, from, to)) put(d, t.title, "tasks", "task", t.id);
  const g = S.garden;
  if (g) {
    const s = G.currentSeason(g);
    for (const pl of s.plantings) {
      const pk = G.packetOf(g, pl.packet); if (!pk) continue;
      const w = G.plantingWindow(pl, pk), name = G.packetName(pk);
      for (const [d, what] of [[w.sow, pk.method === "indoors" ? "sow indoors" : pk.method === "sets" ? "plant sets" : "sow"], [w.transplant, "plant out"], [w.harvestStart, "first harvest"]])
        if (d && d >= from) put(d, `${name}: ${what}`, "garden", "garden", pl.id);
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.app.localeCompare(b.app) || a.title.localeCompare(b.title));
}
/** dueItems grouped by date: Map date -> items. Overdue items sit on their own due dates. */
export function dueByDate(S, from, to, today) {
  const m = new Map(); for (const x of dueItems(S, from, to, today)) { if (!m.has(x.date)) m.set(x.date, []); m.get(x.date).push(x); }
  return m;
}

/** Search hits from the newer apps: { app, id, title, detail, score }. Every word typed must appear. */
export function searchMore(S, query) {
  const words = String(query ?? "").toLowerCase().split(" ").filter(Boolean); if (!words.length) return [];
  const hits = [];
  const hit = (app, id, title, detail, body = "") => {
    const t = String(title ?? "").toLowerCase(), all = t + " " + String(body).toLowerCase() + " " + String(detail).toLowerCase();
    if (!words.every((w) => all.includes(w))) return;
    hits.push({ app, id, title, detail, score: 1 + (words.every((w) => t.includes(w)) ? 10 : 0) + (t.startsWith(words[0]) ? 5 : 0) });
  };
  const h = S.pets;
  if (h) {
    for (const p of h.pets) hit("pets", p.id, p.name, `pet · ${p.species || P.KINDS.find((k) => k[0] === p.kind)?.[1] || ""}`, p.markings + " " + p.sitter);
    for (const r of h.reminders) hit("pets", r.pet || "", r.title, `pet reminder${r.pet ? " · " + (P.petOf(h, r.pet)?.name || "") : ""}`, r.note);
    for (const x of h.health) hit("pets", x.pet, x.title, `${x.kind} · ${P.petOf(h, x.pet)?.name || ""}`, x.notes + " " + x.who);
  }
  if (S.home) {
    for (const a of S.home.assets) hit("home", a.id, a.name, `owned · ${a.room || "no room"}`, a.make + " " + a.serial + " " + a.notes + " " + a.manual);
    for (const u of S.home.upkeep) hit("home", u.id, u.task, `upkeep · due ${D.fmt(H.upkeepDue(u), true)}`, u.notes);
    for (const j of S.home.jobs) hit("home", j.id, j.job, `DIY job · ${D.fmt(j.date, true)}`, j.materials + " " + j.notes);
    for (const k of S.home.kits) { hit("home", k.id, k.name, "kit", ""); for (const i of k.items) hit("home", k.id, i.name, `in ${k.name}`, i.notes); }
  }
  if (S.money) {
    for (const t of S.money.tx) hit("money", t.id, t.note || M.catOf(S.money, t.cat)?.name || "Entry", `${t.kind === "income" ? "income" : "spent"} ${M.fmtCents(t.amount, S.money.symbol)} · ${D.fmt(t.date, true)}`, M.catOf(S.money, t.cat)?.name || "");
    for (const b of S.money.bills) hit("money", b.id, b.title, `bill · ${M.fmtCents(b.amount, S.money.symbol)}`, b.note);
    for (const g of S.money.goals) hit("money", g.id, g.name, "savings goal", "");
  }
  for (const t of S.tasks || []) hit("tasks", t.id, t.title, `task${t.done ? " (done)" : t.due ? " · due " + D.fmt(t.due, true) : ""}`, t.notes);
  for (const l of S.links || []) hit("links", l.id, l.title, `link · ${l.group}`, l.url);
  if (S.writing) for (const p of S.writing.projects) hit("writing", p.id, p.title, "writing project", "");
  if (S.writing) for (const s of S.writing.subs) hit("writing", s.id, s.piece, `submission · ${s.venue} · ${s.status}`, s.notes);
  if (S.dinner) for (const i of S.dinner.ideas) hit("dinner", i.id, i.name, "meal idea", "");
  if (S.garden) {
    for (const p of S.garden.packets) hit("garden", p.id, G.packetName(p), `seed packet · ${p.family || ""}`, p.notes);
    for (const b of G.currentSeason(S.garden).beds) hit("garden", b.id, b.name, "garden bed", "");
  }
  return hits;
}
