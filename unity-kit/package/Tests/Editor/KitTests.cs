using System.Linq;
using NUnit.Framework;
using UnityEngine;
using UnityEngine.TestTools;
using UnityEngine.UI;

namespace Ignis27.UnityKit.Tests
{
    public class LineCodeTests
    {
        [TearDown] public void Reset() => LineCodes.Enabled = true;

        // the same vectors are checked in tests/unity-kit.test.mjs, so the game and the Wiki Book Editor agree
        [TestCase("TLD", "Hello there.", "TLD-2EF55")]
        [TestCase("Q", "Find the lighthouse keeper", "Q-16857")]
        [TestCase("NPC", "  Café au lait?  ", "NPC-8FB62")]
        public void FingerprintsMatchTheReference(string prefix, string text, string code) => Assert.AreEqual(code, LineCodes.Hash(prefix, text));

        [Test] public void EmptyTextHasNoCode() { Assert.AreEqual("", LineCodes.Hash("A", "")); Assert.AreEqual("", LineCodes.Hash("A", "   ")); Assert.AreEqual("", LineCodes.Tag("")); }

        [Test] public void SceneCodes()
        {
            Assert.AreEqual("harbour-night-L3", LineCodes.Line("harbour_night", 3));
            Assert.AreEqual("intro-A2", LineCodes.After("intro", 2));
            Assert.AreEqual("intro-C1", LineCodes.Choice("intro", 1));
            Assert.AreEqual("intro-C1.2", LineCodes.Reply("intro", 1, 2));
        }

        [Test] public void TagsCanBeSwitchedOff()
        {
            StringAssert.Contains("TLD-2EF55", LineCodes.TagText("TLD", "Hello there."));
            LineCodes.Enabled = false;
            Assert.AreEqual("", LineCodes.TagText("TLD", "Hello there."));
        }
    }

    public class DevArgsTests
    {
        [TearDown] public void Reset() => DevArgs.Override = null;

        [Test] public void ReadsFlagsAndValues()
        {
            DevArgs.Override = new[] { "Game.exe", "--capture", "out/shot.png", "--capture-delay", "2.5", "--capture-hide-buttons", "--frames", "12" };
            Assert.IsTrue(DevArgs.Has("--capture-hide-buttons"));
            Assert.IsFalse(DevArgs.Has("--nope"));
            Assert.AreEqual("out/shot.png", DevArgs.Value("--capture"));
            Assert.AreEqual(2.5f, DevArgs.Float("--capture-delay", 4f));
            Assert.AreEqual(12, DevArgs.Int("--frames", 0));
            Assert.AreEqual(4f, DevArgs.Float("--missing", 4f));
            Assert.IsNull(DevArgs.Value("--capture-hide-buttons"), "a flag followed by another flag has no value");
        }
    }

    static class Shop
    {
        public sealed class Item { public string name; public string description; public int price; }
        public static readonly Item[] Goods =
        {
            new Item { name = "Lantern oil", description = "Keeps a lantern lit through one night." },
            new Item { name = "Rope", description = "Thirty feet of good hemp rope." },
            new Item { name = "Tea tin", description = "Smoky black tea from the hill farms." },
        };
        public static readonly string[] Towns = { "Oak Hollow", "Rill Ford", "Marrow End" };
        public static readonly (string id, string name, string blurb)[] Plants =
        {
            ("fern", "Fern", "Likes shade and damp corners."), ("moss", "Moss", "Grows on anything that sits still."), ("reed", "Reed", "Sways at the edge of the pond."),
        };
        public static int[] NotReadOnly = { 1, 2, 3 };
    }

    public class WikiTests
    {
        [SetUp] public void Fresh() => GameWiki.ResetAll();
        [TearDown] public void Clean() { GameWiki.Close(); GameWiki.ResetAll(); PlayerPrefs.DeleteKey(GameWiki.StarKey); }

        [Test] public void BuiltInPagesComeFirstAndControlsLast()
        {
            GameWiki.About = "Grow a garden on a floating island.";
            GameWiki.AddHowTo("Watering", "Water every morning.");
            GameWiki.AddControl("Moving", "WASD", "Walk");
            GameWiki.AddControl("Moving", "Shift", "Run");
            GameWiki.Add("Creatures", "Mossback", "Slow, friendly, loves rain.", (string)null, "rain");
            GameWiki.Add("Areas", "Old Pier", "Where the boats used to come in.");
            GameWiki.Order.Add("Creatures");
            var all = GameWiki.All();
            CollectionAssert.AreEqual(new[] { GameWiki.HowTo, "Creatures", "Areas", GameWiki.Controls }, GameWiki.Categories(all));
            var moving = all.Single(e => e.category == GameWiki.Controls);
            StringAssert.Contains("<b>Shift</b>   Run", moving.body);
            Assert.AreEqual("About this game", all[0].title);
        }

