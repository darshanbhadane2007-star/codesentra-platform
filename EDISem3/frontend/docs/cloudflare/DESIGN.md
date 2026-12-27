---
version: alpha
name: "Cloudflare: Build for the agent era"
description: Welcome to Cloudflare - Powering the next generation of applications
colors:
  primary: "#ff5e1f33"
  color.accent: "#ff5e1f33"
  color.border: "#ff5e1f80"
  color.canvas: "#fff"
  color.text.muted: "#262626b3"
  color.border-2: "#f0f0f080"
  color.surface: "#ffffff1a"
  color.surface-2: oklch(97% 0 0)
  color.shadow: "#0000001a"
typography:
  font.body:
    fontFamily: STK Bureau Sans
    fontSize: 14px
    fontWeight: not observed in runtime samples
rounded:
  radius.md: .375rem
  radius.sm: .25rem
  radius.0-square-reset: 0
  radius.16px: 16px
  radius.5px: 5px
  radius.8px: 8px
  radius.pill: 3.40282e38px
components:
  feature-card:
    backgroundColor: rgb(255,255,255)
    textColor: rgb(38,38,38) heading; oklab 0.7 body
    rounded: 0px
  nav-pill-button:
    backgroundColor: transparent
    textColor: rgb(38,38,38)
    rounded: 999px-equivalent (fully rounded)
  utility-pill-button:
    backgroundColor: transparent over rgb(249,247,246)
    textColor: rgb(38,38,38), 16px weight 500
    rounded: 3.35544e+07px (pill)
  primary-button:
    backgroundColor: rgb(249, 247, 246)
    textColor: rgb(38, 38, 38)
    rounded: 999px
    padding: 0px 0px
    typography: STK Bureau Sans
  secondary-button:
    backgroundColor: rgb(255, 255, 255)
    textColor: rgb(38, 38, 38)
    rounded: 12px
    padding: 8px 16px
    typography: STK Bureau Sans
  cookie-consent-button:
    backgroundColor: var(--ot-bg)
    textColor: var(--ot-accent)
    rounded: var(--ot-radius-btn)
  floating-cookie-launcher:
    backgroundColor: var(--ot-accent)
    textColor: not captured
    rounded: var(--ot-radius-btn)
sectionMap:
  hero-region-earth:
    background: rgb(249,247,246) (inferred from desktop background_colors)
    text: rgb(38,38,38) headline; oklab text at 0.7 alpha for body
    border: Not measured
    media: Full-bleed map or media region (media_area_ratio 1.0 desktop)
    layout: Full-width 823px tall band with inset text at x≈121
  feature-grid-run-everywhere:
    background: rgb(255,255,255) white cards
    text: rgb(38,38,38) headings, 70% opacity body
    border: 1px rgb(240,240,240) dividers between cards
    media: small icon per card (28px)
    layout: Four-column horizontal grid with 32px padding
  header:
    background: rgb(255,255,255) on mobile; rgb(249,247,246) recessed behind desktop header
    text: rgb(38,38,38) primary foreground
    border: 1px solid rgb(240,240,240) on search and contact pill controls
    media: Cloudflare logo SVG at 57x26 px
    layout: Full-width 72px tall desktop bar; 40px to 44px utility controls
  feature-card-grid:
    background: rgb(255,255,255)
    text: rgb(38,38,38) heading 18px weight 500; body oklab 0.7 alpha
    border: 1px left divider rgb(240,240,240) on card 2 and 3
    media: 28x28 icon slot per card
    layout: Three 399px columns with 32px padding per card
  customer-logo-band:
    background: rgb(249,247,246) (inferred)
    text: rgb(38,38,38)
    border: 2px accent underline rgb(255,94,31) on active logo buttons
    media: Logo wordmarks as buttons
    layout: Horizontal strip, 76px row height
  testimonial-quote:
    background: rgb(255,255,255)
    text: rgb(38,38,38)
    border: Not measured
    media: Quote region with pause control
    layout: Full-width inset block about 402px tall
  header-search-and-utilities:
    background: rgb(255,255,255) for the search button; rgb(249,247,246) for the theme pill
    text: rgb(38,38,38)
    border: 1px on the theme pill; none on the search button
    media: none captured
    layout: inline utility buttons with 8px 16px padding
  region-earth-feature-grid:
    background: not captured for the section; some members use rgb(255,255,255)
    text: rgb(38,38,38)
    border: none captured
    media: none (has_media false on all four items)
    layout: four stacked text items with 0 radius and 16px/24px type
  customer-proof-grid-home-customers:
    background: not captured
    text: rgb(38,38,38)
    border: none captured
    media: featured items flagged has_media true; no asset dimensions captured
    layout: featured cards with 16px/24px text
