# Design: AURIX Hardware Workbench

The locked system for AURIX by GDGoC ITER, S'O'A University. Pages and app screens share these tokens, type faces, surface rules, and interactive states.

## System
- Genre: modern-minimal
- Shape of the first page: Workbench (Stage hero)
- App scope shape: Precision 3D Studio split bench + tabular operations console (`shape: app screen`)
- Theme: custom (idea: "Precision light hardware bench with hairline reticles and quiet cobalt controls" · vibe: "precise, hardware-first, legible, restrained")
- Axes: `light/geometric-sans/cool` (`light` only · `modes: light`) · posture: restrained (cobalt accent under 5% viewport area; GDGoC Red/Yellow/Green strictly semantic)

## Tokens
[`src/app/tokens.css`](src/app/tokens.css) is the single source of truth for the light-only palette (anchor hue `258°`).

```css
/* Light only */
:root {
  color-scheme: light;
  --paper: oklch(97.5% 0.005 256);
  --paper-2: oklch(94.6% 0.007 256);
  --paper-3: oklch(91.4% 0.01 256);
  --ink: oklch(18.5% 0.02 260);
  --ink-2: oklch(32% 0.02 260);
  --muted-c: oklch(47% 0.018 258);
  --rule: oklch(88% 0.01 256);
  --rule-2: oklch(62% 0.02 258);
  --accent: oklch(52% 0.21 258);
  --accent-ink: oklch(98.5% 0.004 256);
  --focus: oklch(52% 0.21 258);
  /* Code and terminal wells stay dark by design (two-token swap if owner wants light wells). */
  --code-well: oklch(17.5% 0.018 260);
  --term-fg: oklch(93% 0.008 256);
  --font-display: "Satoshi", "Noto Sans Devanagari", "Kohinoor Devanagari", "Devanagari Sangam MN", "Noto Sans Oriya", "Kohinoor Oriya", "Oriya Sangam MN", "Nirmala UI", ui-sans-serif, system-ui, sans-serif;
  --font-sans: "IBM Plex Sans", "Noto Sans Devanagari", "Kohinoor Devanagari", "Devanagari Sangam MN", "Noto Sans Oriya", "Kohinoor Oriya", "Oriya Sangam MN", "Nirmala UI", ui-sans-serif, system-ui, sans-serif;
  --font-body: "IBM Plex Sans", "Noto Sans Devanagari", "Kohinoor Devanagari", "Devanagari Sangam MN", "Noto Sans Oriya", "Kohinoor Oriya", "Oriya Sangam MN", "Nirmala UI", ui-sans-serif, system-ui, sans-serif;
  --font-outlier: "JetBrains Mono Variable", ui-monospace, Menlo, Consolas, monospace;
}
```

## Type
- Three weights across UI: `400` (prose), `500` (labels, buttons, controls), `700` (display headings).
- All section headings, stats, nav items, chips, and table headers use sentence case in `IBM Plex Sans` or `Satoshi`, untracked.
- `JetBrains Mono` is reserved strictly for ESP32 code blocks, GPIO pin identifiers, serial telemetry, voltages/currents, passcodes, and timestamps.

## Controls
- Primary: solid cobalt (`--color-accent`) with `--color-accent-ink` label, crisp hairline border, zero blurred glow, 44–48px on public/landing, 36–40px with 44px phone hit zones on app screens.
- Secondary / Ghost: `1px` `--color-rule-2` border on `--color-paper-2`, `--color-ink` label.
- States: instant `2px` `--color-focus` ring on `:focus-visible`, `1px` vertical press on `:active`, disabled at `0.5` opacity with `not-allowed` cursor.

## Motion
- Only `transform` and `opacity` (plus crisp color steps on interactive controls).
- Easing tokens `--ease-out`, `--ease-in`, `--ease-in-out`; `--dur-micro` (120ms), `--dur-short` (220ms), `--dur-long` (420ms).
- Progress indicators scale horizontally via `transform: scaleX(...)` (`origin-left`), never `width`.

## Exports
`src/app/tokens.css` (mapped into Tailwind v4 `@theme inline`) and `src/app/base.css` (layered into `@layer base`).
