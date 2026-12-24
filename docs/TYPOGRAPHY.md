# Guardians Typography

**Status:** confirmed typeface direction for Guardians. Anton and Mona Sans are used for headings and reading text. Numbers follow their surrounding typeface.

## Typeface roles

| Role | Typeface | Use |
| --- | --- | --- |
| Titles | Anton | Page titles, event and round titles, and section headings. |
| Controls and key labels | Mona Sans SemiBold (600) | Buttons, action links, tabs, board/format selectors, form labels, menu choices and status controls; sentence case. |
| Navigation | Mona Sans Medium (550) or SemiBold (600) | Sidebar and sign out use 550; other navigation/actions use 600. |
| Supporting text and values | Mona Sans Regular/Medium (400–500) | Body copy, helper text, form values, secondary descriptions. |
| Data labels | Mona Sans | Player/roster names and standings may use 600–750 for readability and meaningful emphasis. |
| Numeric data | Mona Sans | All numbers used as data, including live scores, fixture results, averages, leg counts, rankings, statistics, dates, times, player counts, and financial amounts. |

## Use

- Keep Anton for genuine page, hero, event, round, modal, board-card and section display headings. Do not use it for buttons, tabs, form labels, abbreviations, avatars, selectors or data. Keep the visual scale and spacing of existing titles.
- Use Anton at its regular 400 weight. The design is already visually heavy. Avoid adding a synthetic bold weight.
- Set ordinary controls and key form labels in Mona Sans SemiBold (600), sentence case, using the shared `--weight-control` token. Set the desktop sidebar to `--weight-navigation` (550). Keep primary actions distinguished through fill/contrast rather than changing typeface. The admin overview uses Mona Sans SemiBold (600) in sentence case for form/format/participant/board labels, Calendar, breadcrumb, player and finance actions; keep main headings in Anton. Finance payment and expense buttons use at least 17px text and equal-sized controls.
- Set body text and supporting descriptions in Mona Sans regular for comfortable reading on phones and tablets.
- Keep numbers in titles in Anton. Use proportional Mona Sans for scores, tables and controls. Never override individual digit glyphs with another family.
- Set numeric data to proportional lining figures. Mona Sans tabular figures introduce a slash even when the zero feature is off. The zero must remain open and unslashed. Explicitly disable both `zero` and `tnum` OpenType features; use grid/table alignment for numbers. Scores, visit results, rankings and financial amounts retain their deliberate size and weight hierarchy.
- In React, mark numeric values with `className="numeric-data"`. Numeric and decimal input fields receive the same font automatically. Keep adjacent labels and player names in Mona Sans.
- Keep the title short enough to avoid awkward wrapping on phone screens. Do not apply all caps to every label or paragraph.
- Do not add eyebrow or pill text above titles, or explanatory copy directly below titles. See the [composition preferences](../DESIGN.md#composition-preferences).
- Apply this contract across the entire app: onboarding/auth, home, all club admin sections, fixtures/results/rankings, player dashboard, Watch Live, scorer and practice. Check the actual computed font family, weight, wrapping, and numeric alignment on phone, tablet and desktop before accepting UI changes.


## Suggested CSS roles

```css
:root {
  --font-title: "Anton", Impact, "Arial Narrow", sans-serif;
  --font-body: "Mona Sans Variable", "Segoe UI", Arial, sans-serif;
  --weight-control: 600;
  --weight-navigation: 550;
  --font-number: "Mona Sans Variable", sans-serif;
}

.numeric-data,
input[inputmode="numeric"],
input[inputmode="decimal"] {
  font-family: var(--font-number);
  font-variant-numeric: lining-nums proportional-nums;
  font-feature-settings: "zero" 0, "tnum" 0;
}

h1,
h2,
h3,
.page-title,
.section-title {
  font-family: var(--font-title);
  font-weight: 400;
}

body,
button,
input,
select,
textarea,
.ui-text {
  font-family: var(--font-body);
}

button, label { font-weight: var(--weight-control); }
button, input, select, textarea { text-transform: none; }
```

Load the fonts from their official sources and preserve their licence details when adding the font files to the app. Warm the exact Anton and Mona Sans faces during the intro. The landing page must not reveal before its chosen fonts are settled: reveal through the shared navigation handoff only when the faces are ready, or use one stable fallback for that visit after a bounded wait if loading fails. Never show a stretched fallback heading and swap to Anton mid-reveal.

## Typeface sources

- [Anton on Google Fonts](https://fonts.google.com/specimen/Anton)
- [Mona Sans from GitHub](https://github.com/github/mona-sans)

The Anton comparison showed its standard weight beside a heavier browser-simulated version. Anton is used in its standard weight for Guardians titles.