buildTokens:
  layout.card-padding: 32px
  layout.radius-base: 0.25rem
  layout.header-height: 72px
  layout.feature-card-padding: 32px
  layout.section-gap: approx 200px between major bands (inferred from offsets)
  layout.radius-sm: .25rem
  layout.radius-md: .375rem
---

# Cloudflare: Build for the agent era — Style Reference
> warm off-white canvas, restrained orange accent, grid-disciplined sections, quiet editorial type, customer-proof led

**Theme:** light

## Overview

Cloudflare's marketing surface presents infrastructure at planetary scale through deliberately understated design decisions. The warm off-white canvas (`rgb(249,247,246)`) alternates with pure white card fields to establish section rhythm without reaching for color. A single saturated orange — appearing only as `#ff5e1f` at reduced opacity for borders and tinted fills — does the work of an entire accent palette. It never floods a section background; it marks an active state, a focus ring, or a hairline emphasis.

Typography is set entirely in STK Bureau Sans at two runtime-confirmed sizes — 16px for UI and body, 14px for secondary labels — with heading hierarchy implied through weight and spatial dominance rather than a captured display scale. Copy is terse and quantified: headline statements land in four words or fewer, body copy cites specifics, and CTA labels use direct verbs ("Start building", "Contact sales"). Nothing here is decorative.

The layout is long-scroll and media-led on desktop (~5220px full-page), with a globe or network visual anchoring the hero at full bleed, and customer logo wordmarks and testimonials carrying proof further down the page. Whitespace is a structural tool, not a gap to fill.

**Voice:** headlines=Short, declarative, confident platform statements.; body=Factual and quantified, avoiding superlatives.; microcopy=Terse UI labels such as Login, Contact sales, Language.; ctas=Direct action verbs such as Start building and Contact sales.

## Colors

### Color Philosophy
- Surface colors establish the page's atmospheric register before they serve as decorative fills. The two observed surfaces — warm off-white `rgb(249,247,246)` and white `rgb(255,255,255)` — alternate to create section boundaries that require no colored blocks or drop shadows.
- Foreground tokens are role-specific and must not collapse into a single grey: full-strength `rgb(38,38,38)` owns headings and primary labels, while `#262626b3` (70% opacity) handles secondary body copy, keeping the heading hierarchy legible without a size change alone.
### Token Roles
#### Brand & Accent
- **{colors.color.border}** (`#ff5e1f80`): accent tint for focus and emphasis borders. use for focus-within container borders; emphasis borders; accent-tinted text labels at small size; avoid resting-state large fills; body paragraphs.
- **{colors.color.accent}** (`#ff5e1f33`): brand accent primary. use for tinted badge or chip backgrounds; accent-tinted borders on cards; low-opacity icon fills and strokes; avoid solid text fills; large section or page background fills; body copy.
#### Semantic
- **{colors.color.shadow}** (`#0000001a`): ambient shadow color. use for shadow-sm, shadow-md, shadow-lg elevation; card lift; avoid text color; border color.
- **{colors.color.border-2}** (`#f0f0f080`): light divider and stroke at 50% alpha. use for dividers between list items; card outlines; input borders on light surfaces; avoid text; large fills.
#### Text
- **{colors.color.text.muted}** (`#262626b3`): ink for secondary text at 70% opacity. use for secondary body text; list markers; captions and supporting copy; avoid background fills; primary headings in place of full-strength ink.
#### Surface
- **{colors.color.canvas}** (`#fff`): light canvas and surface base. use for page canvas; card and panel surfaces; button and input fills on light sections; avoid accent-tinted overlays without contrast checks.
- **{colors.color.surface-2}** (`oklch(97% 0 0)`): neutral tint for subtle surfaces and inverse text tokens. use for subtle section tints; inverse text on dark surfaces; secondary surface alternation; avoid primary CTA fills; accent-colored emphasis.
- **{colors.color.surface}** (`#ffffff1a`): white hairline overlay for dark surfaces. use for borders on dark or tinted surfaces; subtle overlay fills on dark panels; avoid borders on the white canvas; body text.

