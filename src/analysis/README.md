# Analysis Module

This module contains the repository analysis components that evaluate different aspects of a GitHub repository.

## Structure

- `/insights`: analyzers for repository strengths and recommendations
  - `insight-rules.ts`: the shared `InsightInputs` type (named metrics) and the rule engine
  - `StrengthsAnalyzer.ts`: positive aspects, as a list of declarative rules
  - `RecommendationsAnalyzer.ts`: improvement suggestions, as a list of declarative rules

## Writing insight rules

Each insight is a rule `{ message, when }` evaluated against `InsightInputs`.
Rules are listed in display order; an array of rules is a tier where only the
first match applies (e.g. "extremely popular" / "highly popular" / "popular").

```ts
[
  { message: '⭐ Extremely popular repository', when: i => i.stars > 5000 },
  { message: '⭐ Good popularity', when: i => i.stars > 100 },
],
```

Rates are strings such as `"72.50"` or `'N/A'` (unknown); use `rateAbove` /
`rateBelow`, which never match an unknown rate.

## Analysis Process

1. `RepositoryAnalyzer` (in `/utils`) fetches data from GitHub — GraphQL with a
   token, REST otherwise — into a normalized `RepositorySnapshot`
2. `analysis-builders.ts` derives metrics, score inputs and insight inputs
3. `ScoreCalculator` scores five categories; categories without data are left out
4. The insight analyzers produce strengths and recommendations
