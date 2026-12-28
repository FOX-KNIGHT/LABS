# AURIX Pre-Made Content Review Checklist

All pre-made Tier A learning content carries `reviewed: false` until a mentor verifies technical accuracy, safety, and plain-English tone for first-year students in India.

Tick each line once checked, then flip `reviewed` to `true` (or update this log with date and reviewer initials).

## `src/content/hints.ts` (57 hint ladders / 171 hints)
- [ ] Technical accuracy: pin numbers, baud rates, libraries, and sample formulas match each guide.
- [ ] Safety: zero mains-power steps; voltage dividers clearly noted on 5 V sensors (HC-SR04, MQ-2).
- [ ] Pedagogy & tone: nudge -> pointer -> near-answer progression without spoiling step 1; short plain sentences.

## `src/content/quizzes.ts` (19 parts × 4 questions = 76 MCQs)
- [ ] Technical accuracy: `answer` index points to the single correct option; explanations match guide text.
- [ ] Safety: reinforces 3.3 V GPIO limit, RC522 3.3 V rule, LED series resistors, low-voltage relay rules.
- [ ] Distinctness: distractors are plausible and clearly wrong; no trick wording.

## `src/content/simple-guides.ts` (19 plain-English guide rewrites)
- [ ] Accuracy: simplified `what`, `why`, and `how` remain faithful to the technical guide.
- [ ] Everyday comparisons: culturally familiar, clear comparisons for first-year students.
- [ ] Jargon check: no unexplained acronyms; metric units only.

## `src/content/errors.ts` (28 compile / upload / serial error patterns)
- [ ] Regex precision: each pattern catches real Arduino/ESP32 logs without matching unrelated messages.
- [ ] Fixes: steps match ESP32 Arduino Core 3.x and common Windows/macOS/Linux lab setups.
- [ ] Safety: brownout/flash fixes recommend unplugging heavy loads and using multimeter checks.

## `src/content/power-checklist.ts` (8 power-up safety items)
- [ ] Coverage: voltage, common ground, polarity, divider check, LED resistor, USB current limit, no mains, battery safety.
- [ ] Tone: concise, imperative, calm (no fear-mongering or jargon).
- [ ] Trigger rules: matches `src/lib/domain/power-checklist.ts` for relay, battery, LED, and 5 V divider parts.

## `src/content/i18n/hi.ts` (Hindi simple-layer guide translations, `machineAssisted: true`)
- [ ] Language accuracy: Hindi wording reads naturally for first-year students without distorting technical safety meaning.
- [ ] Safety rules: 3.3 V GPIO limit, RC522 3.3 V rule, divider notes, and no-mains rules match English verbatim in intent.
- [ ] Font check: Devanagari conjuncts render clearly across desktop, Android, and iPhone.

## `src/content/i18n/or.ts` (Odia simple-layer guide translations, `machineAssisted: true`)
- [ ] Language accuracy: Odia wording reads naturally for first-year students without distorting technical safety meaning.
- [ ] Safety rules: 3.3 V GPIO limit, RC522 3.3 V rule, divider notes, and no-mains rules match English verbatim in intent.
- [ ] Font check: Odia glyphs and vowel signs render clearly across desktop, Android, and iPhone.
