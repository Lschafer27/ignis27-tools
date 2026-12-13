// An in-game wiki for any game: categories down the left, a search box, the entries of the chosen category, and the
// page itself (icon, title, text, "see also" links). Everything the player can look up, in one place.
//
// Pages come from four places, merged (a later source never replaces an earlier page with the same category + title):
//   1  built in        "How to play" (GameWiki.About, AddHowTo) and "Controls" (AddControl)
//   2  runtime         GameWiki.Add(...) for anything the game knows while running
//   3  a book file     Resources/Wiki/<Book>.json, written by hand or with the Wiki Book Editor (default book: "wiki")
//   4  sources         AddSource(() => ...) is asked every time the wiki opens (e.g. only what has been unlocked), and
//                      AddTables(typeof(Recipes)) turns a game's static data tables into pages by reflection
//
//   GameWiki.About = "Grow a garden on a floating island.";
//   GameWiki.AddControl("Moving", "WASD", "Walk");
//   GameWiki.Add("Creatures", "Mossback", "Slow, friendly, loves rain.", "Icons/mossback", "rain", "pond");
//   GameWiki.Open();  GameWiki.Open("rain");  GameWiki.Toggle();  GameWiki.Lookup(someButtonLabel);
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using UnityEngine;

namespace Ignis27.UnityKit
{
    [Serializable]
    public sealed class WikiEntry
    {
        public string category;
        public string title;
        /// <summary>Rich text allowed: &lt;b&gt;, &lt;i&gt;, &lt;color&gt;. A blank line starts a new paragraph.</summary>
        public string body;
        /// <summary>Resources path of a Sprite or Texture2D (optional).</summary>
        public string icon;
        /// <summary>Extra search words (optional).</summary>
        public string[] tags;
        /// <summary>Titles of related pages, shown as "See also" links (optional).</summary>
        public string[] see;
        /// <summary>A sprite handed over directly, instead of an icon path.</summary>
        [NonSerialized] public Sprite sprite;

        public WikiEntry() { }
        public WikiEntry(string category, string title, string body, params string[] tags) { this.category = category; this.title = title; this.body = body; this.tags = tags; }
        internal string Key => (category ?? "") + "|" + (title ?? "");
    }

    /// <summary>The JSON file format (Resources/Wiki/&lt;book&gt;.json), as the Wiki Book Editor writes it.</summary>
    [Serializable]
    public sealed class WikiBook
    {
        public string title;
        public string intro;
        public string[] order;
        public WikiEntry[] entries;
    }

    public static partial class GameWiki
    {
        public const string HowTo = "How to play", Controls = "Controls", Starred = "Starred";

        /// <summary>The window's title. Default: the book's title, else "&lt;product name&gt; wiki".</summary>
        public static string Title;
        /// <summary>A line under the title saying what the wiki covers.</summary>
        public static string Intro;
        /// <summary>The first page of How to play: what the game is and what to aim for.</summary>
        public static string About;
        /// <summary>Category order. How to play is always first and Controls last; unlisted categories go alphabetically.</summary>
        public static readonly List<string> Order = new List<string>();
        /// <summary>Friendlier names for table-built categories, e.g. { "Dests", "Destinations" }.</summary>
        public static readonly Dictionary<string, string> CategoryNames = new Dictionary<string, string>();
        /// <summary>If your game has a wiki of its own, set this: Open, Toggle and Lookup will call it instead.</summary>
        public static Action OwnWiki;

        /// <summary>Which Resources/Wiki/&lt;book&gt;.json to read. Changing it reloads the file.</summary>
        public static string Book { get => _book; set { if (_book != value) { _book = value; _loaded = false; } } }

        static string _book = "wiki";
        static bool _loaded;
        static WikiBook _file;
        static readonly List<WikiEntry> _runtime = new List<WikiEntry>();
        static readonly List<WikiEntry> _howTo = new List<WikiEntry>();
        static readonly List<(string group, string keys, string action)> _controls = new List<(string, string, string)>();
        static readonly List<Func<IEnumerable<WikiEntry>>> _sources = new List<Func<IEnumerable<WikiEntry>>>();

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        public static void ResetAll()
        {
            Title = Intro = About = null; Order.Clear(); CategoryNames.Clear(); OwnWiki = null;
            _book = "wiki"; _loaded = false; _file = null;
            _runtime.Clear(); _howTo.Clear(); _controls.Clear(); _sources.Clear(); _icons.Clear();
        }

        // ---------------------------------------------------------------------------------------------- adding pages
        public static void Add(string category, string title, string body, string icon = null, params string[] tags) =>
            Add(new WikiEntry(category, title, body, tags) { icon = icon });

