# Design System: Mineral Almanac

Sadhana is designed as a calm astronomical almanac read before dawn in a dim room, with a warm archival-paper light mode for daytime use. Every token is defined in `app/globals.css` using OKLCH for perceptual lightness parity.

## Surfaces & Ink

| Token | Dark (`:root`) | Light (`[data-theme="light"]`) | Usage |
| --- | --- | --- | --- |
| `--surface-0` | `oklch(0.155 0.008 255)` | `oklch(0.98 0.005 85)` | Page canvas |
| `--surface-1` | `oklch(0.192 0.009 255)` | `oklch(0.996 0.002 85)` | Cards, sidebar, header |
| `--surface-2` | `oklch(0.232 0.01 255)` | `oklch(0.952 0.006 85)` | Inputs, secondary buttons, nested wells |
| `--surface-3` | `oklch(0.278 0.011 255)` | `oklch(0.918 0.008 85)` | Hover states on raised controls |
| `--line` | `oklch(0.295 0.01 255)` | `oklch(0.88 0.008 85)` | Hairline borders and dividers |
| `--line-strong` | `oklch(0.395 0.012 255)` | `oklch(0.78 0.01 85)` | Interactive border emphasis |
| `--text-1` | `oklch(0.935 0.006 85)` | `oklch(0.215 0.012 255)` | Headings, primary values |
| `--text-2` | `oklch(0.76 0.008 255)` | `oklch(0.42 0.011 255)` | Body copy, labels |
| `--text-3` | `oklch(0.59 0.009 255)` | `oklch(0.55 0.01 255)` | Metadata, hints, captions |

## Dosha Accents

`[data-dosha]` re-points `--accent` automatically without changing layout or saturation balance. Colour is never the sole carrier of meaning: every period, badge, and rule pairs colour with explicit text.

| Dosha | Dark | Light | Character |
| --- | --- | --- | --- |
| `--vata` | `oklch(0.70 0.095 268)` | `oklch(0.47 0.11 268)` | Muted slate-indigo (pre-dawn default) |
| `--kapha` | `oklch(0.72 0.085 162)` | `oklch(0.45 0.095 162)` | Muted sage-eucalyptus |
| `--pitta` | `oklch(0.77 0.105 70)` | `oklch(0.52 0.115 66)` | Muted warm ochre-sand |

Always pair solid `bg-accent` fills with `text-accent-contrast` rather than hardcoded white or black so WCAG contrast holds across all three doshas in both dark and light modes.

## Semantic Status & Evidence Tiers

- `--ok` / `--tier-strong`: sage green (`oklch(0.73 0.105 152)` dark, `oklch(0.46 0.115 152)` light)
- `--info` / `--tier-moderate`: muted sky-slate (`oklch(0.73 0.085 236)` dark, `oklch(0.47 0.10 238)` light)
- `--warn` / `--tier-weak`: muted amber (`oklch(0.78 0.105 78)` dark, `oklch(0.52 0.115 74)` light)
- `--danger`: muted clay-rose (`oklch(0.69 0.135 24)` dark, `oklch(0.50 0.15 24)` light)
- `--tier-traditional`: muted plum-stone (`oklch(0.72 0.065 305)` dark, `oklch(0.48 0.08 305)` light)

## Typography & Utilities

- Primary sans: `Geist` (`--font-geist-sans`) with optical legibility features (`cv02`, `cv03`, `cv04`, `cv11`).
- Monospace: `Geist Mono` (`--font-geist-mono`).
- Apply `.nums` (`font-variant-numeric: tabular-nums`) on all clocks, durations, heart rates, reaction times, percentages, and table figures.
- Shared primitives: `Card`, `CardHeader`, `Stat`, `StatGrid`, `Badge`, `Dot`, `Button`, `ButtonLink`, `Field`, `CheckboxField`, `ChoiceGroup`, plus `@utility card`, `@utility field`, `@utility btn`, and `@utility btn-accent`.
- Use `--shadow-card` for grounded cards and `--shadow-popover` for overlays (FAB, Quick Log modal). Avoid heavy drop shadows, neon glows, decorative gradients, or emojis.
