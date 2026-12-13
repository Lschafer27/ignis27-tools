#!/usr/bin/env python3
"""Star Map Kit: turn a JSON list of worlds (games, projects, stories...) into a small static website whose home page is a
turning star map. Each world is a made-up planet, grouped into coloured sectors, with its own page. Python 3.8+, standard
library only. MIT licence, Ignis27 Studios.

  python starmap.py new [folder]                 write an example worlds.json (and nothing else) to start from
  python starmap.py build worlds.json [-o site]  build the site into a folder (default: site/ next to worlds.json)
  python starmap.py serve [site] [--port 8000]   preview it at http://localhost:8000
  python starmap.py edit [worlds.json]           edit it with forms in your browser: Save writes the file, Build builds

The site is plain HTML, CSS and one script, with relative links: upload the folder anywhere, or open index.html from disk.
Planets are painted in the visitor's browser from each world's kind and seed (Planet Forge), so no images are needed.
"""
import difflib
import argparse
import html
import json
import math
import os
import re
import shutil
import sys
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, "assets")
E = html.escape
MAP_W, MAP_H, CX, CY, DISC_R, TILT = 1600, 1000, 800, 520, 690, 0.5
SIZES = {"small": 58, "medium": 68, "large": 80}
GIANT = 116
KINDS = ["terran", "ocean", "jungle", "desert", "ice", "rock", "lava", "storm", "toxic", "crystal", "gas"]
PALETTE = ["#6fd3ff", "#ff7ad9", "#ffc65a", "#7dffb0", "#b48cff", "#ff8a5c", "#5ee6d8", "#f2f28a"]

THEMES = {
    "nebula": {"label": "Nebula: violet and teal, Orbitron capitals",
               "vars": {"--base": "#060714", "--base-2": "#0d0f24", "--panel": "rgba(12, 14, 34, .86)", "--line": "rgba(140, 170, 255, .2)",
                        "--text": "#eef0fa", "--muted": "#aab3d4", "--accent": "#ff7ad9", "--accent-2": "#6fd3ff", "--on-accent": "#1a0418",
                        "--neb-1": "#2a1a5e", "--neb-2": "#0f3a52", "--neb-3": "#3a0f3a"}},
    "ember": {"label": "Ember: coal, flame and gold, book serif",
              "vars": {"--base": "#0b0705", "--base-2": "#1a0f0a", "--panel": "rgba(30, 18, 12, .86)", "--line": "rgba(242, 196, 107, .2)",
                       "--text": "#f6ece0", "--muted": "#c2ab94", "--accent": "#ff6a3d", "--accent-2": "#f2c46b", "--on-accent": "#220a02",
                       "--neb-1": "#4a1608", "--neb-2": "#2a1405", "--neb-3": "#5a2a08",
                       "--font-head": 'Georgia, "Times New Roman", serif', "--head-case": "none"}},
    "aurora": {"label": "Aurora: polar green and violet, clean sans",
               "vars": {"--base": "#03100f", "--base-2": "#08201d", "--panel": "rgba(8, 30, 27, .86)", "--line": "rgba(125, 255, 176, .18)",
                        "--text": "#eafff4", "--muted": "#9fc4b4", "--accent": "#7dffb0", "--accent-2": "#a58bff", "--on-accent": "#03160c",
                        "--neb-1": "#0e4a3a", "--neb-2": "#2a1a5e", "--neb-3": "#0a3a4a",
                        "--font-head": 'system-ui, "Segoe UI", Roboto, sans-serif'}},
    "dusk": {"label": "Dusk: plum sky, peach and rose, serif",
             "vars": {"--base": "#120a18", "--base-2": "#1e1226", "--panel": "rgba(34, 20, 42, .86)", "--line": "rgba(255, 179, 107, .2)",
                      "--text": "#fdf0ec", "--muted": "#cdb0bf", "--accent": "#ffb36b", "--accent-2": "#ff7aa8", "--on-accent": "#2a1004",
                      "--neb-1": "#5a1f4a", "--neb-2": "#3a1f5e", "--neb-3": "#6a3a1a",
                      "--font-head": 'Georgia, "Times New Roman", serif', "--head-case": "none"}},
}