        public static void Add(string category, string title, string body, Sprite sprite, params string[] tags) =>
            Add(new WikiEntry(category, title, body, tags) { sprite = sprite });

        public static void Add(WikiEntry e)
        {
            if (e == null || string.IsNullOrEmpty(e.title)) return;
            _runtime.RemoveAll(x => x.Key == e.Key);
            _runtime.Add(e);
        }

        public static void Remove(string category, string title) => _runtime.RemoveAll(x => x.category == category && x.title == title);
        public static void ClearRuntime() => _runtime.Clear();

        /// <summary>A page under How to play (after the About page).</summary>
        public static void AddHowTo(string title, string body) { _howTo.RemoveAll(x => x.title == title); _howTo.Add(new WikiEntry(HowTo, title, body, "tutorial")); }

        /// <summary>One line of the Controls pages: AddControl("Moving", "WASD", "Walk"). One page per group.</summary>
        public static void AddControl(string group, string keys, string action) => _controls.Add((group ?? "Controls", keys, action));

        /// <summary>Pages worked out every time the wiki opens, such as the creatures found so far.</summary>
        public static void AddSource(Func<IEnumerable<WikiEntry>> source) { if (source != null) _sources.Add(source); }

        /// <summary>Reads a book from JSON text and uses it in place of the Resources file (for mods, downloads, tests).</summary>
        public static WikiBook LoadBookJson(string json)
        {
            var f = JsonUtility.FromJson<WikiBook>(json);
            _file = f; _loaded = true;
            if (f?.order != null) foreach (var o in f.order) if (!Order.Contains(o)) Order.Add(o);
            return f;
        }

        static void Load()
        {
            if (_loaded) return;
            _loaded = true; _file = null;
            if (string.IsNullOrEmpty(_book)) return;
            var ta = Resources.Load<TextAsset>("Wiki/" + _book);
            if (ta == null) return;
            try { LoadBookJson(ta.text); }
            catch (Exception x) { Debug.LogWarning($"[Wiki] Resources/Wiki/{_book}.json could not be read: {x.Message}"); }
        }

        internal static string BookTitle { get { Load(); return _file?.title; } }
        internal static string BookIntro { get { Load(); return _file?.intro; } }

        // ---------------------------------------------------------------------------------------------- reading pages
        /// <summary>Every page, built-in first, then runtime, the book file and the sources.</summary>
        public static List<WikiEntry> All()
        {
            Load();
            var all = new List<WikiEntry>();
            var seen = new HashSet<string>();
            void Put(WikiEntry e) { if (e != null && !string.IsNullOrEmpty(e.title) && seen.Add(e.Key)) all.Add(e); }

            if (!string.IsNullOrEmpty(About)) Put(new WikiEntry(HowTo, "About this game", About, "goal", "start"));
            foreach (var e in _howTo) Put(e);
            foreach (var g in _controls.GroupBy(c => c.group))
                Put(new WikiEntry(Controls, g.Key, string.Join("\n", g.Select(c => $"<b>{c.keys}</b>   {c.action}")), "keys", "keyboard", "mouse"));
            foreach (var e in _runtime) Put(e);
            if (_file?.entries != null) foreach (var e in _file.entries) Put(e);
            foreach (var src in _sources)
            {
                IEnumerable<WikiEntry> got;
                try { got = src()?.ToList(); }
                catch (Exception x) { Debug.LogWarning("[Wiki] a page source failed: " + x.Message); continue; }
                if (got != null) foreach (var e in got) Put(e);
            }
            return all;
        }

        public static int Count => All().Count;

        /// <summary>The categories in display order: How to play, the Order list, the rest alphabetically, Controls.</summary>
        public static List<string> Categories(List<WikiEntry> all)
        {
            return all.Select(e => e.category ?? "Other").Distinct()
                .OrderBy(c => c == HowTo ? -2 : c == Controls ? int.MaxValue : Order.Contains(c) ? Order.IndexOf(c) : 100000)
                .ThenBy(c => c, StringComparer.OrdinalIgnoreCase).ToList();
        }

        /// <summary>Every word must appear in the title, tags, category or text. Title hits rank first, then tags, then text.</summary>
        public static List<WikiEntry> Search(List<WikiEntry> all, string query)
        {
            var words = (query ?? "").ToLowerInvariant().Split(new[] { ' ', ',' }, StringSplitOptions.RemoveEmptyEntries);
            if (words.Length == 0) return all;
            return all.Select(e => (e, s: Score(e, words))).Where(x => x.s > 0)
                .OrderByDescending(x => x.s).ThenBy(x => x.e.title, StringComparer.OrdinalIgnoreCase).Select(x => x.e).ToList();
        }

