---
name: Precision Minimalist
colors:
  surface: '#f8f9fa'
  surface-dim: '#d9dadb'
  surface-bright: '#f8f9fa'
  surface-container-lowest: '#ffffff'
  surface-container-low: '#f3f4f5'
  surface-container: '#edeeef'
  surface-container-high: '#e7e8e9'
  surface-container-highest: '#e1e3e4'
  on-surface: '#191c1d'
  on-surface-variant: '#44474c'
  inverse-surface: '#2e3132'
  inverse-on-surface: '#f0f1f2'
  outline: '#74777d'
  outline-variant: '#c4c6cd'
  surface-tint: '#4f6073'
  primary: '#041627'
  on-primary: '#ffffff'
  primary-container: '#1a2b3c'
  on-primary-container: '#8192a7'
  inverse-primary: '#b7c8de'
  secondary: '#176778'
  on-secondary: '#ffffff'
  secondary-container: '#a5eafe'
  on-secondary-container: '#1e6b7d'
  tertiary: '#260f00'
  on-tertiary: '#ffffff'
  tertiary-container: '#451f00'
  on-tertiary-container: '#db7618'
  error: '#ba1a1a'
  on-error: '#ffffff'
  error-container: '#ffdad6'
  on-error-container: '#93000a'
  primary-fixed: '#d2e4fb'
  primary-fixed-dim: '#b7c8de'
  on-primary-fixed: '#0b1d2d'
  on-primary-fixed-variant: '#38485a'
  secondary-fixed: '#adecff'
  secondary-fixed-dim: '#8cd1e4'
  on-secondary-fixed: '#001f26'
  on-secondary-fixed-variant: '#004e5c'
  tertiary-fixed: '#ffdcc5'
  tertiary-fixed-dim: '#ffb783'
  on-tertiary-fixed: '#301400'
  on-tertiary-fixed-variant: '#713700'
  background: '#f8f9fa'
  on-background: '#191c1d'
  surface-variant: '#e1e3e4'
typography:
  headline-lg:
    fontFamily: Manrope
    fontSize: 32px
    fontWeight: '700'
    lineHeight: '1.2'
  headline-md:
    fontFamily: Manrope
    fontSize: 24px
    fontWeight: '600'
    lineHeight: '1.3'
  headline-sm:
    fontFamily: Manrope
    fontSize: 18px
    fontWeight: '600'
    lineHeight: '1.4'
  body-lg:
    fontFamily: Inter
    fontSize: 16px
    fontWeight: '400'
    lineHeight: '1.6'
  body-md:
    fontFamily: Inter
    fontSize: 14px
    fontWeight: '400'
    lineHeight: '1.5'
  body-sm:
    fontFamily: Inter
    fontSize: 13px
    fontWeight: '400'
    lineHeight: '1.5'
  label-caps:
    fontFamily: Inter
    fontSize: 11px
    fontWeight: '600'
    lineHeight: '1'
    letterSpacing: 0.05em
  data-mono:
    fontFamily: monospace
    fontSize: 14px
    fontWeight: '500'
    lineHeight: '1'
rounded:
  sm: 0.125rem
  DEFAULT: 0.25rem
  md: 0.375rem
  lg: 0.5rem
  xl: 0.75rem
  full: 9999px
spacing:
  unit: 4px
  xs: 4px
  sm: 8px
  md: 16px
  lg: 24px
  xl: 48px
  container-margin: 32px
  gutter: 20px
---

## Brand & Style
The design system for **ThaiOps Insights** is built on the principles of clarity, efficiency, and authoritative calm. It targets operational analysts and stakeholders who require high-density data without the cognitive load often associated with complex dashboards. 

The aesthetic is **Corporate Modern with a Minimalist lean**. It prioritizes extreme legibility and structured hierarchy. By utilizing expansive whitespace and a restrained color palette, the system directs the user's focus exclusively toward data trends and actionable insights. The emotional response is one of reliability and "quiet power"—a tool that feels professional, stable, and meticulously organized.