EXAMPLE = {
    "site": {
        "title": "Lantern Bay Games",
        "tagline": "Small worlds, made by hand",
        "kicker": "Star map",
        "intro": "Every planet is one of our games. Hover a world to scan it, click to land. Drag to move, Ctrl + scroll to zoom.",
        "theme": "dusk",
        "footer": "Made with Star Map Kit.",
        "links": [{"label": "itch.io", "url": "https://itch.io"}],
        "credits": [{"who": "Planet surfaces", "what": "Planet Forge (in this kit)", "licence": "MIT"},
                    {"who": "Orbitron font", "what": "Matt McInerney", "licence": "SIL Open Font License 1.1"}],
    },
    "sectors": [
        {"id": "story", "name": "Story", "color": "#b48cff"},
        {"id": "cosy", "name": "Cosy", "color": "#7dffb0"},
        {"id": "arcade", "name": "Arcade", "color": "#ff8a5c"},
    ],
    "worlds": [
        {"id": "brassmoor", "title": "Brassmoor", "sector": "story", "tagline": "A clockwork town forgets its maker.",
         "description": "Walk the gears of a town that keeps time for no one. Talk to the automatons, mend what you can, and find out who wound them up.\n\nAbout four hours long, with two endings.",
         "features": ["Hand-drawn town", "Two endings", "Gear puzzles"], "status": "Out now", "size": "large",
         "planet": {"kind": "desert", "seed": "brassmoor"}, "links": [{"label": "Play on itch.io", "url": "https://itch.io"}]},
        {"id": "paper-moons", "title": "Paper Moons", "sector": "story", "tagline": "Letters to a lighthouse at the edge of the sky.",
         "description": "An epistolary adventure: every reply changes the next letter.", "features": ["Branching letters", "Watercolour art"],
         "status": "In development", "planet": {"kind": "storm", "seed": "paper"}},
        {"id": "glassfen", "title": "Glassfen", "sector": "story", "tagline": "A marsh that remembers everything.",
         "description": "Explore a frozen fen where old voices are trapped in the ice.", "features": ["Exploration", "Ice puzzles"],
         "status": "Prototype", "size": "small", "planet": {"kind": "ice", "seed": "glassfen"}},
        {"id": "pocket-tales", "title": "Pocket Tales", "sector": "cosy", "cluster": True, "tagline": "Five tiny games in one box.",
         "description": "A collection of short, gentle games. Each one takes about twenty minutes.",
         "members": ["Teacup Garden", "Night Ferry", "Kite Day", "Snail Mail", "Moss Room"], "status": "Out now",
         "planet": {"kind": "gas", "seed": "pocket"}},
        {"id": "kelp-lantern", "title": "Kelp Lantern", "sector": "cosy", "tagline": "Run a tea house at the bottom of the sea.",
         "description": "Brew tea for fish, grow kelp, light the lanterns before the tide turns.", "features": ["Tea brewing", "Decorating", "Tide calendar"],
         "status": "Out now", "planet": {"kind": "ocean", "seed": "kelp"}},
        {"id": "cinder-orchard", "title": "Cinder Orchard", "sector": "cosy", "tagline": "Grow fruit on a sleeping volcano.",
         "description": "A farming game where the soil is warm and the neighbours are worried.", "features": ["Farming", "Volcano weather"],
         "status": "In development", "planet": {"kind": "jungle", "seed": "cinder"}},
        {"id": "drift-signal", "title": "Drift Signal", "sector": "arcade", "tagline": "Race the static between radio stations.",
         "description": "A one-button racer set to a live radio dial.", "features": ["One button", "Daily seeds", "Leaderboards"],
         "status": "Out now", "planet": {"kind": "crystal", "seed": "drift", "steps": 5}},
        {"id": "vapor-mile", "title": "Vapor Mile", "sector": "arcade", "tagline": "Ten seconds, one mile, no brakes.",
         "description": "Short, fast runs down a glowing highway.", "features": ["Ten-second runs", "Ghost replays"],
         "status": "Prototype", "size": "small", "planet": {"kind": "lava", "seed": "vapor", "steps": 4}},
        {"id": "rust-belt", "title": "Rust Belt Rumble", "sector": "arcade", "tagline": "Scrap robots in an asteroid junkyard.",
         "description": "Build a robot from junk and knock the others off the rock.", "features": ["Local multiplayer", "Robot builder"],
         "status": "In development", "planet": {"kind": "rock", "seed": "rust"}},
    ],
}


class KitError(Exception):
    def __init__(self, message, problems=None):
        super().__init__(message)
        self.problems = problems or [message]   # one line per thing to fix


# ---- reading and checking -------------------------------------------------------------------------------------------
def slug(s):
    return re.sub(r"[^a-z0-9]+", "-", str(s).lower()).strip("-") or "world"


def load(path, notes=None):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
    except json.JSONDecodeError as e:
        raise KitError(f"{path}: not valid JSON (line {e.lineno}, column {e.colno}): {e.msg}")
    return check(data, notes, base=os.path.dirname(os.path.abspath(path)))


WEB = re.compile(r"^[a-z][a-z0-9+.-]*:", re.I)


def link_problem(url):
    """What is wrong with a link address, in plain words, or "" if it looks fine. Full web addresses, mailto: and
    paths inside the site ("credits/", "#top") pass; a misspelt or missing https:// does not."""
    u = str(url or "").strip()
    if not u:
        return "has no address"
    if re.match(r"^(https?://[^/\s.]+\.[^\s]+|https?://localhost[^\s]*|mailto:[^\s@]+@[^\s@]+)$", u, re.I):
        return ""
    if re.match(r"^https?/", u, re.I):
        return f'"{u}" is missing the colon in https://'
    if WEB.match(u):
        scheme = u.split(":", 1)[0].lower()
        if scheme in ("http", "https"):
            return f'"{u}" is not a full web address (it should look like https://example.com)'
        guess = difflib.get_close_matches(scheme, ["https", "http", "mailto"], n=1, cutoff=0.5)
        return f'"{u}" starts with "{scheme}:"' + (f' (did you mean "{guess[0]}:"?)' if guess else ", which browsers won't open")
    if re.match(r"^(www\.|[a-z0-9-]+\.(com|net|org|io|dev|co|uk|games|app)\b)", u, re.I):
        return f'"{u}" needs https:// in front, or it will be read as a page inside your site'
    if re.search(r"\s", u):
        return f'"{u}" has a space in it'
    return ""


SITE_KEYS = {"title", "tagline", "kicker", "intro", "theme", "turn_minutes", "links", "credits", "footer"}
SECTOR_KEYS = {"id", "name", "color"}
WORLD_KEYS = {"title", "id", "sector", "tagline", "description", "features", "status", "size", "cluster", "members",
              "planet", "texture", "image", "links"}


def typos(where, got, known, notes):
    """Fields nobody reads are usually typos ("tittle"): say so, with a guess, but don't stop the build."""
    for k in got:
        if k not in known and not str(k).startswith("_"):
            guess = difflib.get_close_matches(str(k), sorted(known), n=1)
            notes.append(f'{where}: "{k}" is not a field the kit reads' + (f' (did you mean "{guess[0]}"?)' if guess else "") + ".")