        /// <summary>The search score for one page (0 = no match). The Wiki Book Editor's preview uses the same rules.</summary>
        public static int Score(WikiEntry e, string[] words)
        {
            string t = (e.title ?? "").ToLowerInvariant(), b = Plain(e.body).ToLowerInvariant(),
                   k = e.tags == null ? "" : string.Join(" ", e.tags).ToLowerInvariant(), c = (e.category ?? "").ToLowerInvariant();
            int s = 0;
            foreach (var w in words)
            {
                if (t.Contains(w)) s += t.StartsWith(w) ? 12 : 8;
                else if (k.Contains(w) || c.Contains(w)) s += 4;
                else if (b.Contains(w)) s += 1;
                else return 0;
            }
            return s;
        }

        /// <summary>Text without rich-text tags.</summary>
        public static string Plain(string s) => string.IsNullOrEmpty(s) ? "" : Regex.Replace(s, "<[^>]+>", "");

        /// <summary>Turns on-screen text (a button, a panel title, an item name) into something to look up: strips rich text,
        /// line codes (AB-12F0C), hotkey hints ("Map  M", "Guide  F1"), bracketed notes and trailing numbers.</summary>
        public static string Clean(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            s = Regex.Replace(s, "<[^>]+>", " ");
            s = Regex.Replace(s, @"\b[A-Z0-9]{1,4}(-[A-Z0-9.]{1,8}){1,4}\b", " ");
            s = s.Split('\n')[0];
            s = Regex.Replace(s, @"\s{2,}(F\d{1,2}|Tab|Esc|[A-Z])\s*$", "");
            s = Regex.Replace(s, @"[\(\[][^\)\]]*[\)\]]", " ");
            s = Regex.Replace(s, @"[\d/%$:,.+\-]+\s*$", "");
            return Regex.Replace(s, @"\s+", " ").Trim(' ', '-', ':', '.', '·');
        }

        /// <summary>The page that best matches some on-screen text: an exact title, else the shortest title that contains
        /// it, else the longest title found inside it ("Buy lantern oil" finds "Lantern oil" before "Lantern"). null if none.</summary>
        public static WikiEntry Find(string text, List<WikiEntry> all = null)
        {
            var q = Clean(text).ToLowerInvariant(); if (q.Length < 2) return null;
            all = all ?? All();
            var named = all.Where(x => !string.IsNullOrEmpty(x.title) && x.title.Length >= 3).ToList();
            return all.FirstOrDefault(x => (x.title ?? "").ToLowerInvariant() == q)
                ?? named.OrderBy(x => x.title.Length).FirstOrDefault(x => x.title.ToLowerInvariant().Contains(q))
                ?? named.OrderByDescending(x => x.title.Length).FirstOrDefault(x => q.Contains(x.title.ToLowerInvariant()));
        }

        // ---------------------------------------------------------------------------------------------- icons
        static readonly Dictionary<string, Sprite> _icons = new Dictionary<string, Sprite>();
        /// <summary>A Sprite (or Texture2D, or the first sprite of a sliced sheet) from Resources, cached.</summary>
        public static Sprite Icon(string path)
        {
            if (string.IsNullOrEmpty(path)) return null;
            if (_icons.TryGetValue(path, out var sp)) return sp;
            sp = Resources.Load<Sprite>(path);
            if (sp == null) { var many = Resources.LoadAll<Sprite>(path); if (many != null && many.Length > 0) sp = many[0]; }
            if (sp == null) { var tex = Resources.Load<Texture2D>(path); if (tex != null) sp = Sprite.Create(tex, new Rect(0, 0, tex.width, tex.height), new Vector2(0.5f, 0.5f), 100); }
            return _icons[path] = sp;
        }

        // ---------------------------------------------------------------------------------------------- pages from data tables
        static readonly string[] NameKeys = { "name", "Name", "displayName", "DisplayName", "title", "Title", "label", "Label" };
        static readonly string[] DescKeys = { "description", "Description", "desc", "Desc", "blurb", "Blurb", "flavour", "Flavour", "flavor", "Flavor", "tip", "Tip", "note", "Note", "summary", "Summary", "text", "Text", "info", "Info" };

