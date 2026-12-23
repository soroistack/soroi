// Returned by get_design_guide. Fixed text: Slides runs no model of its own.
export const DESIGN_GUIDE = `# How to write a Soroi Slides deck

Slides does the layout. You choose a kind for each slide and write its words and numbers. Fonts, sizes, spacing, colours, charts and motion come from the app, so never describe positions or styling.

## The story first
- Write the headlines of all slides before anything else. Read only the headlines: they must tell the whole story.
- One message per slide. If a slide needs "and", split it.
- Headlines are claims, not topics. "Repeat bookings doubled after SMS reminders", not "Bookings".
- Start with a cover. End with a close slide. Put backup material after it as appendix slides.
- Aim for one slide per minute of talk. 8 to 15 slides fits most talks.

## Kinds
- cover: title, subtitle, byline, date.
- section: a divider before a new part. Use it only for decks over 12 slides.
- statement: one sentence the audience should remember. Under 20 words.
- point: a claim with a short body (under 45 words) or up to 4 bullets of under 16 words. Optional picture on the right.
- numbers: 1 to 3 big numbers with a label and an optional change ("+12% on 2025").
- chart: one chart with one message. See Charts.
- compare: two sides, e.g. now and next, option A and B. Set highlight to the side you recommend.
- table: up to 6 rows and 5 columns. Set highlightRow to the row that matters.
- timeline: 2 to 6 steps with when, label and detail. Set current to where you are now.
- quote: a short real quote with the person's name and role.
- image: one picture, full bleed, with an optional title and caption. Use https links the person gave you or pictures they uploaded. Never invent image links.
- close: how the talk ends, see The ending.

## Charts
- Pick the type by the question: bar to compare a few things, hbar for long labels or rankings, line for change over time, slope for before and after, stacked for parts of a total over time, donut only for 2 or 3 parts of one whole.
- At most 6 bars (8 for hbar) and 4 lines. Bars always start at zero; negative values need a line chart.
- Set highlight to the one bar (label) or line (series name) the headline is about. The rest turns grey.
- Write the takeaway in the title and one short annotation at the highlighted value.
- Use prefix and suffix for units ("€", "%", " s"). Give exact values from the data; never round them to look tidy.
- Always give the source.

## The ending
- decision: the ask in the title, the reasoning in one sentence, optionally one key number (budget, date).
- next: 2 to 5 steps, each with what, who and when (a real date).
- summary: up to 4 points to remember.
- Add a contact line. Never end on "Thank you" or "Questions?".

## Words
- Plain words. No filler like leverage, seamless, robust, unlock, empower, journey, landscape.
- No emoji, no exclamation marks, no long dashes, no numbering in front of bullets or steps.
- Sentence case. Use real names, places and exact numbers.
- Put what you would say out loud into notes, not on the slide.

## Motion
- Slides crossfade. Text that stays the same between two slides glides to its new place, so repeat a headline on the next slide to carry a thought forward.
- Set build on a slide to show its bullets, numbers, steps or chart lines one click at a time. Use it for at most a few slides.

## Look
- One deck look: theme light or dark and one accent (blue, teal, green, amber, red, graphite). Dark suits stage talks, light suits documents and calls.

The tools check every slide. A check that would break the layout refuses the write and says why; other checks come back as advice. Fix both.`;