def check(data, notes=None, base=None):
    """Fills in defaults and explains anything wrong in plain words: every problem at once, not just the first.
    Returns the cleaned data. Warnings (unknown fields) go into `notes` if a list is given. With `base` (the folder
    worlds.json is in), images and textures that aren't there are problems too."""
    notes = [] if notes is None else notes
    problems = []
    if not isinstance(data, dict) or not isinstance(data.get("worlds"), list) or not data["worlds"]:
        raise KitError('worlds.json needs a "worlds" list with at least one world in it.')
    typos("site", data.get("site") or {}, SITE_KEYS, notes)
    site = dict(data.get("site") or {})
    site.setdefault("title", "My Worlds")
    site.setdefault("tagline", "")
    site.setdefault("kicker", "Star map")
    site.setdefault("intro", "Hover a world to scan it, click to land. Drag to move, Ctrl + scroll to zoom.")
    site.setdefault("footer", "")
    site.setdefault("links", [])
    site.setdefault("credits", [])
    for ln in site["links"]:
        bad = link_problem(ln.get("url")) if isinstance(ln, dict) else "is not { \"label\": ..., \"url\": ... }"
        if bad:
            problems.append(f'Site link "{ln.get("label", "") if isinstance(ln, dict) else ln}": {bad}.')
    for c in site["credits"]:
        if isinstance(c, dict) and c.get("url"):
            bad = link_problem(c["url"])
            if bad:
                problems.append(f'Credit "{c.get("who", "")}": the link {bad}.')
    site["theme"] = site.get("theme", "nebula")
    if site["theme"] not in THEMES:
        problems.append(f'site.theme "{site["theme"]}" is not a theme. Pick one of: {", ".join(THEMES)}.')
        site["theme"] = "nebula"
    try:
        site["turn_minutes"] = float(site.get("turn_minutes", 6))
    except (TypeError, ValueError):
        problems.append(f'site.turn_minutes must be a number of minutes, not "{site.get("turn_minutes")}".')
        site["turn_minutes"] = 6.0
    sectors = data.get("sectors") or [{"id": "all", "name": "Worlds"}]
    seen = set()
    for i, s in enumerate(sectors):
        typos(f'Sector {i + 1}', s, SECTOR_KEYS, notes)
        s["id"] = slug(s.get("id") or s.get("name") or f"sector-{i + 1}")
        s.setdefault("name", s["id"].title())
        s.setdefault("color", PALETTE[i % len(PALETTE)])
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", s["color"]):
            problems.append(f'Sector "{s["name"]}": color must look like #6fd3ff, not "{s["color"]}".')
            s["color"] = PALETTE[i % len(PALETTE)]
        if s["id"] in seen:
            problems.append(f'Two sectors share the id "{s["id"]}".')
        seen.add(s["id"])
    sids = [s["id"] for s in sectors]
    ids = set()
    for i, w in enumerate(data["worlds"]):
        if not isinstance(w, dict):
            problems.append(f"World {i + 1} isn't an object: each world is {{ \"title\": ... }}.")
            data["worlds"][i] = w = {"title": f"World {i + 1}"}
        typos(f'World "{w.get("title") or i + 1}"', w, WORLD_KEYS, notes)
        if not w.get("title"):
            problems.append(f"World {i + 1} has no title.")
            w["title"] = f"World {i + 1}"
        w["id"] = slug(w.get("id") or w["title"])
        if w["id"] in ids:
            problems.append(f'Two worlds share the id "{w["id"]}". Give one of them its own "id".')
        ids.add(w["id"])
        w["sector"] = slug(w.get("sector") or sids[0])
        if w["sector"] not in sids:
            problems.append(f'World "{w["title"]}": sector "{w["sector"]}" is not in "sectors" ({", ".join(sids)}).')
            w["sector"] = sids[0]
        p = dict(w.get("planet") or {})
        p["kind"] = p.get("kind") or ("gas" if w.get("cluster") else KINDS[zlib.crc32(w["id"].encode()) % (len(KINDS) - 1)])
        if p["kind"] not in KINDS:
            guess = difflib.get_close_matches(str(p["kind"]), KINDS, n=1)
            problems.append(f'World "{w["title"]}": planet kind "{p["kind"]}" is not one of {", ".join(KINDS)}.'
                            + (f' Did you mean "{guess[0]}"?' if guess else ""))
            p["kind"] = "rock"
        p["seed"] = str(p.get("seed") or w["id"])
        try:
            p["steps"] = int(p.get("steps") or 0)
        except (TypeError, ValueError):
            problems.append(f'World "{w["title"]}": planet steps must be 0, or a number from 3 to 12.')
            p["steps"] = 0
        w["planet"] = p
        size = w.get("size", "medium")
        if w.get("cluster"):
            w["px"] = GIANT
        elif isinstance(size, (int, float)) and not isinstance(size, bool):
            w["px"] = max(40, min(110, int(size)))
        elif size in SIZES:
            w["px"] = SIZES[size]
        else:
            problems.append(f'World "{w["title"]}": size must be small, medium, large or a number of pixels (40 to 110).')
            w["px"] = SIZES["medium"]
        for k in ("tagline", "description", "status", "image", "texture"):
            w.setdefault(k, "")
        w["features"] = list(w.get("features") or [])
        w["members"] = list(w.get("members") or [])
        w["links"] = list(w.get("links") or [])
        for ln in w["links"]:
            if not isinstance(ln, dict) or not ln.get("url"):
                problems.append(f'World "{w["title"]}": each link needs a "url" (and a "label").')
            elif link_problem(ln["url"]):
                problems.append(f'World "{w["title"]}": link "{ln.get("label", "")}": {link_problem(ln["url"])}.')
        for k in ("image", "texture"):
            if base and w[k] and not re.match(r"^[a-z]+://", w[k]) and not os.path.isfile(os.path.join(base, w[k])):
                problems.append(f'World "{w["title"]}": {k} "{w[k]}" not found (looked in {base}).')
    if problems:
        n = len(problems)
        also = ("\nAlso worth a look:\n" + "\n".join(f"  - {t}" for t in notes)) if notes else ""
        notes.clear()
        raise KitError(f"{n} thing{'s' if n > 1 else ''} to fix in worlds.json:\n" + "\n".join(f"  {k + 1}. {t}" for k, t in enumerate(problems)) + also,
                       problems)
    return {"site": site, "sectors": sectors, "worlds": data["worlds"]}