        /// <summary>Turns public static read-only tables (arrays or lists of records, classes or tuples) on these types into
        /// pages. A table becomes a category named after its field (or the type, for a field called All); a row with a name
        /// and a description becomes a page. A table of bare names becomes one page in listCategory.</summary>
        public static void AddTables(IEnumerable<Type> types, string listCategory = "Lists")
        {
            var list = types?.Where(t => t != null).ToList(); if (list == null || list.Count == 0) return;
            AddSource(() => FromTables(list.Select(t => (t, (object)null)), listCategory));
        }
        public static void AddTables(params Type[] types) => AddTables((IEnumerable<Type>)types);
        /// <summary>The same for the public list fields of one object (e.g. a content profile).</summary>
        public static void AddTables(object instance, string listCategory = "Lists")
        {
            if (instance == null) return;
            AddSource(() => FromTables(new[] { (instance.GetType(), instance) }, listCategory));
        }

        static bool IdLike(string s) => !string.IsNullOrEmpty(s) && s.IndexOf(' ') < 0 && s.ToLowerInvariant() == s && s.Length < 32;
        static bool Junk(string s) => string.IsNullOrEmpty(s) || s.StartsWith("#") || s.StartsWith("<") || s.Contains("/");

        internal static string Pretty(string field)
        {
            var sb = new StringBuilder();
            for (int i = 0; i < field.Length; i++)
            {
                char c = field[i];
                if (i > 0 && char.IsUpper(c) && !char.IsUpper(field[i - 1])) sb.Append(' ');
                sb.Append(i == 0 ? char.ToUpperInvariant(c) : c);
            }
            return sb.ToString().Replace("_", " ").Trim();
        }

        static (string name, string desc) ReadRow(object o)
        {
            if (o == null) return (null, null);
            if (o is string str) return (Junk(str) ? null : str, null);
            var t = o.GetType();
            const BindingFlags F = BindingFlags.Public | BindingFlags.Instance;
            if (t.IsGenericType && t.FullName != null && t.FullName.StartsWith("System.ValueTuple"))
            {
                // tuple element names are erased at runtime: the name is the first word-like string, the description the longest sentence
                var strs = t.GetFields(F).Select(f => f.GetValue(o) as string).Where(s => !Junk(s)).ToList();
                var name = strs.FirstOrDefault(x => !IdLike(x)) ?? strs.FirstOrDefault();
                var desc = strs.Where(x => x != name && x.IndexOf(' ') > 0 && x.Length >= 14).OrderByDescending(x => x.Length).FirstOrDefault();
                return (name, desc);
            }
            object Get(string k)
            {
                var f = t.GetField(k, F); if (f != null) return f.GetValue(o);
                var p = t.GetProperty(k, F); return p != null && p.GetIndexParameters().Length == 0 ? p.GetValue(o) : null;
            }
            string n = null, d = null;
            foreach (var k in NameKeys) if (Get(k) is string sv && !string.IsNullOrWhiteSpace(sv)) { n = sv; break; }
            foreach (var k in DescKeys) if (Get(k) is string sv && !string.IsNullOrWhiteSpace(sv) && sv != n) { d = sv; break; }
            return (n, d);
        }

        internal static List<WikiEntry> FromTables(IEnumerable<(Type t, object inst)> sources, string listCategory)
        {
            var list = new List<WikiEntry>();
            foreach (var (t, inst) in sources)
            {
                var flags = BindingFlags.Public | (inst == null ? BindingFlags.Static : BindingFlags.Instance);
                FieldInfo[] fields; try { fields = t.GetFields(flags); } catch { continue; }
                foreach (var f in fields)
                {
                    if (inst == null && !f.IsInitOnly && !f.IsLiteral) continue;
                    object v; try { v = f.GetValue(inst); } catch { continue; }
                    if (!(v is IEnumerable seq) || v is string) continue;
                    var rows = new List<(string name, string desc)>();
                    int n = 0;
                    foreach (var o in seq) { if (++n > 400) break; var r = ReadRow(o); if (!string.IsNullOrWhiteSpace(r.name)) rows.Add(r); }
                    if (rows.Count < 3) continue;
                    string cat = f.Name == "All" || f.Name == "List" ? Pretty(t.Name) : Pretty(f.Name);
                    if (CategoryNames.TryGetValue(cat, out var nice) || CategoryNames.TryGetValue(f.Name, out nice)) cat = nice;
                    if (rows.Count(r => r.desc != null) * 2 >= rows.Count)
                    {
                        foreach (var r in rows) if (r.desc != null) list.Add(new WikiEntry(cat, r.name, r.desc, cat.ToLowerInvariant()));
                    }
                    else if (rows.All(r => !IdLike(r.name)) && rows.Count <= 60)
                        list.Add(new WikiEntry(listCategory, cat, string.Join(", ", rows.Select(r => r.name).Distinct()) + ".", "list"));
                }
            }
            return list;
        }
    }
}
