import type { CSSProperties } from "react";
import type { AchievementCompanionTheme } from "@core/settings";

// Provider-panel roles derived from the AC Design System v0.46.0 palettes.
const palettes = {
  "ac-blue": { "ground": "#06111a", "surface": "#071b29", "raised": "#092334", "focused": "#203848", "line": "#163a52", "ink": "#f2f7fb", "ink-soft": "#c5d4df", "ink-quiet": "#93acc0", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-arcade": { "ground": "#100b20", "surface": "#1d1434", "raised": "#30234d", "focused": "#44385f", "line": "#574474", "ink": "#f6f0ff", "ink-soft": "#dcd2ea", "ink-quiet": "#bcaed0", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-aurora": { "ground": "#0c1720", "surface": "#12242b", "raised": "#1b3540", "focused": "#304852", "line": "#31505b", "ink": "#eaf6f5", "ink-soft": "#cadbdb", "ink-quiet": "#aabfc1", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-carbon": { "ground": "#08090b", "surface": "#111316", "raised": "#1b1f23", "focused": "#313538", "line": "#3c4348", "ink": "#f4f6f7", "ink-soft": "#ced5d8", "ink-quiet": "#a8b3b9", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-dune": { "ground": "#f7f0e2", "surface": "#efe2cc", "raised": "#e4d2b5", "focused": "#d2c1a6", "line": "#bfa98b", "ink": "#30271e", "ink-soft": "#4e4236", "ink-quiet": "#5b4e42", "success": "#005653", "warning": "#614900" },
  "ac-ember": { "ground": "#111315", "surface": "#1d2023", "raised": "#2c3032", "focused": "#404344", "line": "#414345", "ink": "#f5f0ea", "ink-soft": "#dad4cd", "ink-quiet": "#b8b1a9", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-galaxy": { "ground": "#080b1c", "surface": "#11182e", "raised": "#1c2443", "focused": "#303956", "line": "#34416b", "ink": "#e8f2ff", "ink-soft": "#ccd7ec", "ink-quiet": "#aab7d4", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-grove": { "ground": "#0b1511", "surface": "#10221a", "raised": "#193327", "focused": "#2f473b", "line": "#35503b", "ink": "#f1f8ee", "ink-soft": "#ceddcf", "ink-quiet": "#a4bba8", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-halloween": { "ground": "#0d0914", "surface": "#1b1125", "raised": "#2a1934", "focused": "#3e2e46", "line": "#583448", "ink": "#f5ede5", "ink-soft": "#dacfd3", "ink-quiet": "#b9aabe", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-neon": { "ground": "#050d18", "surface": "#0b1428", "raised": "#151b36", "focused": "#2b314a", "line": "#323062", "ink": "#f5f9ff", "ink-soft": "#cdd5e6", "ink-quiet": "#9ba8c8", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-onyx": { "ground": "#0d0d0f", "surface": "#1a1a1d", "raised": "#29282b", "focused": "#3d3c3e", "line": "#403a32", "ink": "#f4f0e8", "ink-soft": "#d9d3c8", "ink-quiet": "#b9afa0", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-paper": { "ground": "#15130f", "surface": "#211d17", "raised": "#302a20", "focused": "#443e34", "line": "#514735", "ink": "#faf4e5", "ink-soft": "#ddd3bf", "ink-quiet": "#c1b59d", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-pocket-lcd": { "ground": "#d7e2a5", "surface": "#bacb84", "raised": "#9fb66c", "focused": "#93a965", "line": "#708252", "ink": "#10170f", "ink-soft": "#212c1e", "ink-quiet": "#2e3c28", "success": "#003d3b", "warning": "#453400" },
  "ac-ra-classic": { "ground": "#151515", "surface": "#222222", "raised": "#313131", "focused": "#444444", "line": "#444444", "ink": "#f0f0ef", "ink-soft": "#d7d7d6", "ink-quiet": "#b8b8b8", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-rosewood": { "ground": "#1b1118", "surface": "#2c1b25", "raised": "#3a2532", "focused": "#4e3945", "line": "#644152", "ink": "#fff1f4", "ink-soft": "#e6d1d8", "ink-quiet": "#c7a9b5", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-solarized": { "ground": "#002b36", "surface": "#073642", "raised": "#155164", "focused": "#2b606f", "line": "#586e75", "ink": "#ffffff", "ink-soft": "#e2e6e6", "ink-quiet": "#cbd2d2", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-steam": { "ground": "#171a21", "surface": "#1b2838", "raised": "#2a475e", "focused": "#3d586d", "line": "#3a5368", "ink": "#f5f9fc", "ink-soft": "#d5dfe7", "ink-quiet": "#beccd7", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-terminal": { "ground": "#080d09", "surface": "#111914", "raised": "#1c2a1f", "focused": "#303e33", "line": "#34523a", "ink": "#e4f5e5", "ink-soft": "#c4e0c8", "ink-quiet": "#9dc7a4", "success": "#63e9c1", "warning": "#ffd34d" },
  "ac-velvet": { "ground": "#140b12", "surface": "#21131d", "raised": "#321d2b", "focused": "#47323e", "line": "#563242", "ink": "#fff1e9", "ink-soft": "#e2cdcd", "ink-quiet": "#bea2aa", "success": "#63e9c1", "warning": "#ffd34d" },
} as const satisfies Record<Exclude<AchievementCompanionTheme, "ac-steam-decky">, Record<string, string>>;

const designLoadingPalettes: Partial<Record<keyof typeof palettes, readonly [string, string, string]>> = {
  "ac-blue": ["#2bc3f2", "#25bfff", "#9aabb7"],
  "ac-ember": ["#ff956c", "#ffc05a", "#adaba8"],
  "ac-onyx": ["#d9b66e", "#c0ab87", "#aca79f"],
  "ac-solarized": ["#e1d099", "#aad9d6", "#bcc5c8"],
  "ac-aurora": ["#52e0c4", "#c4b0f6", "#a0b4b7"],
};

export function getDeckyQamProviderPalette(theme: keyof typeof palettes): CSSProperties {
  const palette = palettes[theme];
  const [signal, accent, border] = designLoadingPalettes[theme] ?? [
    "var(--ac-accent, #2bc3f2)", "var(--ac-accent-strong, #25bfff)", palette["ink-quiet"],
  ];
  return {
    ...Object.fromEntries(Object.entries(palette).map(([role, value]) => [`--ac-provider-${role}`, value])),
    "--ac-qam-loading-signal": signal,
    "--ac-qam-loading-accent": accent,
    "--ac-qam-loading-border": border,
  } as CSSProperties;
}
