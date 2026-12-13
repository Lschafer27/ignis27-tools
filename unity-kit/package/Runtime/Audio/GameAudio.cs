// Sound for a whole game from a few calls: a pool of one-shots plus three looping channels that crossfade
// (for example 0 = ambience bed, 1 = room or crowd, 2 = alarm layer). Clips load by name from Resources/<Root>/,
// so a game can name a sound before its file exists: a missing clip warns once and is otherwise silent.
//
//   GameAudio.Root = "Audio";                 // Resources/Audio/...
//   GameAudio.Play("door_open");              // one-shot
//   GameAudio.PlayOne("step", 4);             // one of step_0..step_3, with a little pitch spread
//   GameAudio.Loop(0, "forest_day", 0.6f);    // crossfades from whatever channel 0 was playing
//   GameAudio.Loop(0, null, 0);               // fade channel 0 out
//   GameVolume.Sfx = 0.5f;                    // from your options screen (saved on this device)
using System.Collections.Generic;
using UnityEngine;

namespace Ignis27.UnityKit
{
    /// <summary>The two volume sliders GameAudio follows, 0..1, saved in PlayerPrefs.</summary>
    public static class GameVolume
    {
        public static float Sfx { get => PlayerPrefs.GetFloat("ignis.kit.sfx", 0.8f); set { PlayerPrefs.SetFloat("ignis.kit.sfx", Mathf.Clamp01(value)); PlayerPrefs.Save(); } }
        public static float Ambience { get => PlayerPrefs.GetFloat("ignis.kit.ambience", 0.7f); set { PlayerPrefs.SetFloat("ignis.kit.ambience", Mathf.Clamp01(value)); PlayerPrefs.Save(); } }
    }

    public sealed class GameAudio : MonoBehaviour
    {
        /// <summary>The Resources folder that holds the clips.</summary>
        public static string Root = "Audio";
        /// <summary>How fast loops fade, in volume per second (1.4 = a full fade in about 0.7 s).</summary>
        public static float FadeSpeed = 1.4f;
        public const int Channels = 3;
        const int PoolSize = 16;

        static GameAudio _i;
        readonly Dictionary<string, AudioClip> _clips = new Dictionary<string, AudioClip>();
        readonly HashSet<string> _warned = new HashSet<string>();
        readonly List<AudioSource> _pool = new List<AudioSource>();
        int _next;
        readonly AudioSource[,] _ch = new AudioSource[Channels, 2];
        readonly int[] _cur = new int[Channels];
        readonly float[] _target = new float[Channels];
        float _sfx, _amb; int _volFrame = -1;

        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.SubsystemRegistration)]
        static void ResetStatics() { _i = null; Root = "Audio"; FadeSpeed = 1.4f; }

        static GameAudio I
        {
            get
            {
                if (_i != null) return _i;
                var go = new GameObject("GameAudio") { hideFlags = HideFlags.HideInHierarchy };
                if (Application.isPlaying) DontDestroyOnLoad(go);
                _i = go.AddComponent<GameAudio>();
                for (int k = 0; k < PoolSize; k++) { var a = go.AddComponent<AudioSource>(); a.playOnAwake = false; _i._pool.Add(a); }
                for (int c = 0; c < Channels; c++)
                    for (int k = 0; k < 2; k++) { var a = go.AddComponent<AudioSource>(); a.loop = true; a.volume = 0; a.playOnAwake = false; _i._ch[c, k] = a; }
                return _i;
            }
        }

        /// <summary>Hand over a clip directly (generated, from an asset bundle...) instead of loading it from Resources.</summary>
        public static void Register(string name, AudioClip clip) { if (!string.IsNullOrEmpty(name)) I._clips[name] = clip; }

        AudioClip Clip(string n)
        {
            if (string.IsNullOrEmpty(n)) return null;
            if (_clips.TryGetValue(n, out var c)) return c;
            c = Resources.Load<AudioClip>(Root + "/" + n);
            if (c == null && _warned.Add(n)) Debug.LogWarning($"[GameAudio] no clip at Resources/{Root}/{n}");
            return _clips[n] = c;
        }

        void ReadVolumes() { if (_volFrame == Time.frameCount) return; _volFrame = Time.frameCount; _sfx = GameVolume.Sfx; _amb = GameVolume.Ambience; }

        /// <summary>A one-shot. vol is a fraction of the Sfx slider.</summary>
        public static void Play(string name, float vol = 0.8f, float pitch = 1f)
        {
            var i = I; var c = i.Clip(name); if (c == null) return;
            i.ReadVolumes();
            var s = i._pool[i._next = (i._next + 1) % i._pool.Count];
            s.clip = c; s.pitch = pitch; s.volume = Mathf.Clamp01(vol) * i._sfx; s.Play();
        }

        /// <summary>One of "prefix_0".."prefix_{count-1}" at random, with a little pitch spread (footsteps, coins, hits).</summary>
        public static void PlayOne(string prefix, int count, float vol = 0.6f, float spread = 0.08f)
        {
            if (count <= 0) return;
            Play(prefix + "_" + Random.Range(0, count), vol, 1f + Random.Range(-spread, spread));
        }

        /// <summary>Start, or crossfade to, a looping clip on a channel (0..2). null fades the channel out.
        /// vol is a fraction of the Ambience slider. Asking for the clip that is already playing only changes its volume.</summary>
        public static void Loop(int channel, string name, float vol)
        {
            if (channel < 0 || channel >= Channels) { Debug.LogWarning("[GameAudio] channel must be 0.." + (Channels - 1)); return; }
            var i = I; var c = name == null ? null : i.Clip(name);
            int k = i._cur[channel]; var cur = i._ch[channel, k];
            i._target[channel] = c == null ? 0 : Mathf.Clamp01(vol);
            if (c == null || (cur.clip == c && cur.isPlaying)) return;
            int nk = 1 - k; var nxt = i._ch[channel, nk];
            nxt.clip = c; nxt.volume = 0; nxt.Play(); i._cur[channel] = nk;
        }

        /// <summary>Change a playing loop's volume (fades).</summary>
        public static void LoopVolume(int channel, float vol) { if (channel >= 0 && channel < Channels) I._target[channel] = Mathf.Clamp01(vol); }
        /// <summary>Fade every loop out.</summary>
        public static void StopLoops() { for (int c = 0; c < Channels; c++) I._target[c] = 0; }
        /// <summary>The clip playing (or fading in) on a channel, or null.</summary>
        public static string Playing(int channel)
        {
            if (channel < 0 || channel >= Channels) return null;
            var s = I._ch[channel, I._cur[channel]];
            return s.clip != null && I._target[channel] > 0 ? s.clip.name : null;
        }

        /// <summary>Removes the hidden audio object (scene tests, or a full reset).</summary>
        public static void Shutdown()
        {
            if (_i == null) return;
            if (Application.isPlaying) Destroy(_i.gameObject); else DestroyImmediate(_i.gameObject);
            _i = null;
        }

        void Update()
        {
            ReadVolumes();
            float step = Time.unscaledDeltaTime * FadeSpeed;
            for (int c = 0; c < Channels; c++)
                for (int k = 0; k < 2; k++)
                {
                    var s = _ch[c, k]; if (s == null || !s.isPlaying) continue;
                    float want = k == _cur[c] ? _target[c] * _amb : 0f;
                    s.volume = Mathf.MoveTowards(s.volume, want, step);
                    if (want <= 0f && s.volume <= 0.001f) s.Stop();
                }
        }
    }
}