# ---- placing the worlds -------------------------------------------------------------------------------------------
def place(data):
    """Deterministic spots on a tilted disc: each sector owns a wedge sized by its worlds, a cluster (ringed giant) sits at
    its wedge's heart, worlds spiral out around it, then a relaxation pass pushes apart anything too close. (u, v) are
    flat disc coordinates; the page turns the disc and draws x = CX + u', y = CY + v' * TILT."""
    spots, groups = {}, []
    for s in data["sectors"]:
        members = [w for w in data["worlds"] if w["sector"] == s["id"]]
        giants = [w for w in members if w.get("cluster")]
        rest = [w for w in members if not w.get("cluster")]
        if members:
            groups.append((s["id"], giants + rest, len(rest) + 2.2 * len(giants) + 0.6, bool(giants)))
    total = sum(g[2] for g in groups)
    start = -math.pi / 2 - 0.3
    for sid, items, weight, has_giant in groups:
        span = weight / total * 2 * math.pi
        mid = start + span / 2
        start += span
        cr = 0 if len(groups) == 1 else DISC_R * (0.55 if weight > 3 else 0.66)
        cu, cv = cr * math.cos(mid), cr * math.sin(mid)
        for n, w in enumerate(items):
            r = 0 if n == 0 else (170 + 70 * math.sqrt(n - 1) if has_giant else 120 * math.sqrt(n))
            a = mid + n * 2.4
            spots[w["id"]] = {"u": cu + r * math.cos(a), "v": cv + r * math.sin(a), "size": w["px"], "giant": bool(w.get("cluster")), "sector": sid}
    keys = list(spots)
    for _ in range(600):
        moved = False
        for i, a in enumerate(keys):
            for b in keys[i + 1:]:
                pa, pb = spots[a], spots[b]
                need = (pa["size"] + pb["size"]) / 2 + 96 + (52 if pa["giant"] or pb["giant"] else 0) + (34 if pa["sector"] != pb["sector"] else 0)
                du, dv = pb["u"] - pa["u"], pb["v"] - pa["v"]
                d = math.hypot(du, dv) or 0.01
                if d < need:
                    push = (need - d) / 2 * 0.5
                    wa, wb = (0.25 if pa["giant"] else 1.0), (0.25 if pb["giant"] else 1.0)
                    pa["u"] -= du / d * push * wa; pa["v"] -= dv / d * push * wa
                    pb["u"] += du / d * push * wb; pb["v"] += dv / d * push * wb
                    moved = True
        for p in spots.values():
            lim = DISC_R - p["size"] / 2
            r = math.hypot(p["u"], p["v"])
            if r > lim:
                p["u"], p["v"] = p["u"] * lim / r, p["v"] * lim / r
        if not moved:
            break
    for p in spots.values():
        p["u"], p["v"] = round(p["u"], 1), round(p["v"], 1)
        p["x"], p["y"] = round(CX + p["u"]), round(CY + p["v"] * TILT)
    return spots


# ---- pieces of HTML -----------------------------------------------------------------------------------------------
def planet_html(w, color, rel="", cls="planet"):
    """A planet the page's script paints from kind + seed, or the world's own texture image (path from the site root)."""
    p = w["planet"]
    spin = 70 + zlib.crc32(w["id"].encode()) % 60
    if w["texture"]:
        tex = w["texture"] if re.match(r"^[a-z]+://", w["texture"]) else rel + w["texture"]
        # set on the element itself: a url() inside a custom property would resolve against assets/map.css, not the page
        return (f'<span class="{cls}" style="--c:{color};--spin:{spin}s" aria-hidden="true">'
                f'<span class="surface" style="background-image:url(\'{E(tex)}\')"></span></span>')
    return (f'<span class="{cls}" data-kind="{p["kind"]}" data-seed="{E(p["seed"])}" data-steps="{p["steps"]}" '
            f'style="--c:{color};--spin:{spin}s" aria-hidden="true"><span class="surface"></span></span>')


def satellites(w, p, color):
    rnd = zlib.crc32(w["id"].encode())

    def rand():
        nonlocal rnd
        rnd = (rnd * 1103515245 + 12345) & 0x7fffffff
        return rnd / 0x7fffffff
    labels = (w["members"] if p["giant"] else w["features"])[:8]
    r0, out = p["size"] / 2, []
    for i, lab in enumerate(labels):
        a = (i + 0.5) / len(labels) * 2 * math.pi + rand() * 0.25 - 1.2
        r = r0 + (58 if p["giant"] else 30) + (i % 2) * (46 if p["giant"] else 20) + rand() * 10
        x, y = r * math.cos(a), r * math.sin(a)
        anchor = "start" if math.cos(a) > 0.2 else ("end" if math.cos(a) < -0.2 else "middle")
        dx = 7 if anchor == "start" else (-7 if anchor == "end" else 0)
        dy = 4 if anchor != "middle" else (14 if y > 0 else -8)
        out.append(f'<line x1="0" y1="0" x2="{x:.1f}" y2="{y:.1f}"/><circle cx="{x:.1f}" cy="{y:.1f}" r="{2.6 + rand() * 1.4:.1f}"/>'
                   f'<text x="{x + dx:.1f}" y="{y + dy:.1f}" text-anchor="{anchor}">{E(lab)}</text>')
    for _ in range(5 if p["giant"] else 4):
        a, r = rand() * 2 * math.pi, r0 + 14 + rand() * (70 if p["giant"] else 46)
        x, y = r * math.cos(a), r * math.sin(a)
        out.append(f'<line class="dust" x1="0" y1="0" x2="{x:.1f}" y2="{y:.1f}"/><circle class="dust" cx="{x:.1f}" cy="{y:.1f}" r="{1 + rand() * 1.2:.1f}"/>')
    return (f'<g class="sats" data-for="{w["id"]}" data-sector="{p["sector"]}" style="--c:{color}" '
            f'transform="translate({p["x"]} {p["y"]})">{"".join(out)}</g>')


