# PREMIUM DESIGN SYSTEM (MEGA RELEASE 07)

## Core Tokens (`src/index.css`)
NTrip Pro extends its Tailwind v4 `@theme` palette with semantic CSS custom properties (`--nt-*`) for consistent light/dark hierarchy:

- **Brand Palette:** Blue `#0066FF`, Navy `#10233F`, Teal `#00B8A9`, Orange `#FF681F`, Cloud `#F6F8FC`, Ink `#172B4D`.
- **Spacing Scale:** `--nt-space-1` (`0.25rem`) through `--nt-space-8` (`2rem`).
- **Radii:** `--nt-radius-sm` (`0.5rem`), `--nt-radius-md` (`0.75rem`), `--nt-radius-lg` (`1rem`), `--nt-radius-xl` (`1.25rem`).
- **Elevation:** `--nt-shadow-card`, `--nt-shadow-elevated`, `--nt-shadow-popover` (calibrated for light and `.dark` surfaces).
- **Focus Ring:** `--nt-focus-ring` ensuring accessible keyboard focus contrast.
- **Fluid Typography:** `--nt-text-display`, `--nt-text-heading`, paired with `Be Vietnam Pro`, `Noto Sans SC`, `Noto Sans JP`, and `JetBrains Mono` (`tabular-nums` / `.font-mono-num`).
- **Motion:** `--nt-transition-fast` / `--nt-transition-base`, strictly respecting `@media (prefers-reduced-motion: reduce)`.
