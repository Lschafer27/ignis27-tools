// The wiki window: plain uGUI built in code (no prefabs, no scenes), on its own overlay canvas. Works with the old
// Input Manager or the Input System package. Esc or the backdrop closes it; Back / Next / Random / Star in the toolbar.
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Ignis27.UnityKit
{
    /// <summary>Colours, font and size of the wiki window. Change GameWiki.Theme before opening it.</summary>
    [Serializable]
    public sealed class WikiTheme
    {
        public Color backdrop = new Color(0, 0, 0, 0.55f);
        public Color panel = new Color32(0x1b, 0x1e, 0x26, 0xf5);
        public Color row = new Color32(0x23, 0x27, 0x33, 0xff);
        public Color button = new Color32(0x2c, 0x31, 0x40, 0xff);
        public Color accent = new Color32(0xe0, 0xa3, 0x5a, 0xff);
        public Color accentInk = new Color32(0x1a, 0x12, 0x06, 0xff);
        public Color ink = new Color32(0xe9, 0xe6, 0xdf, 0xff);
        public Color dim = new Color32(0x9a, 0xa0, 0xae, 0xff);
        /// <summary>null = Unity's built-in font.</summary>
        public Font font;
        public int titleSize = 22, bodySize = 15;
        public Vector2 size = new Vector2(920, 560);
        public Vector2 referenceResolution = new Vector2(1280, 720);
        public int sortingOrder = 30000;
    }

    public static partial class GameWiki
    {
        public static WikiTheme Theme = new WikiTheme();
        /// <summary>Raised when the window opens or closes (pause the game, duck the music...).</summary>
        public static event Action Opened, Closed;
        /// <summary>Raised whenever a page is shown (a page-turn sound, an "already read" mark...).</summary>
        public static event Action<WikiEntry> PageShown;

        static WikiWindow _win;
        public static bool IsOpen => _win != null;

        /// <summary>Opens the wiki: on a search, a category, or a page title (all optional).</summary>
        public static void Open(string query = null, string category = null, string entry = null)
        {
            if (OwnWiki != null) { OwnWiki(); return; }
            CloseQuietly();
            var go = new GameObject("GameWiki");
            _win = go.AddComponent<WikiWindow>();
            _win.Build(query, category, entry);
            Opened?.Invoke();
        }

        public static void Close() { if (_win == null) return; CloseQuietly(); Closed?.Invoke(); }
        static void CloseQuietly()
        {
            if (_win == null) return;
            var w = _win; _win = null; w.Teardown();
            if (Application.isPlaying) UnityEngine.Object.Destroy(w.gameObject); else UnityEngine.Object.DestroyImmediate(w.gameObject);
        }

        public static void Toggle() { if (IsOpen) Close(); else Open(); }

        /// <summary>"The UI is the wiki": open the page that best matches some on-screen text, or search for it.</summary>
        public static bool Lookup(string text)
        {
            var q = Clean(text); if (q.Length < 2) return false;
            if (OwnWiki != null) { OwnWiki(); return true; }
            var e = Find(q);
            if (e != null) Open(null, e.category, e.title); else Open(q);
            return true;
        }

        internal static void RaisePage(WikiEntry e) => PageShown?.Invoke(e);
        internal static string StarKey => "ignis.kit.wiki-stars." + (_book ?? "");

        // ---------------------------------------------------------------------------------------------- audit dump
        /// <summary>--dev-wiki-dump pages.tsv [--dev-wiki-dump-delay 5]: writes every page (category, title, length,
        /// icon) once, after the game has had time to add its pages. For checking a build's wiki from a script.</summary>
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void DumpHook()
        {
            var path = DevArgs.Value("--dev-wiki-dump");
            if (string.IsNullOrEmpty(path)) return;
            var go = new GameObject("WikiDump"); UnityEngine.Object.DontDestroyOnLoad(go);
            go.AddComponent<WikiDump>().Begin(path, DevArgs.Float("--dev-wiki-dump-delay", 5f));
        }

        /// <summary>Every page as tab-separated lines: category, title, plain-text length, "icon" or "".</summary>
        public static string DumpText()
        {
            var sb = new System.Text.StringBuilder("category\ttitle\tchars\ticon\n");
            foreach (var e in All())
                sb.Append(e.category).Append('\t').Append(e.title).Append('\t').Append(Plain(e.body).Length).Append('\t')
                  .Append(e.sprite != null || Icon(e.icon) != null ? "icon" : "").Append('\n');
            return sb.ToString();
        }
    }

    sealed class WikiDump : MonoBehaviour
    {
        public void Begin(string path, float delay) => StartCoroutine(Run(path, delay));
        IEnumerator Run(string path, float delay)
        {
            yield return new WaitForSecondsRealtime(delay);
            try
            {
                var full = System.IO.Path.GetFullPath(path);
                System.IO.Directory.CreateDirectory(System.IO.Path.GetDirectoryName(full));
                System.IO.File.WriteAllText(full, GameWiki.DumpText());
                Debug.Log("[Wiki] dumped pages to " + full);
            }
            catch (Exception x) { Debug.LogWarning("[Wiki] dump failed: " + x.Message); }
            Destroy(gameObject);
        }
    }

    sealed class WikiWindow : MonoBehaviour
    {
        WikiTheme T => GameWiki.Theme ?? (GameWiki.Theme = new WikiTheme());
        Font _font;
        GameObject _ownEventSystem;
        List<WikiEntry> _all;
        RectTransform _cats, _ents, _page;
        InputField _field;
        Text _count;
        Button _back, _next, _star;
        string _cat, _query = "";
        WikiEntry _cur;
        readonly List<WikiEntry> _history = new List<WikiEntry>();
        int _hi = -1;
        HashSet<string> _stars;

        // -------------------------------------------------------------------------------------------- tiny uGUI helpers
        static RectTransform R(Transform parent, string name)
        {
            var go = new GameObject(name, typeof(RectTransform)); go.transform.SetParent(parent, false);
            return (RectTransform)go.transform;
        }
        static void Place(RectTransform r, Vector2 aMin, Vector2 aMax, Vector2 oMin, Vector2 oMax) { r.anchorMin = aMin; r.anchorMax = aMax; r.offsetMin = oMin; r.offsetMax = oMax; }
        static void Fill(RectTransform r, float pad = 0) => Place(r, Vector2.zero, Vector2.one, new Vector2(pad, pad), new Vector2(-pad, -pad));
        static Image Img(Transform parent, string name, Color c) { var i = R(parent, name).gameObject.AddComponent<Image>(); i.color = c; return i; }
        static void Height(Component c, float h, float w = -1) { if (!c.TryGetComponent<LayoutElement>(out var le)) le = c.gameObject.AddComponent<LayoutElement>(); le.minHeight = le.preferredHeight = h; if (w >= 0) le.minWidth = le.preferredWidth = w; }

        Text Txt(Transform parent, string s, int size, Color c, TextAnchor a = TextAnchor.MiddleLeft)
        {
            var t = R(parent, "text").gameObject.AddComponent<Text>();
            t.font = _font; t.fontSize = size; t.color = c; t.alignment = a; t.text = s; t.supportRichText = true;
            t.horizontalOverflow = HorizontalWrapMode.Wrap; t.verticalOverflow = VerticalWrapMode.Overflow; t.raycastTarget = false;
            return t;
        }

        Button Btn(Transform parent, string label, Action click, bool on = false, string tip = null)
        {
            var img = Img(parent, "button " + label, on ? T.accent : T.button);
            var b = img.gameObject.AddComponent<Button>(); b.targetGraphic = img;
            var cb = b.colors; cb.highlightedColor = new Color(1.18f, 1.18f, 1.18f); cb.pressedColor = new Color(0.85f, 0.85f, 0.85f);
            cb.disabledColor = new Color(1, 1, 1, 0.35f); b.colors = cb;
            var t = Txt(img.transform, label, T.bodySize - 1, on ? T.accentInk : T.ink); Fill(t.rectTransform, 0); t.rectTransform.offsetMin = new Vector2(10, 0); t.rectTransform.offsetMax = new Vector2(-8, 0);
            t.verticalOverflow = VerticalWrapMode.Truncate;
            b.onClick.AddListener(() => click());
            return b;
        }

        RectTransform Scroll(Transform parent, float spacing, int pad)
        {
            var view = Img(parent, "view", new Color(0, 0, 0, 0)); Fill(view.rectTransform);
            view.gameObject.AddComponent<RectMask2D>();
            var content = R(view.transform, "content");
            content.anchorMin = new Vector2(0, 1); content.anchorMax = new Vector2(1, 1); content.pivot = new Vector2(0.5f, 1); content.offsetMin = content.offsetMax = Vector2.zero;
            var v = content.gameObject.AddComponent<VerticalLayoutGroup>();
            v.spacing = spacing; v.padding = new RectOffset(pad, pad, pad, pad);
            v.childControlWidth = true; v.childControlHeight = true; v.childForceExpandWidth = true; v.childForceExpandHeight = false;
            content.gameObject.AddComponent<ContentSizeFitter>().verticalFit = ContentSizeFitter.FitMode.PreferredSize;
            var sr = view.gameObject.AddComponent<ScrollRect>();
            sr.content = content; sr.viewport = view.rectTransform; sr.horizontal = false; sr.scrollSensitivity = 30; sr.movementType = ScrollRect.MovementType.Clamped;
            return content;
        }

        static void Clear(Transform t) { for (int i = t.childCount - 1; i >= 0; i--) { var c = t.GetChild(i).gameObject; c.SetActive(false); if (Application.isPlaying) Destroy(c); else DestroyImmediate(c); } }
        static string Hex(Color c) => "#" + ColorUtility.ToHtmlStringRGB(c);

        // -------------------------------------------------------------------------------------------- building
        public void Build(string query, string category, string entry)
        {
            _font = T.font != null ? T.font : Resources.GetBuiltinResource<Font>("LegacyRuntime.ttf");
            _all = GameWiki.All();
            _stars = new HashSet<string>(PlayerPrefs.GetString(GameWiki.StarKey, "").Split(new[] { '\n' }, StringSplitOptions.RemoveEmptyEntries));
            EnsureEventSystem();

            var canvas = gameObject.AddComponent<Canvas>(); canvas.renderMode = RenderMode.ScreenSpaceOverlay; canvas.sortingOrder = T.sortingOrder;
            var scaler = gameObject.AddComponent<CanvasScaler>(); scaler.uiScaleMode = CanvasScaler.ScaleMode.ScaleWithScreenSize;
            scaler.referenceResolution = T.referenceResolution; scaler.matchWidthOrHeight = 0.5f;
            gameObject.AddComponent<GraphicRaycaster>();

            var back = Img(transform, "backdrop", T.backdrop); Fill(back.rectTransform);
            back.gameObject.AddComponent<Button>().onClick.AddListener(GameWiki.Close);
            var card = Img(transform, "card", T.panel).rectTransform;
            card.anchorMin = card.anchorMax = new Vector2(0.5f, 0.5f); card.sizeDelta = T.size; card.anchoredPosition = Vector2.zero;

            // header: title, intro, close
            string title = GameWiki.Title ?? GameWiki.BookTitle ?? (Application.productName + " wiki");
            var tt = Txt(card, title, T.titleSize, T.ink); tt.fontStyle = FontStyle.Bold; Place(tt.rectTransform, new Vector2(0, 1), new Vector2(0.55f, 1), new Vector2(18, -46), new Vector2(0, -10));
            var intro = GameWiki.Intro ?? GameWiki.BookIntro;
            if (!string.IsNullOrEmpty(intro)) { var it = Txt(card, intro, T.bodySize - 2, T.dim, TextAnchor.MiddleRight); Place(it.rectTransform, new Vector2(0.45f, 1), new Vector2(1, 1), new Vector2(0, -46), new Vector2(-104, -10)); }
            var close = Btn(card, "Close", GameWiki.Close, false); Place((RectTransform)close.transform, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-92, -42), new Vector2(-14, -14));

            // search row + toolbar
            var bar = Img(card, "search", T.row).rectTransform; Place(bar, new Vector2(0, 1), new Vector2(1, 1), new Vector2(14, -86), new Vector2(-330, -54));
            var txt = Txt(bar, "", T.bodySize, T.ink); txt.supportRichText = false; txt.raycastTarget = true; Fill(txt.rectTransform); txt.rectTransform.offsetMin = new Vector2(12, 0); txt.rectTransform.offsetMax = new Vector2(-96, 0);
            var ph = Txt(bar, "Search: a name, an item, a place, a key...", T.bodySize, new Color(T.dim.r, T.dim.g, T.dim.b, 0.7f)); ph.fontStyle = FontStyle.Italic; Fill(ph.rectTransform); ph.rectTransform.offsetMin = new Vector2(12, 0);
            _field = bar.gameObject.AddComponent<InputField>(); _field.textComponent = txt; _field.placeholder = ph; _field.characterLimit = 60; _field.lineType = InputField.LineType.SingleLine;
            _count = Txt(bar, "", T.bodySize - 2, T.dim, TextAnchor.MiddleRight); Place(_count.rectTransform, new Vector2(1, 0), new Vector2(1, 1), new Vector2(-92, 0), new Vector2(-10, 0));

            var tools = R(card, "tools"); Place(tools, new Vector2(1, 1), new Vector2(1, 1), new Vector2(-322, -86), new Vector2(-14, -54));
            var h = tools.gameObject.AddComponent<HorizontalLayoutGroup>(); h.spacing = 4; h.childControlWidth = h.childControlHeight = true; h.childForceExpandWidth = true; h.childForceExpandHeight = true;
            _back = Btn(tools, "Back", () => { if (_hi > 0) Jump(_history[--_hi]); });
            _next = Btn(tools, "Next", () => { if (_hi < _history.Count - 1) Jump(_history[++_hi]); });
            Btn(tools, "Random", RandomPage);
            _star = Btn(tools, "Star", ToggleStar);

            // three columns
            var cols = R(card, "columns"); Place(cols, Vector2.zero, Vector2.one, new Vector2(14, 14), new Vector2(-14, -96));
            var cc = Img(cols, "categories", T.row).rectTransform; Place(cc, Vector2.zero, new Vector2(0, 1), Vector2.zero, new Vector2(184, 0));
            _cats = Scroll(cc, 3, 5);
            var ec = Img(cols, "entries", T.row).rectTransform; Place(ec, Vector2.zero, new Vector2(0, 1), new Vector2(192, 0), new Vector2(436, 0));
            _ents = Scroll(ec, 2, 5);
            var pc = R(cols, "page"); Place(pc, Vector2.zero, Vector2.one, new Vector2(448, 0), Vector2.zero);
            _page = Scroll(pc, 10, 6);

            _cat = category; _query = query ?? "";
            _field.onValueChanged.AddListener(v => { _query = v; _cur = null; Refresh(); });
            if (!string.IsNullOrEmpty(_query)) _field.SetTextWithoutNotify(_query);
            Refresh();
            if (entry != null) { var e = _all.FirstOrDefault(x => x.title == entry && (category == null || x.category == category)); if (e != null) { _cat = e.category; _cur = e; Refresh(); _history.Clear(); _hi = -1; Show(e); } }
            if (Application.isPlaying) _field.ActivateInputField();
        }

        void EnsureEventSystem()
        {
            if (EventSystem.current != null || FindAnyObjectByType<EventSystem>() != null) return;
            _ownEventSystem = new GameObject("EventSystem (wiki)", typeof(EventSystem));
#if IGNIS_INPUT_SYSTEM && ENABLE_INPUT_SYSTEM
            _ownEventSystem.AddComponent<UnityEngine.InputSystem.UI.InputSystemUIInputModule>();
#else
            _ownEventSystem.AddComponent<StandaloneInputModule>();
#endif
        }

        public void Teardown()
        {
            if (_ownEventSystem == null) return;
            if (Application.isPlaying) Destroy(_ownEventSystem); else DestroyImmediate(_ownEventSystem);
        }

        void Update()
        {
            bool esc = false;
#if IGNIS_INPUT_SYSTEM && ENABLE_INPUT_SYSTEM
            var kb = UnityEngine.InputSystem.Keyboard.current; esc = kb != null && kb.escapeKey.wasPressedThisFrame;
#elif ENABLE_LEGACY_INPUT_MANAGER
            esc = Input.GetKeyDown(KeyCode.Escape);
#endif
            if (esc) GameWiki.Close();
        }

        // -------------------------------------------------------------------------------------------- behaviour
        void Refresh()
        {
            Clear(_cats); Clear(_ents);
            bool searching = !string.IsNullOrWhiteSpace(_query);
            var shown = searching ? GameWiki.Search(_all, _query) : _all;
            _count.text = searching ? shown.Count + " found" : _all.Count + " pages";
            var cats = GameWiki.Categories(_all);
            var starred = _all.Where(e => _stars.Contains(e.Key)).ToList();
            if (starred.Count > 0) cats.Insert(0, GameWiki.Starred);
            if (!searching && (_cat == null || !cats.Contains(_cat))) _cat = cats.FirstOrDefault(c => c != GameWiki.Starred) ?? cats.FirstOrDefault();

            foreach (var cat in cats)
            {
                string c = cat;
                int n = c == GameWiki.Starred ? starred.Count : shown.Count(e => (e.category ?? "Other") == c);
                if (searching && (n == 0 || c == GameWiki.Starred)) continue;
                bool on = !searching && c == _cat;
                var b = Btn(_cats, $"{c}  <color={Hex(on ? T.accentInk : T.dim)}>{n}</color>", () => { _cat = c; _query = ""; _field.SetTextWithoutNotify(""); Refresh(); }, on);
                Height(b, 28);
            }

            var items = searching ? shown
                : _cat == GameWiki.Starred ? starred
                : shown.Where(e => (e.category ?? "Other") == _cat)
                       .OrderBy(e => e.category == GameWiki.HowTo || e.category == GameWiki.Controls ? 0 : 1)
                       .ThenBy(e => e.category == GameWiki.HowTo || e.category == GameWiki.Controls ? "" : e.title, StringComparer.OrdinalIgnoreCase).ToList();
            foreach (var e in items.Take(400))
            {
                var ent = e; bool sel = ent == _cur;
                var label = searching ? $"{e.title}  <color={Hex(sel ? T.accentInk : T.dim)}>{e.category}</color>" : e.title;
                var b = Btn(_ents, label, () => { _cur = ent; Refresh(); Show(ent); }, sel);
                Height(b, 28);
                var ic = ent.sprite != null ? ent.sprite : GameWiki.Icon(ent.icon);
                if (ic != null)
                {
                    var ii = Img(b.transform, "icon", Color.white); ii.sprite = ic; ii.preserveAspect = true; ii.raycastTarget = false;
                    Place(ii.rectTransform, new Vector2(0, 0.5f), new Vector2(0, 0.5f), new Vector2(5, -10), new Vector2(25, 10));
                    b.GetComponentInChildren<Text>().rectTransform.offsetMin = new Vector2(31, 0);
                }
            }
            if (_cur == null || !items.Contains(_cur)) Show(items.FirstOrDefault());
            else PaintTools();
        }

        void Show(WikiEntry e, bool record = true)
        {
            _cur = e;
            if (e != null && record && (_hi < 0 || _history[_hi] != e))
            {
                if (_hi < _history.Count - 1) _history.RemoveRange(_hi + 1, _history.Count - _hi - 1);
                _history.Add(e); _hi = _history.Count - 1;
                if (_history.Count > 60) { _history.RemoveAt(0); _hi--; }
            }
            PaintTools();
            Clear(_page);
            if (e == null)
            {
                Txt(_page, string.IsNullOrWhiteSpace(_query) ? "Pick a topic on the left, or type in the search box." : $"Nothing matches \"{_query}\". Try a shorter word.", T.bodySize, T.dim);
                return;
            }
            var head = R(_page, "head"); Height(head, 56);
            var hl = head.gameObject.AddComponent<HorizontalLayoutGroup>(); hl.spacing = 12; hl.childControlWidth = hl.childControlHeight = true; hl.childForceExpandWidth = false; hl.childForceExpandHeight = true;
            var ic = e.sprite != null ? e.sprite : GameWiki.Icon(e.icon);
            if (ic != null) { var ii = Img(head, "icon", Color.white); ii.sprite = ic; ii.preserveAspect = true; ii.raycastTarget = false; Height(ii, 52, 52); }
            var tc = R(head, "titles"); var tl = tc.gameObject.AddComponent<VerticalLayoutGroup>(); tl.childControlWidth = tl.childControlHeight = true; tl.childForceExpandHeight = false;
            tc.gameObject.AddComponent<LayoutElement>().flexibleWidth = 1;
            var t = Txt(tc, e.title, T.titleSize - 2, T.ink, TextAnchor.LowerLeft); t.fontStyle = FontStyle.Bold; Height(t, 32);
            var cat = Txt(tc, e.category, T.bodySize - 2, T.accent, TextAnchor.UpperLeft); Height(cat, 20);

            var body = Txt(_page, string.IsNullOrEmpty(e.body) ? "(no text yet)" : e.body, T.bodySize, T.ink, TextAnchor.UpperLeft); body.lineSpacing = 1.1f;
            var links = (e.see ?? Array.Empty<string>()).Select(n => _all.FirstOrDefault(x => string.Equals(x.title, n, StringComparison.OrdinalIgnoreCase))).Where(x => x != null).Take(6).ToList();
            if (links.Count > 0)
            {
                var sa = Txt(_page, "See also", T.bodySize - 1, T.accent); sa.fontStyle = FontStyle.Bold;
                foreach (var target in links)
                {
                    var tg = target;
                    var b = Btn(_page, tg.title + "  <color=" + Hex(T.dim) + ">" + tg.category + "</color>", () => { _cat = tg.category; _query = ""; _field.SetTextWithoutNotify(""); _cur = tg; Refresh(); Show(tg); });
                    Height(b, 28);
                }
            }
            var cat0 = (e.category ?? "").ToLowerInvariant();
            var tags = (e.tags ?? Array.Empty<string>()).Where(x => !string.IsNullOrEmpty(x) && !cat0.Contains(x.ToLowerInvariant())).ToList();
            if (tags.Count > 0) Txt(_page, "Tags: " + string.Join(", ", tags), T.bodySize - 3, T.dim);
            GameWiki.RaisePage(e);
        }

        void PaintTools()
        {
            void Able(Button b, bool on) { b.interactable = on; var t = b.GetComponentInChildren<Text>(); t.color = new Color(T.ink.r, T.ink.g, T.ink.b, on ? 1f : 0.35f); }
            Able(_back, _hi > 0);
            Able(_next, _hi < _history.Count - 1);
            bool on = _cur != null && _stars.Contains(_cur.Key);
            _star.interactable = _cur != null;
            _star.targetGraphic.color = on ? T.accent : T.button;
            var st = _star.GetComponentInChildren<Text>(); st.color = on ? T.accentInk : T.ink; st.text = on ? "Starred" : "Star";
        }

        void Jump(WikiEntry e) { _cat = e.category; _query = ""; _field.SetTextWithoutNotify(""); _cur = e; Refresh(); Show(e, false); }

        void RandomPage()
        {
            var pool = _all.Where(e => e.category != GameWiki.HowTo && e.category != GameWiki.Controls && e != _cur).ToList();
            if (pool.Count == 0) pool = _all;
            if (pool.Count == 0) return;
            var pick = pool[UnityEngine.Random.Range(0, pool.Count)];
            _cat = pick.category; _query = ""; _field.SetTextWithoutNotify(""); _cur = pick; Refresh(); Show(pick);
        }

        void ToggleStar()
        {
            if (_cur == null) return;
            if (!_stars.Remove(_cur.Key)) _stars.Add(_cur.Key);
            PlayerPrefs.SetString(GameWiki.StarKey, string.Join("\n", _stars)); PlayerPrefs.Save();
            var e = _cur; Refresh(); Show(e, false);
        }
    }
}
