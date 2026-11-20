"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { Check, Volume2, VolumeX } from "lucide-react";
import { FOCUS_SOUNDS } from "@/lib/focus-sounds";
import { useFocus } from "@/components/focus-provider";
import { usePathname } from "next/navigation";
import styles from "./home-focus.module.css";

const AudioContext = createContext<{
  selected: string;
  volume: number;
  playing: boolean;
  error: string | null;
  select: (id: string) => void;
  setVolume: (volume: number) => void;
  play: () => Promise<void>;
  stop: () => void;
} | null>(null);

const SETTINGS_KEY = "ruleloop-focus-sound";
let memorySettings: string | undefined;
function subscribeSettings(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== SETTINGS_KEY && event.key !== null) return;
    memorySettings = undefined;
    listener();
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener("ruleloop-sound", listener);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener("ruleloop-sound", listener);
  };
}
function readSettings() {
  if (memorySettings !== undefined) return memorySettings;
  try {
    return localStorage.getItem(SETTINGS_KEY) ?? "";
  } catch {
    return "";
  }
}
function writeSettings(id: string, volume: number) {
  memorySettings = JSON.stringify({ id, volume });
  try {
    localStorage.setItem(SETTINGS_KEY, memorySettings);
  } catch {
    /* Keep this tab usable when storage is unavailable. */
  }
  window.dispatchEvent(new Event("ruleloop-sound"));
}

export function AmbientProvider({ children }: { children: ReactNode }) {
  const { finished } = useFocus();
  const pathname = usePathname();
  const audio = useRef<HTMLAudioElement>(null);
  const stored = useSyncExternalStore(
    subscribeSettings,
    readSettings,
    () => "",
  );
  let selected: string = FOCUS_SOUNDS[0].id;
  let volume = 0.35;
  try {
    const saved = JSON.parse(stored);
    if (FOCUS_SOUNDS.some((sound) => sound.id === saved.id))
      selected = saved.id;
    if (Number.isFinite(saved.volume) && saved.volume >= 0 && saved.volume <= 1)
      volume = saved.volume;
  } catch {}
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const element = audio.current;
    if (!element) return;
    const shouldPlay = !element.paused;
    element.src = `/audio/focus/${selected}.mp3`;
    if (shouldPlay)
      void element.play().catch(() => {
        setPlaying(false);
        setError("请点击试听恢复环境声");
      });
  }, [selected]);

  useEffect(() => {
    if (audio.current) audio.current.volume = volume;
  }, [volume]);

  useEffect(() => {
    if (finished) audio.current?.pause();
  }, [finished]);
  useEffect(() => {
    if (pathname === "/sign-in" || pathname === "/sign-up")
      audio.current?.pause();
  }, [pathname]);

  async function play() {
    setError(null);
    try {
      await audio.current?.play();
    } catch {
      setError("请点击试听恢复环境声");
      setPlaying(false);
    }
  }

  return (
    <AudioContext.Provider
      value={{
        selected,
        volume,
        playing,
        error,
        select: (id) => {
          setError(null);
          writeSettings(id, volume);
        },
        setVolume: (next) => writeSettings(selected, next),
        play,
        stop: () => audio.current?.pause(),
      }}
    >
      <audio
        ref={audio}
        loop
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setError("环境声暂时无法播放，请重试");
        }}
      />
      {children}
    </AudioContext.Provider>
  );
}

export function SoundPanel() {
  const context = useContext(AudioContext);
  const [category, setCategory] = useState("雨声");
  if (!context) return null;
  const { selected, volume, playing, error, select, setVolume, play, stop } =
    context;
  return (
    <section className={styles.sound} aria-label="环境声">
      <div className={styles.sectionHead}>
        <h2>环境声</h2>
        <span className={styles.muted}>本地合成</span>
      </div>
      <div className={styles.tabs} aria-label="环境声分类">
        {["雨声", "大海", "白噪音"].map((name) => (
          <button
            type="button"
            key={name}
            aria-pressed={category === name}
            onClick={() => setCategory(name)}
          >
            {name}
          </button>
        ))}
      </div>
      <div className={styles.soundGrid}>
        {FOCUS_SOUNDS.filter((sound) => sound.category === category).map(
          (sound) => (
            <button
              key={sound.id}
              type="button"
              aria-pressed={selected === sound.id}
              onClick={() => select(sound.id)}
            >
              {sound.name}
              {selected === sound.id && <Check size={15} aria-hidden="true" />}
            </button>
          ),
        )}
      </div>
      <p className={styles.muted}>
        {FOCUS_SOUNDS.find((sound) => sound.id === selected)?.name}
      </p>
      <div className={styles.actions}>
        <button
          type="button"
          className={styles.secondary}
          onClick={() => (playing ? stop() : void play())}
        >
          {playing ? "停止试听" : "试听"}
        </button>
        <button type="button" className={styles.quiet} onClick={stop}>
          <VolumeX size={17} aria-hidden="true" />
          静音
        </button>
      </div>
      <label className={styles.field}>
        <span className="flex items-center gap-2">
          <Volume2 size={16} aria-hidden="true" />
          音量
        </span>
        <input
          aria-label="环境声音量"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={volume}
          onChange={(event) => setVolume(Number(event.target.value))}
        />
      </label>
      {error && (
        <p role="status" className={styles.error}>
          {error}
        </p>
      )}
    </section>
  );
}
