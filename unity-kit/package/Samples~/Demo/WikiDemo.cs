// Put this on any GameObject in an empty scene and press Play. F1 opens the wiki; a click plays on every page turn
// (add a clip at Resources/Audio/click to hear it). Line codes show before each line of the little conversation.
using Ignis27.UnityKit;
using UnityEngine;

public class WikiDemo : MonoBehaviour
{
    static readonly (string speaker, string line)[] Talk =
    {
        ("Keeper", "The lamp has not gone out in forty years."),
        ("You", "Then why does it flicker?"),
        ("Keeper", "Because someone down in the bay is answering it."),
    };

    public static readonly (string name, string description)[] Boats =
    {
        ("Gull", "A two-seat rowing boat. Slow, but it never tips."),
        ("Marigold", "The ferry. Runs at dawn and dusk."),
        ("Night Heron", "Nobody knows whose it is. It moors at the old pier."),
    };

    void Start()
    {
        GameWiki.About = "A short demo of Ignis Unity Kit: a wiki, sound and line codes.";
        GameWiki.Intro = "Everything in the bay";
        GameWiki.AddControl("Wiki", "F1", "Open or close the wiki");
        GameWiki.AddControl("Wiki", "Esc", "Close the top window");
        GameWiki.Add("People", "The Keeper", "Has looked after the lighthouse for forty years.\n\nKnows every boat by its lights.", (string)null, "lighthouse");
        GameWiki.Add(new WikiEntry("Places", "Old Pier", "Where the boats used to come in.", "pier", "boats") { see = new[] { "Night Heron" } });
        GameWiki.AddTables(typeof(WikiDemo));                       // the Boats table becomes three pages
        GameWiki.CategoryNames["Boats"] = "Boats in the bay";
        GameWiki.PageShown += _ => GameAudio.Play("click", 0.4f);

        foreach (var (speaker, line) in Talk)
            Debug.Log(LineCodes.TagText("DEMO", line) + speaker + ": " + line);
    }

    void Update()
    {
        if (F1()) GameWiki.Toggle();
    }

    static bool F1()
    {
#if ENABLE_INPUT_SYSTEM
        return UnityEngine.InputSystem.Keyboard.current?.f1Key.wasPressedThisFrame == true;
#elif ENABLE_LEGACY_INPUT_MANAGER
        return Input.GetKeyDown(KeyCode.F1);
#else
        return false;
#endif
    }
}