def pct(v, total):
    return f"{v / total * 100:.3f}%"


def short(text, n=230):
    text = " ".join(text.split())
    return text if len(text) <= n else text[:n].rsplit(" ", 1)[0].rstrip(",;:") + "…"


def page(data, rel, title, body, here=""):
    s = data["site"]
    theme = THEMES[s["theme"]]["vars"]
    style = "".join(f"{k}:{v};" for k, v in theme.items())
    nav = [("Map", f"{rel}index.html", "map"), ("Worlds", f"{rel}index.html#worlds", "worlds")]
    if s["credits"]:
        nav.append(("Credits", f"{rel}credits/index.html", "credits"))
    nav_html = "".join(f'<a href="{E(h)}"{" aria-current=page" if here == k else ""}>{E(t)}</a>' for t, h, k in nav)
    nav_html += "".join(f'<a href="{E(l["url"])}">{E(l["label"])}</a>' for l in s["links"])
    full = f"{title} · {s['title']}" if title else s["title"] + (f" · {s['tagline']}" if s["tagline"] else "")
    return f"""<!DOCTYPE html>
<html lang="en" data-theme="{s['theme']}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{E(full)}</title>
<meta name="description" content="{E(short(s['intro'], 160))}">
<meta name="generator" content="Star Map Kit (Ignis27 Studios)">
<link rel="stylesheet" href="{rel}assets/map.css">
<style>:root{{{style}}}</style>
</head>
<body>
<a class="skip" href="#main">Skip to content</a>
<header class="top"><div class="wrap top-inner"><a class="brand" href="{rel}index.html">{E(s['title'])}</a><nav class="nav" aria-label="Main">{nav_html}</nav></div></header>
<main id="main">
{body}
</main>
<footer class="foot"><div class="wrap"><p>{E(s['footer'])}</p><p>Made with <a href="https://github.com/Lschafer27/ignis27-tools/tree/main/star-map-kit">Star Map Kit</a>.</p></div></footer>
<script src="{rel}assets/starmap.js"></script>
</body>
</html>
"""


