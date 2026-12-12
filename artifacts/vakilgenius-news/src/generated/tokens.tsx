/* GENERATED FROM tokens.json -- DO NOT EDIT. Run scripts/build-tokens.mjs. */
// Portable design tokens (colors as hex). Web consumes the theme via
// src/index.css; mobile (Expo) and any other platform import this object so the
// whole product shares one source of truth.
export const tokens = {
  "color": {
    "light": {
      "background": "#ffffff",
      "foreground": "#1a1d23",
      "border": "#e3e6eb",
      "card": "#ffffff",
      "cardForeground": "#1a1d23",
      "popover": "#ffffff",
      "popoverForeground": "#1a1d23",
      "primary": "#173a6b",
      "primaryForeground": "#ffffff",
      "secondary": "#f3f5f8",
      "secondaryForeground": "#1a1d23",
      "muted": "#f5f6f8",
      "mutedForeground": "#5f6673",
      "accent": "#eaf0f8",
      "accentForeground": "#173a6b",
      "destructive": "#b42318",
      "destructiveForeground": "#ffffff",
      "input": "#d4d9e1",
      "ring": "#173a6b",
      "chart1": "#173a6b",
      "chart2": "#3f7cc4",
      "chart3": "#8a6d3b",
      "chart4": "#2f7d5b",
      "chart5": "#8b95a5",
      "sidebar": "#102a4f",
      "sidebarForeground": "#dbe3ee",
      "sidebarBorder": "#1d3a63",
      "sidebarPrimary": "#ffffff",
      "sidebarPrimaryForeground": "#102a4f",
      "sidebarAccent": "#183a68",
      "sidebarAccentForeground": "#ffffff",
      "sidebarRing": "#8fb3e3"
    },
    "dark": {
      "background": "#0f1318",
      "foreground": "#e6e9ee",
      "border": "#262c35",
      "card": "#151a21",
      "cardForeground": "#e6e9ee",
      "popover": "#151a21",
      "popoverForeground": "#e6e9ee",
      "primary": "#8fb3e3",
      "primaryForeground": "#0c1a2e",
      "secondary": "#1c222b",
      "secondaryForeground": "#e6e9ee",
      "muted": "#1a1f27",
      "mutedForeground": "#9aa3b0",
      "accent": "#1b2738",
      "accentForeground": "#cfe0f5",
      "destructive": "#e06a5f",
      "destructiveForeground": "#1a0705",
      "input": "#323a46",
      "ring": "#8fb3e3",
      "chart1": "#8fb3e3",
      "chart2": "#5f9bd8",
      "chart3": "#c7a46a",
      "chart4": "#5fb68e",
      "chart5": "#a3adbb",
      "sidebar": "#0a0e13",
      "sidebarForeground": "#dbe3ee",
      "sidebarBorder": "#1c222b",
      "sidebarPrimary": "#8fb3e3",
      "sidebarPrimaryForeground": "#0c1a2e",
      "sidebarAccent": "#161c24",
      "sidebarAccentForeground": "#ffffff",
      "sidebarRing": "#8fb3e3"
    }
  },
  "fontFamily": {
    "sans": [
      "Public Sans",
      "sans-serif"
    ],
    "serif": [
      "Newsreader",
      "Georgia",
      "serif"
    ],
    "mono": [
      "JetBrains Mono",
      "monospace"
    ]
  },
  "radius": "0.375rem",
  "spacing": "0.25rem"
} as const;

export type Tokens = typeof tokens;
export default tokens;
