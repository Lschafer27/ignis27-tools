// Screenshots of a built player without anyone clicking: build tools, store art and visual checks.
//   --capture out.png          save a screenshot after a delay, then quit
//   --capture-delay 6          seconds to wait first (default 4)
//   --capture-hide-buttons     switch off every uGUI Button first (a clean title screen for store or website art)
// Does nothing unless --capture is given, and never in the editor.
using System;
using System.Collections;
using System.IO;
using UnityEngine;

namespace Ignis27.UnityKit
{
    public sealed class DevCapture : MonoBehaviour
    {
        /// <summary>True while a capture run is in progress (games can skip intros or splash screens).</summary>
        public static bool Active { get; private set; }

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetStatics() => Active = false;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        static void Install()
        {
            var path = DevArgs.Value("--capture");
            if (string.IsNullOrEmpty(path) || Application.isEditor) return;
            Active = true;
            // capture runs are usually launched behind another window: without this the player pauses while unfocused
            Application.runInBackground = true;
            var go = new GameObject("DevCapture"); DontDestroyOnLoad(go);
            var dc = go.AddComponent<DevCapture>();
            dc.StartCoroutine(Run(path, DevArgs.Float("--capture-delay", 4f)));
            if (DevArgs.Has("--capture-hide-buttons")) dc.StartCoroutine(HideButtons());
        }

        static IEnumerator HideButtons()
        {
            while (true)
            {
                // FindObjectsOfTypeAll behaves the same on every Unity version this package supports
                foreach (var b in Resources.FindObjectsOfTypeAll<UnityEngine.UI.Button>())
                    if (b.gameObject.scene.IsValid() && b.gameObject.activeInHierarchy) b.gameObject.SetActive(false);
                yield return new WaitForSecondsRealtime(0.2f);
            }
        }

        static IEnumerator Run(string path, float delay)
        {
            yield return new WaitForSecondsRealtime(delay > 0 ? delay : 4f);
            yield return new WaitForEndOfFrame();
            try
            {
                var full = Path.GetFullPath(path);
                Directory.CreateDirectory(Path.GetDirectoryName(full));
                var tex = ScreenCapture.CaptureScreenshotAsTexture();
                File.WriteAllBytes(full, tex.EncodeToPNG());
                Destroy(tex);
                Debug.Log("[DevCapture] saved " + full);
            }
            catch (Exception e) { Debug.LogError("[DevCapture] " + e.Message); }
            yield return null;
            Application.Quit();
        }
    }
}