def star_map(data, spots, sector, href, img):
    s = data["site"]
    threads, sats, worlds, names, blob = [], [], [], [], {}
    by_id = {w["id"]: w for w in data["worlds"]}
    for sec in data["sectors"]:
        members = [k for k, p in spots.items() if p["sector"] == sec["id"]]
        dist = lambda a, b: math.hypot(spots[a]["u"] - spots[b]["u"], spots[a]["v"] - spots[b]["v"])
        for i, a in enumerate(members):
            for b in members[i + 1:]:
                near_a = sorted(dist(a, o) for o in members if o != a)[:2]
                near_b = sorted(dist(b, o) for o in members if o != b)[:2]
                d = dist(a, b)
                cls = "thread near" if d <= max(near_a + [0]) or d <= max(near_b + [0]) else "thread"
                pa, pb = spots[a], spots[b]
                threads.append(f'<line class="{cls}" data-a="{a}" data-b="{b}" data-sector="{sec["id"]}" stroke="{sec["color"]}" '
                               f'x1="{pa["x"]}" y1="{pa["y"]}" x2="{pb["x"]}" y2="{pb["y"]}"/>')
    for key, p in spots.items():
        w, sec = by_id[key], sector[p["sector"]]
        sats.append(satellites(w, p, sec["color"]))
        kind = ("Ringed giant · cluster of " + str(len(w["members"])) if p["giant"]
                else "Charted world" if w["texture"] else w["planet"]["kind"].title() + " world")
        blob[key] = {"title": w["title"], "tag": w["tagline"], "about": short(w["description"]), "img": img(w, ""),
                     "stage": w["status"], "kind": kind, "sector": sec["name"], "color": sec["color"], "href": href(w, ""), "u": p["u"], "v": p["v"]}
        worlds.append(f'<li><a class="world{" giant" if p["giant"] else ""}" href="{href(w, "")}" data-id="{key}" data-sector="{p["sector"]}" '
                      f'style="left:{pct(p["x"], MAP_W)};top:{pct(p["y"], MAP_H)};--s:{p["size"]};--c:{sec["color"]}">'
                      f'<span class="halo" style="--d:{zlib.crc32(key.encode()) % 7}s"></span>{planet_html(w, sec["color"])}'
                      f'<span class="sr-only">{E(w["title"])}</span></a></li>')
        names.append(f'<span class="label{" giant" if p["giant"] else ""}" data-for="{key}" data-sector="{p["sector"]}" '
                     f'style="left:{pct(p["x"], MAP_W)};top:{pct(p["y"], MAP_H)};--s:{p["size"]}">{E(w["title"])}</span>')
    rnd, twinkles = zlib.crc32(s["title"].encode()), []
    for i in range(140):
        rnd = (rnd * 1103515245 + 12345) & 0x7fffffff
        x, y = rnd % 1000 / 10, (rnd >> 10) % 1000 / 10
        cls = ' class="still"' if i % 2 else ""
        twinkles.append(f'<i{cls} style="left:{x}%;top:{y}%;--t:{6 + i % 6}s;--d:-{i % 9}s;--z:{1 + (i % 3) * 0.5}"></i>')
    legend = "".join(
        f'<li><a href="#sector-{sec["id"]}" data-sector-pick="{sec["id"]}" style="--c:{sec["color"]}"><span class="dot"></span>{E(sec["name"])}'
        f'<span class="count">{sum(1 for p in spots.values() if p["sector"] == sec["id"])}</span></a></li>' for sec in data["sectors"])
    config = {"cx": CX, "cy": CY, "tilt": TILT, "r": DISC_R, "w": MAP_W, "h": MAP_H, "turn": s["turn_minutes"] * 60, "meteors": True}
    data_json = json.dumps({"config": config, "worlds": blob}, ensure_ascii=False).replace("</", "<\\/")
    return f"""<section class="starmap" aria-labelledby="map-title">
  <div class="map" data-map>
    <div class="map-bg" aria-hidden="true"></div>
    <div class="twinkles" aria-hidden="true">{''.join(twinkles)}</div>
    <div class="map-world">
      <svg class="map-svg" viewBox="0 0 {MAP_W} {MAP_H}" aria-hidden="true">
        <ellipse class="orbit-guide" cx="{CX}" cy="{CY}" rx="{DISC_R}" ry="{DISC_R * TILT:.0f}"/>
        <ellipse class="orbit-guide" cx="{CX}" cy="{CY}" rx="{DISC_R * 0.55:.0f}" ry="{DISC_R * 0.55 * TILT:.0f}" opacity=".6"/>
        <g class="threads">{''.join(threads)}</g><g class="all-sats">{''.join(sats)}</g>
      </svg>
      <ul class="worlds" aria-label="Worlds">{''.join(worlds)}</ul>
      <div class="names" aria-hidden="true">{''.join(names)}</div>
    </div>
    <div class="map-title">
      {f'<p class="kicker">{E(s["kicker"])}</p>' if s["kicker"] else ''}
      <h1 id="map-title">{E(s['title'])}</h1>
      {f'<p class="tagline">{E(s["tagline"])}</p>' if s["tagline"] else ''}
    </div>
    <div class="hud" aria-hidden="true">
      <span class="hud-corner tl"></span><span class="hud-corner tr"></span><span class="hud-corner bl"></span><span class="hud-corner br"></span>
      <span class="crosshair x"></span><span class="crosshair y"></span><span class="reticle"></span>
      <p class="hud-readout"><span>{E(s['title'].upper())} // STAR MAP</span><span data-readout>X 0000 · Y 0000</span><span data-heading>BEARING 000.0°</span></p>
    </div>
    <div class="hud-controls" role="group" aria-label="Star map controls">
      <button type="button" data-zoom="-1" aria-label="Zoom out">−</button>
      <button type="button" data-zoom="1" aria-label="Zoom in">+</button>
      <button type="button" data-zoom="0" aria-label="Recentre the map">⌖</button>
      <button type="button" data-motion-toggle aria-pressed="true">Motion on</button>
    </div>
    <p class="map-hint">Drag to move · Ctrl + scroll or double-click to zoom · hover a world to scan it</p>
    <aside class="scan" data-scan hidden aria-live="polite"></aside>
  </div>
  <script type="application/json" id="map-data">{data_json}</script>
  <div class="map-foot">
    <p class="map-intro">{E(s['intro'])}</p>
    <ul class="legend" aria-label="Sectors">{legend}</ul>
  </div>
</section>"""


def card(w, color, href):
    meta = " · ".join(x for x in [w["status"], "Collection" if w.get("cluster") else ""] if x)
    return (f'<li><a class="card" href="{href}" style="--c:{color}"><span class="orb">{planet_html(w, color)}</span>'
            f'<span><span class="chip">{E(meta)}</span><h3>{E(w["title"])}</h3><p>{E(w["tagline"])}</p></span></a></li>')


def paragraphs(text):
    return "".join(f"<p>{E(p.strip())}</p>" for p in re.split(r"\n\s*\n", text) if p.strip())


# ---- building -------------------------------------------------------------------------------------------------------
def bundle_script():
    """Planet Forge's core (ES module) becomes a plain-script namespace in front of map.js, so pages work from disk too."""
    with open(os.path.join(ASSETS, "planet.js"), encoding="utf-8") as f:
        core = f.read()
    if re.search(r"^\s*import\s", core, re.M):
        raise KitError("assets/planet.js must not import anything.")
    names = re.findall(r"^export\s+(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)", core, re.M)
    core = re.sub(r"^export\s+", "", core, flags=re.M)
    with open(os.path.join(ASSETS, "map.js"), encoding="utf-8") as f:
        script = f.read()
    return f"var PlanetForge = (function () {{\n{core}\nreturn {{ {', '.join(names)} }};\n}})();\n{script}"


