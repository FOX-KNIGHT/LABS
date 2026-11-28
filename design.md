# Design: AURIX Hardware Workbench

The locked system for AURIX by GDGoC ITER, S'O'A University. Pages and app screens share these tokens, type faces, surface rules, and interactive states.

## System
- Genre: modern-minimal
- Shape of the first page: Workbench (Stage hero)
- App scope shape: Precision 3D Studio split bench + tabular operations console (`shape: app screen`)
- Theme: custom (idea: "Anodized precision hardware bench with hairline reticles and quiet cobalt controls" · vibe: "anodized, precise, hardware-first, legible, restrained")
- Axes: `dark/geometric-sans/cool` (default `dark`, full derived `light` parity · `modes: light+dark`) · posture: restrained (cobalt accent under 5% viewport area; GDGoC Red/Yellow/Green strictly semantic)

## Tokens
[`src/app/tokens.css`](src/app/tokens.css) is the source of truth across light and dark modes (anchor hue `258°`).

```css
/* Dark default */
:root, [data-theme="dark"] {
  --color-paper: oklch(13.5% 0.012 258);
  --color-paper-2: oklch(17.2% 0.014 258);
  --color-paper-3: oklch(21% 0.016 258);
  --color-ink: oklch(94.5% 0.006 256);
  --color-ink-2: oklch(82% 0.012 256);
  --color-muted: oklch(68% 0.016 256);
  --color-rule: oklch(26.5% 0.014 258);
  --color-rule-2: oklch(52% 0.02 258);
  --color-accent: oklch(54% 0.20 258);
  --color-accent-ink: oklch(98.5% 0.004 256);
  --color-focus: oklch(68% 0.18 258);
  --font-display: "Satoshi", ui-sans-serif, system-ui, sans-serif;
  --font-body: "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif;
  --font-outlier: "JetBrains Mono Variable", "JetBrains Mono", ui-monospace, monospace;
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
