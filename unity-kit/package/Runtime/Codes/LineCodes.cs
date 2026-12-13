// Stable short codes for dialogue lines, messages and objectives, shown small before the text, so a playtester can say
// "TAV-2EF55 didn't make sense" and you can find that exact line. Two schemes:
//   Fingerprint   PREFIX-XXXXX   from the line's own text (FNV-1a 32 over UTF-8 of the trimmed text, low 20 bits, hex).
//                                The code only changes when the text changes. The Wiki Book Editor's "Line codes" tab
//                                makes the same codes, so you can look one up from a script without running the game.
//   Scene         SCENE-L3       the 3rd line of a scene; A2 = 2nd line after the choices; C1 = choice 1; C1.2 = its
//                                2nd reply line. Stable while the scene's structure doesn't change.
using System.Text;

namespace Ignis27.UnityKit
{
    public static class LineCodes
    {
        /// <summary>Switch every visible code off (e.g. for release builds or from an options toggle).</summary>
        public static bool Enabled = true;
        /// <summary>Rich-text colour of the code.</summary>
        public static string Color = "#8a8478";
        /// <summary>Rich-text size of the code (uGUI Text / TextMeshPro size units).</summary>
        public static int Size = 10;

        /// <summary>The visible tag to put before a line ("" when codes are off or there is no code).</summary>
        public static string Tag(string code) =>
            Enabled && !string.IsNullOrEmpty(code) ? $"<size={Size}><color={Color}>{code}</color></size>  " : "";

        /// <summary>Fingerprint code: PREFIX-XXXXX from the trimmed text. "" for empty text.</summary>
        public static string Hash(string prefix, string text)
        {
            if (string.IsNullOrEmpty(text) || text.Trim().Length == 0) return "";
            uint h = 2166136261;
            foreach (byte b in Encoding.UTF8.GetBytes(text.Trim())) { h ^= b; h *= 16777619; }
            return prefix + "-" + (h & 0xFFFFF).ToString("X5");
        }

        /// <summary>The tag for a fingerprinted line, ready to prepend: LineCodes.TagText("TAV", line) + line.</summary>
        public static string TagText(string prefix, string text) => Tag(Hash(prefix, text));

        static string Scene(string sceneId) => (sceneId ?? "").Replace('_', '-').Replace(' ', '-');
        /// <summary>The n-th line of a scene, counted from 1: SCENE-L{n}.</summary>
        public static string Line(string sceneId, int n) => $"{Scene(sceneId)}-L{n}";
        /// <summary>The n-th line after the choices: SCENE-A{n}.</summary>
        public static string After(string sceneId, int n) => $"{Scene(sceneId)}-A{n}";
        /// <summary>Choice c itself: SCENE-C{c}.</summary>
        public static string Choice(string sceneId, int c) => $"{Scene(sceneId)}-C{c}";
        /// <summary>The n-th reply line of choice c: SCENE-C{c}.{n}.</summary>
        public static string Reply(string sceneId, int c, int n) => $"{Scene(sceneId)}-C{c}.{n}";
    }
}