## Colors
The palette is anchored by **Deep Navy (#1A2B3C)**, used for primary actions, navigation, and core brand elements to establish trust. Background surfaces utilize **Soft White (#FDFDFD)** and **Cool Gray (#F8F9FA)** to create subtle layering without harsh transitions.

**Functional Accents:**
- **Muted Teal (#4A90A2):** Used for positive data trends, secondary buttons, and success states.
- **Soft Orange (#E67E22):** Reserved for warnings, critical data highlights, or interactive focal points that require immediate attention.
- **Semantic Grays:** A range of mid-tone grays (e.g., #6C757D) is used for secondary text and decorative borders to maintain low visual noise.

## Typography
The system employs a dual-font strategy. **Manrope** is used for headlines to provide a modern, slightly geometric character that feels approachable yet professional. **Inter** is the workhorse for all body text, data tables, and UI controls due to its exceptional tall x-height and legibility at small sizes.

For data-heavy tables, use a tabular-nums font feature to ensure numbers align vertically for easier scanning. Use `label-caps` for table headers and section eyebrows to distinguish them from actionable content.

## Layout & Spacing
The layout follows a **12-column fluid grid** system with fixed maximum widths for readability on ultra-wide monitors. A rigorous 4px baseline grid ensures vertical rhythm across all components.

**Layout Principles:**
- **Dynamic Density:** Use `xl` (48px) spacing between major sections and `md` (16px) for internal card padding.
- **Data Spacing:** Tables should prioritize horizontal whitespace over vertical borders. Use generous cell padding (12px - 16px) to allow the eye to track rows without the need for alternating "zebra" stripes.
- **Sidebars:** Use a fixed-width left navigation (240px) to provide a persistent anchor for the user.

## Elevation & Depth
Depth is created through **Tonal Layering** rather than heavy shadows. Surfaces are separated by subtle shifts in background color and thin, low-contrast borders (#E9ECEF).

- **Level 0 (Base):** Soft White (#FDFDFD) for the application background.
- **Level 1 (Cards):** Pure White (#FFFFFF) with a 1px border. No shadow.
- **Level 2 (Dropdowns/Modals):** Pure White with an ultra-diffused, 10% opacity Deep Navy shadow (0px 8px 24px).
- **Interactive States:** Hovering over a card should trigger a subtle shift in border color to the secondary teal, rather than a lift in elevation.

## Shapes
This design system uses a **Soft (4px)** corner radius. This provides a professional, "engineered" look that is less clinical than sharp corners but more serious than highly rounded UI.

- **Base Radius:** 4px for buttons, input fields, and small cards.
- **Container Radius:** 8px (rounded-lg) for large dashboard widgets and primary containers.
- **Pill Shapes:** Reserved exclusively for status indicators (e.g., "Active," "Pending") to differentiate them from interactive buttons.

## Components

### Buttons
- **Primary:** Deep Navy background, White text. 4px radius. 
- **Secondary:** Transparent background, Deep Navy border (1px), Deep Navy text.
- **Ghost:** Teal text, no background or border. Used for tertiary actions in tables.

### Cards & Widgets
- Cards must have a clear title in `headline-sm`. 
- Padding should be uniform (24px) to ensure charts within the cards have room to "breathe."
- Footers in cards should be used for timestamps or "Last Updated" metadata in `body-sm`.

### Data Tables
- Header rows should use a light gray background (#F8F9FA) with `label-caps` text.
- Text alignment: Left-align categorical data; Right-align numerical and currency data.
- Border-bottom only for rows (1px #E9ECEF). No vertical borders.

### Charts
- Use the Secondary Teal and Orange for data series. 
- Avoid heavy grid lines; use "ghost" lines in light gray (#F1F3F5).
- Tooltips should be minimalist, utilizing the Level 2 elevation shadow.

### Input Fields
- Understated borders (1px #CED4DA). 
- Active state: Border changes to Deep Navy with a 2px "glow" of the same color at 10% opacity.