def build(src, out=None, quiet=False):
    notes = []
    data = load(src, notes)
    for n in notes:
        if not quiet:
            print(f"Note: {n}", file=sys.stderr)
    base = os.path.dirname(os.path.abspath(src))   # load() has already checked every image is there
    out = os.path.abspath(out or os.path.join(base, "site"))
    if os.path.exists(out) and os.listdir(out) and not os.path.exists(os.path.join(out, ".starmap")):
        raise KitError(f"{out} has files in it that Star Map Kit didn't make. Pick an empty folder (or delete that one).")
    if os.path.exists(out):
        shutil.rmtree(out)
    os.makedirs(os.path.join(out, "assets", "fonts"))
    open(os.path.join(out, ".starmap"), "w").close()
    shutil.copy(os.path.join(ASSETS, "map.css"), os.path.join(out, "assets", "map.css"))
    for f in os.listdir(os.path.join(ASSETS, "fonts")):
        shutil.copy(os.path.join(ASSETS, "fonts", f), os.path.join(out, "assets", "fonts", f))
    with open(os.path.join(out, "assets", "starmap.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(bundle_script())

    media = {}

    def asset(path):
        """Copies a local image into media/ (once). URLs stay as they are. Returns the path from the site root."""
        if not path or re.match(r"^[a-z]+://", path):
            return path
        if path not in media:
            full = os.path.join(base, path)
            if not os.path.isfile(full):
                raise KitError(f'Image not found: "{path}" (looked in {base}).')
            name = slug(os.path.splitext(os.path.basename(path))[0]) + os.path.splitext(path)[1].lower()
            while name in media.values():
                name = "x-" + name
            os.makedirs(os.path.join(out, "media"), exist_ok=True)
            shutil.copy(full, os.path.join(out, "media", name))
            media[path] = name
        return "media/" + media[path]

    for w in data["worlds"]:
        w["image"] = asset(w["image"])
        w["texture"] = asset(w["texture"])
    sector = {s["id"]: s for s in data["sectors"]}
    href = lambda w, rel: f"{rel}worlds/{w['id']}/index.html"
    img = lambda w, rel: (w["image"] if re.match(r"^[a-z]+://", w["image"] or "") else rel + w["image"]) if w["image"] else ""
    spots = place(data)

    def write(rel_path, text):
        full = os.path.join(out, *rel_path.split("/"))
        os.makedirs(os.path.dirname(full), exist_ok=True)
        with open(full, "w", encoding="utf-8", newline="\n") as f:
            f.write(text)

    # home: the map, then every world as a card, by sector (the list works without scripts)
    lists = []
    for sec in data["sectors"]:
        ws = [w for w in data["worlds"] if w["sector"] == sec["id"]]
        if ws:
            lists.append(f'<section class="wrap" id="sector-{sec["id"]}"><div class="section-head"><h2 style="color:{sec["color"]}">{E(sec["name"])}</h2>'
                         f'<span class="chip" style="--c:{sec["color"]}">{len(ws)} {"world" if len(ws) == 1 else "worlds"}</span></div>'
                         f'<ul class="cards">{"".join(card(w, sec["color"], href(w, "")) for w in ws)}</ul></section>')
    home = star_map(data, spots, sector, href, img) + '\n<div id="worlds"></div>\n' + "\n".join(lists)
    write("index.html", page(data, "", "", home, "map"))

    # one page per world
    for sec in data["sectors"]:
        ws = [w for w in data["worlds"] if w["sector"] == sec["id"]]
        for i, w in enumerate(ws):
            rel, c = "../../", sec["color"]
            facts = ""
            if w["members"]:
                facts += "<h2>Inside</h2><ul>" + "".join(f"<li>{E(m)}</li>" for m in w["members"]) + "</ul>"
            if w["features"]:
                facts += "<h2>Features</h2><ul>" + "".join(f"<li>{E(f)}</li>" for f in w["features"]) + "</ul>"
            facts += ('<h2>Planet</h2><p>Its own surface texture</p>' if w["texture"]
                      else f'<h2>Planet</h2><p>{E(w["planet"]["kind"].title())} world, seed “{E(w["planet"]["seed"])}”</p>')
            links = "".join(f'<a class="btn{"" if j == 0 else " ghost"}" href="{E(l["url"])}">{E(l["label"])}</a>' for j, l in enumerate(w["links"]))
            prev_w, next_w = ws[i - 1] if i > 0 else None, ws[i + 1] if i + 1 < len(ws) else None
            pager = (f'<nav class="pager" aria-label="More in {E(sec["name"])}">'
                     + (f'<a href="{href(prev_w, rel)}">← {E(prev_w["title"])}</a>' if prev_w else "<span></span>")
                     + (f'<a href="{href(next_w, rel)}">{E(next_w["title"])} →</a>' if next_w else "<span></span>") + "</nav>")
            shot = f'<img class="shot" src="{E(img(w, rel))}" alt="{E(w["title"])}">' if w["image"] else ""
            body = f"""<section class="hero" style="--c:{c}"><div class="wrap">
  <p class="crumbs"><a href="{rel}index.html">Star map</a> / <a href="{rel}index.html#sector-{sec['id']}">{E(sec['name'])}</a></p>
  <div class="hero-inner"><span class="orb">{planet_html(w, c, rel)}</span>
  <div><span class="chip" style="--c:{c}">{E(" · ".join(x for x in [sec['name'], w['status']] if x))}</span><h1>{E(w['title'])}</h1><p class="tagline">{E(w['tagline'])}</p></div></div>
</div></section>
<div class="wrap"><div class="world-body"><div>{shot}{paragraphs(w['description'])}<p>{links}</p></div><aside class="facts">{facts}</aside></div>{pager}</div>"""
            write(f"worlds/{w['id']}/index.html", page(data, rel, w["title"], body))

    if data["site"]["credits"]:
        items = "".join(
            f'<li><b>{E(c.get("who", ""))}</b> {E(c.get("what", ""))}<span class="lic">{E(c.get("licence", ""))}</span>'
            + (f' · <a href="{E(c["url"])}">link</a>' if c.get("url") else "") + "</li>" for c in data["site"]["credits"])
        write("credits/index.html", page(data, "../", "Credits", f'<div class="wrap"><div class="section-head"><h2>Credits</h2></div><ul class="credits-list">{items}</ul></div>', "credits"))
    if not quiet:
        print(f"Star Map Kit: {len(data['worlds'])} worlds in {len(data['sectors'])} sectors -> {out}")
        print(f"  open {os.path.join(out, 'index.html')}  (or: python starmap.py serve \"{out}\")")
    return out


# ---- the editor ----------------------------------------------------------------------------------------------------
def edit(path, port=8000, open_browser=True):
    """Serves the World Editor (editor/ in this kit) on this computer only, with a tiny API so it can read and save
    worlds.json and build the site. The built site is served at /site/ for a look."""
    import functools
    import http.server
    import threading
    import webbrowser
    path = os.path.abspath(path)
    if not os.path.exists(path):
        os.makedirs(os.path.dirname(path), exist_ok=True)
        with open(path, "w", encoding="utf-8", newline="\n") as f:
            json.dump(EXAMPLE, f, indent=2, ensure_ascii=False)
        print(f"Wrote an example to {path}.")
    out = os.path.join(os.path.dirname(path), "site")

    class Handler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *a):
            pass

        def reply(self, code, body, kind="application/json"):
            data = body.encode("utf-8") if isinstance(body, str) else body
            self.send_response(code)
            self.send_header("Content-Type", kind + "; charset=utf-8")
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Star-Map-Kit", os.path.basename(path))
            self.end_headers()
            self.wfile.write(data)

        def translate_path(self, url):
            # /site/... is the built site; everything else is the kit (the editor and its assets)
            clean = url.split("?", 1)[0].split("#", 1)[0]
            if clean == "/site" or clean.startswith("/site/"):
                rel = clean[len("/site"):].lstrip("/") or "index.html"
                full = os.path.normpath(os.path.join(out, rel))
                return full if full.startswith(out) else out
            return super().translate_path(url)

        def do_GET(self):
            if self.path.split("?")[0] == "/":
                self.send_response(302)
                self.send_header("Location", "/editor/")
                self.end_headers()
                return
            if self.path.split("?")[0] == "/api/worlds":
                with open(path, encoding="utf-8") as f:
                    return self.reply(200, f.read())
            return super().do_GET()

        def do_POST(self):
            if self.headers.get("Origin") not in (None, f"http://127.0.0.1:{port}", f"http://localhost:{port}"):
                return self.reply(403, json.dumps({"ok": False, "error": "Only the editor on this computer can save."}))
            body = self.rfile.read(int(self.headers.get("Content-Length") or 0))
            if self.path == "/api/worlds":
                try:
                    data = json.loads(body.decode("utf-8"))
                except ValueError as e:
                    return self.reply(400, json.dumps({"ok": False, "problems": [f"Not valid JSON: {e}"]}))
                with open(path, "w", encoding="utf-8", newline="\n") as f:
                    json.dump(data, f, indent=2, ensure_ascii=False)
                    f.write("\n")
                problems = []
                try:
                    check(json.loads(json.dumps(data)), base=os.path.dirname(path))
                except KitError as e:
                    problems = e.problems
                return self.reply(200, json.dumps({"ok": not problems, "problems": problems}))
            if self.path == "/api/build":
                try:
                    build(path, out, quiet=True)
                except KitError as e:
                    return self.reply(200, json.dumps({"ok": False, "error": str(e)}))
                return self.reply(200, json.dumps({"ok": True, "url": "/site/index.html", "out": out}))
            return self.reply(404, json.dumps({"ok": False}))

    server = http.server.ThreadingHTTPServer(("127.0.0.1", port), functools.partial(Handler, directory=HERE))
    url = f"http://127.0.0.1:{port}/editor/"
    print(f"Editing {path}\nOpen {url}  (Ctrl+C to stop)")
    if open_browser:
        threading.Timer(0.6, lambda: webbrowser.open(url)).start()
    try:
        server.serve_forever()
    finally:
        server.server_close()


def main(argv=None):
    ap = argparse.ArgumentParser(prog="starmap.py", description="Turn worlds.json into a static site with a turning star map.")
    sub = ap.add_subparsers(dest="cmd", required=True)
    n = sub.add_parser("new", help="write an example worlds.json to start from")
    n.add_argument("folder", nargs="?", default=".")
    b = sub.add_parser("build", help="build the site")
    b.add_argument("worlds")
    b.add_argument("-o", "--out")
    sv = sub.add_parser("serve", help="preview a built site")
    sv.add_argument("site", nargs="?", default="site")
    sv.add_argument("--port", type=int, default=8000)
    sub.add_parser("themes", help="list the themes")
    ed = sub.add_parser("edit", help="edit worlds.json with forms in your browser")
    ed.add_argument("worlds", nargs="?", default="worlds.json")
    ed.add_argument("--port", type=int, default=8000)
    ed.add_argument("--no-browser", action="store_true", help="don't open a browser window")
    a = ap.parse_args(argv)
    try:
        if a.cmd == "new":
            os.makedirs(a.folder, exist_ok=True)
            path = os.path.join(a.folder, "worlds.json")
            if os.path.exists(path):
                raise KitError(f"{path} already exists: not overwriting it.")
            with open(path, "w", encoding="utf-8", newline="\n") as f:
                json.dump(EXAMPLE, f, indent=2, ensure_ascii=False)
            print(f"Wrote {path}. Edit it, then: python starmap.py build \"{path}\"")
        elif a.cmd == "build":
            build(a.worlds, a.out)
        elif a.cmd == "edit":
            edit(a.worlds, a.port, not a.no_browser)
        elif a.cmd == "themes":
            for k, t in THEMES.items():
                print(f"  {k:8} {t['label']}")
        else:
            import functools
            import http.server
            handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=a.site)
            print(f"Serving {os.path.abspath(a.site)} at http://localhost:{a.port}  (Ctrl+C to stop)")
            http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler).serve_forever()
    except KitError as e:
        print(f"Star Map Kit: {e}", file=sys.stderr)
        return 1
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