        [Test] public void RuntimePagesWinOverTheBookAndDuplicatesAreDropped()
        {
            var book = GameWiki.LoadBookJson("{\"title\":\"Field Guide\",\"order\":[\"Birds\"],\"entries\":[" +
                "{\"category\":\"Birds\",\"title\":\"Heron\",\"body\":\"From the book.\",\"tags\":[\"water\"]}," +
                "{\"category\":\"Birds\",\"title\":\"Wren\",\"body\":\"Small and loud.\",\"see\":[\"Heron\"]}]}");
            Assert.AreEqual("Field Guide", book.title);
            GameWiki.Add("Birds", "Heron", "From the game.");
            GameWiki.AddSource(() => new[] { new WikiEntry("Birds", "Wren", "From a source.") });
            var all = GameWiki.All();
            Assert.AreEqual(2, all.Count);
            Assert.AreEqual("From the game.", all.Single(e => e.title == "Heron").body);
            Assert.AreEqual("Small and loud.", all.Single(e => e.title == "Wren").body);
            CollectionAssert.Contains(GameWiki.Order, "Birds");
        }

        [Test] public void AFailingSourceDoesNotBreakTheWiki()
        {
            GameWiki.Add("A", "One", "x");
            GameWiki.AddSource(() => throw new System.InvalidOperationException("boom"));
            LogAssert.Expect(LogType.Warning, "[Wiki] a page source failed: boom");
            Assert.AreEqual(1, GameWiki.All().Count);
        }

        [Test] public void SearchRanksTitlesThenTagsThenText()
        {
            GameWiki.Add("Creatures", "Rain frog", "Sings before storms.");
            GameWiki.Add("Creatures", "Mossback", "Slow, friendly.", (string)null, "rain");
            GameWiki.Add("Places", "Pond", "Fills up when it rains.");
            GameWiki.Add("Places", "Hill", "Dry all year.");
            var hits = GameWiki.Search(GameWiki.All(), "rain");
            CollectionAssert.AreEqual(new[] { "Rain frog", "Mossback", "Pond" }, hits.Select(h => h.title));
            Assert.AreEqual(1, GameWiki.Search(GameWiki.All(), "rain sings").Count, "every word must match");
            Assert.AreEqual(4, GameWiki.Search(GameWiki.All(), "  ").Count);
        }

        [TestCase("Map  M", "Map")]
        [TestCase("Guide  F1", "Guide")]
        [TestCase("<b>Mossback</b> (3)", "Mossback")]
        [TestCase("TAV-2EF55 Hello there", "Hello there")]
        [TestCase("Coins: 120", "Coins")]
        [TestCase("Lantern oil\nKeeps a lantern lit", "Lantern oil")]
        public void CleansOnScreenText(string raw, string clean) => Assert.AreEqual(clean, GameWiki.Clean(raw));

        [Test] public void FindsThePageForAButton()
        {
            GameWiki.Add("Shop", "Lantern oil", "x");
            GameWiki.Add("Shop", "Lantern", "y");
            Assert.AreEqual("Lantern", GameWiki.Find("<b>Lantern</b>  L").title);
            Assert.AreEqual("Lantern oil", GameWiki.Find("Buy lantern oil (2)").title);
            Assert.IsNull(GameWiki.Find("Telescope"));
        }

        [Test] public void DataTablesBecomePages()
        {
            GameWiki.AddTables(typeof(Shop));
            var all = GameWiki.All();
            Assert.AreEqual(3, all.Count(e => e.category == "Goods"));
            Assert.AreEqual("Thirty feet of good hemp rope.", all.Single(e => e.title == "Rope").body);
            Assert.AreEqual("Oak Hollow, Rill Ford, Marrow End.", all.Single(e => e.category == "Lists" && e.title == "Towns").body);
            Assert.AreEqual("Likes shade and damp corners.", all.Single(e => e.title == "Fern").body);
            Assert.IsFalse(all.Any(e => e.title == "Not Read Only"));
        }