## Typography

### Typography Principles

- Typography communicates hierarchy through spatial authority and weight, not through a large declared type scale. STK Bureau Sans is the sole observed runtime family — declare it and enforce it; do not substitute from the broader `@font-face` list on the basis of declaration alone.

- Heading posture, utility label weight, and CTA tone should remain visually distinct even at the same pixel size. A nav label at 16px and a hero headline are differentiated by surrounding whitespace and position, not a separate typeface.

### Font Family

- **STK Bureau Sans**.

- **STK Bureau Sans**.

### Hierarchy

| Token | Size | Weight | Line Height | Letter Spacing | Use |
| --- | --- | --- | --- | --- | --- |
| {typography.font.body} | 16px | not observed in runtime samples |  |  |  |
| {typography.font.body} | 14px | not observed in runtime samples |  |  |  |

### Principles

- **Body and UI default (verbatim samples: 'Search Cloudflare', 'Open menu', 'Light theme')**: use `STK Bureau Sans`; size `16px`; weight `not observed in runtime samples`.

- **Small UI label and secondary text (verbatim sample: 'Your privacy choices')**: use `STK Bureau Sans`; size `14px`; weight `not observed in runtime samples`.

## Layout

### Composition Principles
- The page is a long vertical sequence (~5220px desktop) of full-width bands alternating between media-led hero regions and tighter card-and-text columns. Section rhythm comes from tonal surface shifts — warm off-white to white and back — rather than from decorative separators or colored blocks.
- Major vertical landmarks: the hero runs ~823px tall, the customer logo band ~829px, and feature card rows sit at approximately 210px with 32px internal padding. Section offsets at y≈0, 903, 1155, 1844, 2043, and 2655 describe generous, irregular breathing room between content types — not a fixed 8px grid rhythm.
- Within every section, text is left-aligned. The desktop header clusters navigation in a 480px-wide centered group and right-aligns utility controls (language, search, login, CTA) in a 442px cluster. Cards in the feature grid are uniformly 399px wide, positioned at x=121, 520, and 919, implying ~8% outer gutters and three equal interior columns.
- On desktop the design is media-led and sparse (the globe visual occupies full bleed, text is inset). On mobile it becomes balanced — content stacks to a single column within a 390px viewport with ~22px side insets.
- Name every section explicitly with its surface, text, media, and component roles. Do not wrap the page in a single generic container.
### Rhythm
- The hero at ~823px and the customer band at ~829px are the two dominant vertical masses. Feature card rows and testimonial blocks occupy a middle register (~210px–402px). Section gaps inferred from offset data suggest roughly 200px of vertical separation between major bands — treat this as a target range, not a hard value, until confirmed with computed margins.
- On desktop, density is low and media fills the frame. On mobile, the same content balances text and image in a stacked column. Whitespace is load-bearing: removing it collapses the editorial pacing the layout depends on.
### Implementation Notes
- The desktop viewport is 1440px wide. Hero and card content is inset to roughly x=121–1319px. The mobile viewport sample is 390px; treat it as one data point, not a comprehensive mobile specification.
- Three interior content columns inferred from three equal 399px feature cards at x=121, 520, 919 (medium confidence). Outer gutters approximate 8% of viewport width.
- Text is left-aligned within cards and sections. Header nav is centered; utility controls are right-aligned. Do not center card text.

