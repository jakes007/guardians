# Guardians Typography

**Status:** confirmed typeface direction for Guardians. Anton and Mona Sans are used for headings and reading text. Numbers follow their surrounding typeface.

## Typeface roles

| Role | Typeface | Use |
| --- | --- | --- |
| Titles | Anton | Page titles, event and round titles, and section headings. |
| Supporting text | Mona Sans | Subtitles, helper text, secondary labels, and short descriptions. |
| Body and interface text | Mona Sans | Paragraphs, player names, fixture labels, buttons, forms, and non-numeric interface copy. |
| Numeric data | Mona Sans | All numbers used as data, including live scores, fixture results, averages, leg counts, rankings, statistics, dates, times, player counts, and financial amounts. |

## Use

- Keep Anton for short titles where its condensed display style creates a clear heading.
- Use Anton at its regular 400 weight. The design is already visually heavy. Avoid adding a synthetic bold weight.
- Set subtitles and key interface labels in Mona Sans at medium or semibold weight when hierarchy needs emphasis. The admin overview uses Mona Sans SemiBold (600) in sentence case for form/format/participant/board labels, Calendar, breadcrumb, player and finance actions; keep main headings in Anton. Finance payment and expense buttons use at least 17px text and equal-sized controls.
- Set body text and supporting descriptions in Mona Sans regular for comfortable reading on phones and tablets.
- Keep numbers in titles in Anton. Use proportional Mona Sans for scores, tables and controls. Never override individual digit glyphs with another family.
- Set numeric data to proportional lining figures. Mona Sans tabular figures introduce a slash even when the zero feature is off. The zero must remain open and unslashed. Explicitly disable the `zero` OpenType feature so a platform or font setting cannot introduce a slash.
- In React, mark numeric values with `className="numeric-data"`. Numeric and decimal input fields receive the same font automatically. Keep adjacent labels and player names in Mona Sans.
- Keep the title short enough to avoid awkward wrapping on phone screens. Do not apply all caps to every label or paragraph.
- Do not add eyebrow or pill text above titles, or explanatory copy directly below titles. See the [composition preferences](../DESIGN.md#composition-preferences).
- Check the actual title and body hierarchy at phone, portrait tablet, and landscape tablet sizes before implementation is accepted.


## Suggested CSS roles

```css
:root {
  --font-title: "Anton", Impact, "Arial Narrow", sans-serif;
  --font-ui: "Mona Sans", system-ui, sans-serif;
  --font-number: "Mona Sans Variable", sans-serif;
}

.numeric-data,
input[inputmode="numeric"],
input[inputmode="decimal"] {
  font-family: inherit;
  font-variant-numeric: lining-nums proportional-nums;
  font-feature-settings: "zero" 0;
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
  font-family: var(--font-ui);
}
```

Load the fonts from their official sources and preserve their licence details when adding the font files to the app.

## Typeface sources

- [Anton on Google Fonts](https://fonts.google.com/specimen/Anton)
- [Mona Sans from GitHub](https://github.com/github/mona-sans)

The Anton comparison showed its standard weight beside a heavier browser-simulated version. Anton is used in its standard weight for Guardians titles.