        [Test] public void TheWindowOpensFindsAPageAndClosesCleanly()
        {
            int opened = 0, closed = 0; WikiEntry shown = null;
            GameWiki.Opened += () => opened++; GameWiki.Closed += () => closed++; GameWiki.PageShown += e => shown = e;
            GameWiki.Add("Creatures", "Mossback", "Slow, friendly, loves rain.", (string)null, "rain");
            GameWiki.Add("Places", "Pond", "Fills up when it rains.", (string)null);
            GameWiki.Lookup("Pond  P");
            Assert.IsTrue(GameWiki.IsOpen);
            Assert.AreEqual("Pond", shown?.title);
            var win = Object.FindAnyObjectByType<Canvas>();
            Assert.IsNotNull(win);
            var texts = win.GetComponentsInChildren<Text>().Select(t => t.text).ToList();
            Assert.IsTrue(texts.Contains("Fills up when it rains."), string.Join(" | ", texts));
            Assert.IsTrue(texts.Any(t => t.StartsWith("Places")));
            var back = win.GetComponentsInChildren<Button>().Single(b => b.GetComponentInChildren<Text>() != null && b.GetComponentInChildren<Text>().text == "Back");
            Assert.IsFalse(back.interactable, "opening straight onto a page starts a fresh history");
            GameWiki.Close();
            Assert.IsFalse(GameWiki.IsOpen);
            Assert.IsNull(Object.FindAnyObjectByType<Canvas>());
            Assert.AreEqual(1, opened); Assert.AreEqual(1, closed);
        }

        [Test] public void OwnWikiTakesOver()
        {
            int called = 0; GameWiki.OwnWiki = () => called++;
            GameWiki.Open(); GameWiki.Lookup("Anything");
            Assert.AreEqual(2, called);
            Assert.IsFalse(GameWiki.IsOpen);
        }

        // the Wiki Book Editor's sample book, saved by the editor itself (tests/unity-kit.test.mjs keeps the two identical
        // and checks the same search results on the JavaScript side)
        [Test] public void BookFromTheEditorLoadsInUnity()
        {
            var json = System.IO.File.ReadAllText("Packages/com.ignis27.unity-kit/Tests/Editor/Fixtures/field-guide.json");
            var book = GameWiki.LoadBookJson(json);
            Assert.AreEqual("Field Guide", book.title);
            Assert.AreEqual("Everything on the island", book.intro);
            var all = GameWiki.All();
            Assert.AreEqual(8, all.Count);
            CollectionAssert.AreEqual(new[] { GameWiki.HowTo, "Creatures", "Places", "Items" }, GameWiki.Categories(all));
            CollectionAssert.AreEqual(new[] { "Pond" }, all.Single(e => e.title == "Mossback").see);
            Assert.AreEqual("Icons/mossback", all.Single(e => e.title == "Mossback").icon);
            CollectionAssert.AreEqual(new[] { "Rain frog", "Mossback", "Pond" }, GameWiki.Search(all, "rain").Select(e => e.title));
            CollectionAssert.AreEqual(new[] { "Old Pier", "Your first day" }, GameWiki.Search(all, "pier").Select(e => e.title));
            CollectionAssert.AreEqual(new[] { "Lantern moth", "Lantern oil" }, GameWiki.Search(all, "lantern night").Select(e => e.title));
        }

        [Test] public void DumpListsEveryPage()
        {
            GameWiki.Add("Creatures", "Mossback", "<b>Slow</b>");
            var lines = GameWiki.DumpText().Split('\n');
            Assert.AreEqual("category\ttitle\tchars\ticon", lines[0]);
            Assert.AreEqual("Creatures\tMossback\t4\t", lines[1]);
        }
    }

    public class AudioTests
    {
        [TearDown] public void Clean() => GameAudio.Shutdown();

        [Test] public void MissingClipsWarnOnceAndStaySilent()
        {
            GameAudio.Root = "NoSuchFolder";
            LogAssert.Expect(LogType.Warning, "[GameAudio] no clip at Resources/NoSuchFolder/door");
            GameAudio.Play("door");
            GameAudio.Play("door");   // no second warning
            LogAssert.NoUnexpectedReceived();
            GameAudio.Root = "Audio";
        }

        [Test] public void LoopsCrossfadeAndStop()
        {
            var a = AudioClip.Create("bed_a", 4410, 1, 44100, false);
            var b = AudioClip.Create("bed_b", 4410, 1, 44100, false);
            GameAudio.Register("bed_a", a); GameAudio.Register("bed_b", b);
            GameAudio.Loop(0, "bed_a", 0.5f);
            Assert.AreEqual("bed_a", GameAudio.Playing(0));
            GameAudio.Loop(0, "bed_b", 0.5f);
            Assert.AreEqual("bed_b", GameAudio.Playing(0));
            GameAudio.Loop(0, null, 0);
            Assert.IsNull(GameAudio.Playing(0));
            LogAssert.Expect(LogType.Warning, "[GameAudio] channel must be 0..2");
            GameAudio.Loop(5, "bed_a", 1);
        }
    }
}
