// Command-line flags for built players, e.g. MyGame.exe --capture shot.png --capture-delay 6
using System;
using System.Globalization;

namespace Ignis27.UnityKit
{
    public static class DevArgs
    {
        /// <summary>Replaces the real command line (tests, or the editor). null = use the real one.</summary>
        public static string[] Override;
        static string[] Args => Override ?? Environment.GetCommandLineArgs();

        /// <summary>True if the flag is on the command line.</summary>
        public static bool Has(string flag) => Array.IndexOf(Args, flag) >= 0;

        /// <summary>The word after the flag, or null.</summary>
        public static string Value(string flag)
        {
            var a = Args; int i = Array.IndexOf(a, flag);
            return i >= 0 && i + 1 < a.Length && !a[i + 1].StartsWith("--") ? a[i + 1] : null;
        }

        /// <summary>The number after the flag, or the fallback (dot decimals, whatever the computer's language).</summary>
        public static float Float(string flag, float fallback) =>
            float.TryParse(Value(flag), NumberStyles.Float, CultureInfo.InvariantCulture, out var v) ? v : fallback;

        public static int Int(string flag, int fallback) =>
            int.TryParse(Value(flag), NumberStyles.Integer, CultureInfo.InvariantCulture, out var v) ? v : fallback;
    }
}
