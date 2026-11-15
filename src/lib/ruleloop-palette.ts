export const RULELOOP_PALETTE_COOKIE = "ruleloop-palette";

const LIGHT_PAGE = "#F3F4F6";
const DARK_PAGE = "#0A0B0E";

// themeColor 按系统明暗各给一个值，对应 <head> 中两条带 media 的 theme-color。
export const RULELOOP_PALETTES = {
  system: {
    label: "跟随系统",
    themeColor: { light: LIGHT_PAGE, dark: DARK_PAGE },
    colorScheme: "light dark",
  },
  light: {
    label: "浅色",
    themeColor: { light: LIGHT_PAGE, dark: LIGHT_PAGE },
    colorScheme: "light",
  },
  dark: {
    label: "深色",
    themeColor: { light: DARK_PAGE, dark: DARK_PAGE },
    colorScheme: "dark",
  },
} as const;

export type RuleLoopPalette = keyof typeof RULELOOP_PALETTES;

export const RULELOOP_PALETTE_CHOICES = ["system", "light", "dark"] as const;

export const THEME_COLOR_SCHEMES = ["light", "dark"] as const;

export function themeColorMedia(scheme: (typeof THEME_COLOR_SCHEMES)[number]) {
  return `(prefers-color-scheme: ${scheme})`;
}

export function parseRuleLoopPalette(
  value: string | undefined,
): RuleLoopPalette {
  // stone / indigo 是旧版石白、靛夜保存的值，沿用用户当时的明暗选择。
  if (value === "light" || value === "stone") return "light";
  if (value === "dark" || value === "indigo") return "dark";
  return "system";
}
