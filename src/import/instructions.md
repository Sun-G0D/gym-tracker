# Convert my workout notes to gym-log JSON

Below these instructions are my gym notes. Convert them to the JSON format described here so my workout app can import them. Reply with only the JSON, in one code block. If it is too long for one reply, split it between sessions and make each reply a complete, valid file.

Copy what the notes say. Where something is missing or unclear, use null and explain the doubt in `uncertain`. Do not guess: I review every uncertain set in the app, but I cannot spot a confident mistake.

## Format

```json
{
  "format": "gym-log",
  "version": 1,
  "unit": "lb",
  "sessions": [
    {
      "id": "upper-d3",
      "label": "D3",
      "order": 3,
      "date": null,
      "type": "upper",
      "note": null,
      "exercises": [
        {
          "name": "Smith bench press",
          "equipment": "smith",
          "setup": null,
          "note": null,
          "sets": [
            {
              "segments": [
                { "platesPerSide": [25, 5], "reps": 3, "toFailure": true, "extraReps": 0, "side": "both" },
                { "platesPerSide": [25], "reps": 3, "toFailure": true, "extraReps": 0, "side": "both" }
              ],
              "note": null,
              "raw": "25x2 5x2 f3 25x2 f3",
              "uncertain": null
            }
          ]
        },
        {
          "name": "Dumbbell curl",
          "equipment": "dumbbell",
          "setup": null,
          "note": null,
          "sets": [
            {
              "segments": [
                { "weight": 15, "reps": 4, "toFailure": true, "extraReps": 3, "side": "right" },
                { "weight": 15, "reps": 5, "toFailure": false, "extraReps": 2, "side": "left" }
              ],
              "note": null,
              "raw": "15 rf4 -3 l5-2",
              "uncertain": null
            }
          ]
        }
      ]
    }
  ]
}
```

## Sessions

- `type` is "upper", "lower" or "custom".
- `id` must be unique and stable: the type plus the label or date, such as "upper-d3" or "lower-2026-03-14". Converting the same notes again must give the same ids, because the app uses them to avoid duplicates.
- `date` is "YYYY-MM-DD" only if the notes give a date. Otherwise null. Never work one out yourself.
- `order` is the position in the notes, counting from 1 within each type.

## Exercises

- `equipment` is "smith", "dumbbell", "cable" or "machine".
- Use one of these names when it is the same exercise, even if my spelling differs:

{{EXERCISES}}

- If none match, use a short clear name of your own and keep it the same throughout.
- `setup` is a machine setting written beside the exercise name, as text: "Tricep @10" has setup "10", and so does "Bench 10".
- If an exercise is listed with no sets, include it with `"sets": []`.

## Sets

- Every line with a weight is one set. `raw` is that line exactly as written.
- `segments` normally has one entry. A drop set, where the weight falls partway through, has one entry per weight, in order.
- For left and right done separately, use one segment per side with `side` "left" and "right". Otherwise `side` is "both".
- **Smith machine:** `platesPerSide` lists the plates on one side only, using 45, 35, 25, 10, 5 and 2.5. If I wrote only a total, use `plateWeightTotal` instead: both sides together, without the bar. Never add bar weight.
- **Everything else:** `weight` is the number I wrote. For dumbbells it is one dumbbell.
- `reps` is the main rep count. Fractions such as 7.5 are fine. Use null if it is missing.
- `toFailure` is true if the set is marked as failure, otherwise false.
- `extraReps` is the number of partial or assisted reps after the main reps, otherwise 0.
- `note` holds any other words on the line, such as "incline".

## My shorthand

| I write | It means |
|---|---|
| `70 f8` | 70 lb, 8 reps to failure |
| `60 x 8` | 60 lb, 8 reps, not marked as failure |
| `f7.5` | 7.5 reps to failure |
| `100 f` | to failure, but I forgot the reps: `reps` null, explain in `uncertain` |
| `25x2 10x2 f9` on a Smith machine | one 25 and one 10 on each side, 9 reps to failure |
| `7.5x2` on a Smith machine | a 5 and a 2.5 on each side |
| `90 f5 85 f1` | drop set: 90 for 5, then 85 for 1 |
| `15x4 10x1 -3` | drop set: 15 for 4, then 10 for 1 plus 3 extra reps |
| `f8 -2` or `f8-2` | 8 reps to failure, then 2 extra partial or assisted reps |
| `15 rf4 -3 l5-2` | right arm 4 to failure plus 3 extra, left arm 5 plus 2 extra |
| `D3` | the third session, used as the label |

Flag a set as uncertain when a number does not fit its neighbours, such as a weight double the usual one, or when a mark is not in this table.

## My notes