### Section Treatment Map

| Section | Background | Text | Border | Media | Layout | Treatment |
| --- | --- | --- | --- | --- | --- | --- |
| hero_region_earth | rgb(249,247,246) warm off-white | rgb(38,38,38) primary text, rgba(38,38,38,0.7) body | none observed | Globe/region visual (inferred from region label) | Single large statement with supporting paragraph |  |
| feature_grid_run_everywhere | rgb(255,255,255) white cards | rgb(38,38,38) headings, 70% opacity body | 1px rgb(240,240,240) dividers between cards | small icon per card (28px) | Four-column horizontal grid with 32px padding |  |
| header | rgb(255,255,255) on mobile; rgb(249,247,246) recessed behind desktop header | rgb(38,38,38) primary foreground | 1px solid rgb(240,240,240) on search and contact pill controls | Cloudflare logo SVG at 57x26 px | Full-width 72px tall desktop bar; 40px to 44px utility controls |  |
| hero_region_earth | rgb(249,247,246) (inferred from desktop background_colors) | rgb(38,38,38) headline; oklab text at 0.7 alpha for body | Not measured | Full-bleed map or media region (media_area_ratio 1.0 desktop) | Full-width 823px tall band with inset text at x≈121 |  |
| feature_card_grid | rgb(255,255,255) | rgb(38,38,38) heading 18px weight 500; body oklab 0.7 alpha | 1px left divider rgb(240,240,240) on card 2 and 3 | 28x28 icon slot per card | Three 399px columns with 32px padding per card |  |
| customer_logo_band | rgb(249,247,246) (inferred) | rgb(38,38,38) | 2px accent underline rgb(255,94,31) on active logo buttons | Logo wordmarks as buttons | Horizontal strip, 76px row height |  |
| testimonial_quote | rgb(255,255,255) | rgb(38,38,38) | Not measured | Quote region with pause control | Full-width inset block about 402px tall |  |
| Header search and utilities | rgb(255,255,255) for the search button; rgb(249,247,246) for the theme pill | rgb(38,38,38) | 1px on the theme pill; none on the search button | none captured | inline utility buttons with 8px 16px padding |  |
| Region: Earth feature grid | not captured for the section; some members use rgb(255,255,255) | rgb(38,38,38) | none captured | none (has_media false on all four items) | four stacked text items with 0 radius and 16px/24px type |  |
| Customer proof grid (#home-customers) | not captured | rgb(38,38,38) | none captured | featured items flagged has_media true; no asset dimensions captured | featured cards with 16px/24px text |  |

### Build Notes
- The orange accent (`#ff5e1f` family) is observed only at reduced opacity — as `#ff5e1f33` for tinted fills and `#ff5e1f80` for borders. Use it for active-state underlines (2px, customer logo band), focus-visible rings, and accent-tinted chip backgrounds. Do not use it as a solid section fill.
- Section rhythm relies on alternating between warm off-white (`rgb(249,247,246)`) and white (`rgb(255,255,255)`) surfaces. Hairline borders at `rgb(240,240,240)` at 50% alpha separate cards within a section. No colored blocks or decorative dividers are used.
- Monospace type is declared in `@font-face` (Apercu Mono Pro) but was not observed in any runtime text sample. Reserve it for technical labels only if product requirements demand it; do not introduce it as a default code or data style.
- Use a 72px header bar on desktop. On mobile, collapse to logo plus search and "Open menu" with controls at 40px minimum height.
- Card separation uses 1px `rgb(240,240,240)` left-edge dividers on cards 2 and 3 in a three-column grid. No box-shadow is used for card lift.
- Section gap values (~200px between major bands) are inferred from offset data. Confirm with computed margins before treating them as spec.
- The 768px breakpoint is CSS-sourced. The 390px mobile viewport is a single sample; do not extrapolate additional mobile breakpoints from it.
- The header search button is flat white with a 12px radius and no border. Its quietness is intentional — it defers to the logo and navigation, not to itself.

## Elevation & Depth

- elevation shadow scale: No multi-level elevation shadow system (e.g. sm/md/lg drop shadows) was observed in the extracted CSS. Depth is expressed through surface tonal shifts (warm off-white vs. white) and hairline 1px borders, not through stacked drop shadows. Do not model a sm/md/lg elevation scale.

### Borders

- **{borders.border.5px}** (`.5px`): hairline precision border

- **{borders.border.0-border-width-reset}** (`0`): border removal for screen-reader and override utilities

- **{borders.border.1px}** (`1px`): default hairline border width

- **{borders.border.1px-solid-var-ot-border}** (`1px solid var(--ot-border)`): consent-widget border

- **{borders.border.2px-focus-outline}** (`2px`): focus-visible outline width

- **{borders.border.2px-solid-transparent-forced-colors-outline}** (`2px solid #0000`): forced-colors outline fallback

- **{borders.border.none-outline-border-reset}** (`none`): border and outline suppression on calendar controls

- looping or ambient motion: No infinite keyframe animations or ambient looping motion were observed outside decorative beam/bloom effects. Transitions are short (~0.1s–0.3s) color, background, and border changes. Keep all motion event-driven.

## Shapes

### Border Radius Scale

| Token | Value | Use |
| --- | --- | --- |
| {rounded.radius.0-square-reset} | 0 | square corners on native form controls and explicit rounded-none utilities |
| {rounded.radius.5px} | 5px | small arbitrary corner radius |
| {rounded.radius.8px} | 8px | medium arbitrary corner radius |
| {rounded.radius.16px} | 16px | large container corner radius |
| {rounded.radius.md} | .375rem | medium radius for calendar navigation buttons |
| {rounded.radius.sm} | .25rem | small utility corner radius for compact rounded elements |
| {rounded.radius.pill} | 3.40282e38px | pill or circular radius via rounded-full |

## Components

### Buildable Component Recipes
#### feature_card
- **Component:** feature_grid item
- **Background:** #ffffff
- **Text:** rgb(38,38,38)
- **Border:** 1px solid rgb(240,240,240) (divider only)
- **Radius:** 0px

#### nav_pill_button
- **Component:** header action button
- **Background:** transparent
- **Text:** rgb(38,38,38)
- **Border:** 1px solid rgb(240,240,240)
- **Radius:** 999px-equivalent (fully rounded)

#### utility_pill_button
- **Component:** Contact sales / Login
- **Background:** transparent over rgb(249,247,246)
- **Text:** rgb(38,38,38), 16px weight 500
- **Border:** 1px solid rgb(240,240,240)
- **Radius:** 3.35544e+07px (pill)

#### feature_card
- **Component:** Feature grid card
- **Background:** rgb(255,255,255)
- **Text:** rgb(38,38,38) heading; oklab 0.7 body
- **Border:** 1px rgb(240,240,240) divider on left edge
- **Radius:** 0px

#### primary_button
- **Component:** Primary Button
- **Background:** rgb(249, 247, 246)
- **Text:** rgb(38, 38, 38)
- **Border:** 1px
- **Radius:** 999px
- **Padding:** 0px 0px
- **Typography:** STK Bureau Sans

#### secondary_button
- **Component:** Secondary Button
- **Background:** rgb(255, 255, 255)
- **Text:** rgb(38, 38, 38)
- **Border:** 0px
- **Radius:** 12px
- **Padding:** 8px 16px
- **Typography:** STK Bureau Sans

#### Cookie consent button
- **Component:** button
- **Background:** var(--ot-bg)
- **Text:** var(--ot-accent)
- **Border:** 1px solid var(--ot-border)
- **Radius:** var(--ot-radius-btn)

#### Floating cookie launcher
- **Component:** button
- **Background:** var(--ot-accent)
- **Text:** not captured
- **Border:** none captured
- **Radius:** var(--ot-radius-btn)

### Cookie consent button (OneTrust)
Third-party consent button styled entirely through OneTrust's own variable layer: `var(--ot-bg)` background switching to `var(--ot-accent)` on hover, `var(--ot-accent)` text, `1px solid var(--ot-border)` border, `var(--ot-radius-btn)` corner radius, `8px 16px` padding, `14px` (`.875rem`) size, weight `500`. This component sits inside the consent SDK's scope — its variables must not bleed into product CTAs or be repurposed as site-level accent tokens.

### Floating cookie button
Fixed-position consent launcher using `var(--ot-accent)` as its background fill and `var(--ot-radius-btn)` for its corner radius. It carries the only captured `box-shadow` tied to an interactive control: `0 2px 8px #0000001f`. This isolated shadow is scoped to the consent layer and should not be used to infer a general product elevation pattern.

### Header search trigger button
A flat, unbordered control: white (`rgb(255,255,255)`) background, dark (`rgb(38,38,38)`) text, `12px` corner radius, `8px 16px` padding, `16px` STK Bureau Sans, no border, no shadow. Its legibility relies entirely on surface contrast and label text — it does not announce itself with an outline or ring. This is the only captured corner radius for a rectangular header control, and it differs from the pill-shaped utility buttons alongside it.

### Theme toggle pill
A fully rounded pill (`999px` radius) on warm off-white (`rgb(249,247,246)`), dark text (`rgb(38,38,38)`), `16px` STK Bureau Sans, and a `1px solid rgb(240,240,240)` border. Its pill shape is shared with "Contact sales" and "Login" but not with the flat 12px-radius search button — confirming that the header runs at least two distinct button shapes for utility controls, differentiated by function rather than visual prominence.

### Feature grid text column
Four square-cornered (`radius: 0`) text items in the Region: Earth section — headings such as "Run everywhere", "Run anywhere", "Run at massive scale" — with supporting body copy and no CTA. Members use `16px/24px` STK Bureau Sans at weight `400`, full-strength `rgb(38,38,38)` text, `0 32px` horizontal padding on some members, and white backgrounds where captured. No borders, no icons, no elevation. Featured customer items in the adjacent grid introduce media but retain the same flat, unboxed treatment.

### Photography & Media
- **photography:** role=Supporting proof for customer and region sections; not the primary identity carrier on this page.; aspect=Inferred wide rectangular frames within feature cards (exact ratio not extracted).; crop=Inferred to crop within card bounds without overlaying text.; masking=none observed; frame=Thin 1px light-grey border on adjacent feature cards (inferred).
- **icon:** role=Small functional marker in feature cards; aspect=square; crop=Do not crop; render at 28px; masking=none; frame=none
- **hero_media:** role=full-bleed globe or network visual; aspect=approx 1440:823 (inferred); crop=edge-to-edge, keep focal region inside 1440px width; masking=none observed; frame=no frame; media runs under text
- **customer proof media:** role=supporting logo or portrait beside testimonial text in the customer grid; aspect=not captured; crop=not captured; masking=no border-radius or mask captured on media; frame=featured items sit in the same grid as text cards, with no captured frame styling

## Do's and Don'ts

### Do
- Collapse header to logo plus search and menu controls below 768px, keeping controls at or above 40px height.
- For buttons in the cookie-policy UI, use 14px (.875rem) at weight 500. This is the only explicit weight-to-size pairing observed for interactive text.
- Keep feature grids as four columns with 1px light-grey dividers and 32px card padding, matching the Run everywhere grid.
- Keep keyboard focus visible with a 2px outline on focus-visible interactive elements, and do not remove focus outlines without a replacement indicator.
- Keep reduced-motion support: where motion is used (view transitions, theme transitions), collapse durations to 0s under prefers-reduced-motion.
- Keep the header search control flat: white background, no border, no shadow, with 8px 16px padding.
- Separate surfaces using the two observed tonal values — warm off-white `rgb(249,247,246)` and white `rgb(255,255,255)` — reinforced by `1px rgb(240,240,240)` hairline borders at 50% alpha. The soft ambient shadow `#0000001a` is observed only once, on the floating consent launcher.
- Set body and UI-default text at 16px in STK Bureau Sans, and step down to 14px for secondary labels such as the footer privacy-choices link. These are the two sizes confirmed at runtime.
### Don't
- Do not add box-shadow, border, or background to the Region: Earth feature text items; the captured members use radius 0 and no elevation.
- Do not add decorative or looping motion where none was observed; observed transitions are short (about .1s to .3s) color, background, and border changes plus reduced-motion overrides.
- Do not add rounded corners to feature cards or content blocks; the grid is square-cornered and only navigation pills are fully rounded.
- Do not apply the pill (full-round) radius to rectangular cards or content panels; it is observed only for circular or pill-shaped controls and scrollbar thumbs.
- Do not introduce a second display or mono family into UI or body text on the basis of the declared @font-face list alone. FT Kunst Grotesk and Apercu Mono Pro are declared, but no runtime text sample uses them.
- Do not introduce elevation shadows or large blurred drop shadows; the observed depth model relies on hairline rings (0 0 0 1px) and a single subtle 1px/2px shadow rather than layered elevation.
- Do not invent hover, focus, or disabled styles for header buttons; only the OneTrust hover (background switching to --ot-accent) was captured at runtime.
- Do not reuse OneTrust consent variables (--ot-accent, --ot-bg, --ot-border) for product CTAs; they are scoped to the consent SDK and carry no meaning in the product design language.
- Do not set body copy at full-black opacity; secondary body text sits at ~70% foreground (`#262626b3`) so that full-strength headings retain their hierarchy without a size increase.
- Do not set body copy or paragraph text in the orange accent hue. The `#ff5e1f` family appears only as a 2px active-state underline on the customer logo band and as low-opacity tinted fills — never as readable text color at paragraph scale.

## Responsive Behavior

### Breakpoints

| Name | Width | Key Changes |
| --- | --- | --- |
| desktop | min-width:48rem (768px) and above, per CSS @media evidence | Header nav cluster centered at 480px width with utility controls right-aligned in a 442px cluster; Feature cards laid out as three columns of ~399px each with 1px divider borders on left edges of cards 2 and 3 |
| mobile | max-width:767px (inferred from CSS media queries; exact runtime viewport 390px) | Header collapses to logo plus search and Open menu buttons at 40px height; Feature content stacks into single column; logo and partner strip becomes multi-row list |

## Iteration Guide

1. Start from the evidenced tokens and component names before inventing variants.
2. Add new variants as separate component entries when evidence or product requirements justify them.
3. Keep inferred guidance marked as an extension, not an observed fact.

## Known Gaps

- elevation shadow scale: No multi-level elevation shadow system (e.g. sm/md/lg drop shadows) was observed in the extracted CSS, so depth should not be modeled as a stacked elevation scale.
- Heading sizes above 16px: No runtime sample exists for display, headline, or title sizes. The hierarchy cannot be reconstructed beyond two UI sizes.
- looping or ambient motion: No infinite keyframe animations or ambient looping motion were observed outside decorative beam/bloom effects, so motion should remain event-driven.
- Runtime weight and letter-spacing for body text: Weight and letter-spacing for the sampled 16px and 14px text were not captured. Do not infer them from the cookie-policy UI.
- solid chromatic brand fills at section or page scale: The orange accent is not observed as a solid large background; it appears as alpha tints. Solid orange fills should not be introduced as a default pattern.
- sticky or fixed secondary navigation: No secondary sticky bar observed in captured layout regions
- generic_language: Shadows and motion tokens are not represented in the DesignDocFragment token schema; their findings are carried in claims and guidance_rules instead of tokens.shadows or tokens.motion.
- extraction_artifact: Browser samples cover only two sizes in one family. Typography tokens are limited to 16px and 14px. Heading and display tokens are omitted rather than invented.
- extraction_artifact: Feature grid headings for the Shopify quote are truncated to a fragment, and the same quote repeats across five items.
- extraction_artifact: Overlay blockers were partially dismissed during capture; some regions may reflect obscured layouts.
- extraction_artifact: Overlay cleanup warnings indicate blocker layers covered up to 87% of the viewport; some layout measurements may reflect post-dismissal state.
- extraction_artifact: Several entries classified as 'shadow' are actually CSS filter effects (blur, brightness, invert, hue-rotate) and were excluded from depth analysis; shadow claims rely only on box-shadow declarations.

## Agent Prompt Guide

Quick Color Reference:
- primary action: `#ff5e1f33`
- border: `#ff5e1f80`
- background: `#fff`
- muted text: `#262626b3`

Quick Typography Reference:
- body: STK Bureau Sans, 16px, not observed in runtime samples

Implementation Rules:
- Collapse header to logo plus search and menu controls below 768px, keeping controls at or above 40px height.
- For buttons in the cookie-policy UI, use 14px (.875rem) at weight 500. This is the only explicit weight-to-size pairing observed for interactive text.
- Keep feature grids as four columns with 1px light-grey dividers and 32px card padding, matching the Run everywhere grid.
- Keep keyboard focus visible with a 2px outline on focus-visible interactive elements, and do not remove focus outlines without a replacement indicator.
- Keep reduced-motion support: where motion is used (view transitions, theme transitions), collapse durations to 0s under prefers-reduced-motion.
- Keep the header search control flat: white background, no border, no shadow, with 8px 16px padding.

Example Component Prompts:
1. Create a hero_region_earth section for Cloudflare: Build for the agent era using the documented background, text color, layout, and media treatment. Keep copy hierarchy faithful to the Overview and avoid unsupported decorative styles.
2. Create a feature_card component using its exact background, text, radius, padding, typography, state, and motion guidance. Include focus-visible behavior.
3. Create a media block that uses photography as Supporting proof for customer and region sections; not the primary identity carrier on this page.; preserve crop, framing, aspect ratio, and forbidden substitutions.

## Similar Brands

- Aesop - reference for restrained retail/editorial pacing, not a source to copy.
- Le Labo - reference for monochrome product restraint and terse commerce language.
- COS - reference for quiet, image-led minimalism and disciplined neutral surfaces.

## Quick Start

### CSS Custom Properties

```css
:root {
  --color-accent: #ff5e1f33;
  --color-border: #ff5e1f80;
  --color-canvas: #fff;
  --color-text-muted: #262626b3;
  --color-border-2: #f0f0f080;
  --color-surface: #ffffff1a;
  --color-surface-2: oklch(97% 0 0);
  --color-shadow: #0000001a;
  --radius-md: .375rem;
  --radius-sm: .25rem;
  --radius-0-square-reset: 0;
  --radius-16px: 16px;
  --radius-5px: 5px;
  --radius-8px: 8px;
  --radius-pill: 3.40282e38px;
  --layout-card-padding: 32px;
  --layout-radius-base: 0.25rem;
  --layout-header-height: 72px;
  --layout-feature-card-padding: 32px;
  --layout-section-gap: approx 200px between major bands;
  --layout-radius-sm: .25rem;
  --layout-radius-md: .375rem;
  --font-body: "STK Bureau Sans";
}
```

### Tailwind v4

```css
@theme {
  --color-accent: #ff5e1f33;
  --color-border: #ff5e1f80;
  --color-canvas: #fff;
  --color-text-muted: #262626b3;
  --color-border-2: #f0f0f080;
  --color-surface: #ffffff1a;
  --color-surface-2: oklch(97% 0 0);
  --color-shadow: #0000001a;
  --radius-md: .375rem;
  --radius-sm: .25rem;
  --radius-0-square-reset: 0;
  --radius-16px: 16px;
  --radius-5px: 5px;
  --radius-8px: 8px;
  --radius-pill: 3.40282e38px;
  --layout-card-padding: 32px;
  --layout-radius-base: 0.25rem;
  --layout-header-height: 72px;
  --layout-feature-card-padding: 32px;
  --layout-section-gap: approx 200px between major bands;
  --layout-radius-sm: .25rem;
  --layout-radius-md: .375rem;
  --font-body: "STK Bureau Sans";
}
```