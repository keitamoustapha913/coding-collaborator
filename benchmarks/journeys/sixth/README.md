# Chapter House • sixth live benchmark

Deliberator [5c32f59](https://github.com/keitamoustapha913/coding-collaborator/commit/5c32f59) completed seven outcomes and FINAL. The [independent replay](replay.txt) passed both cases missed in run five. Planning required two interventions. The 14m 10s after approval ran without operator input.

| Measure | [First](../README.md) | [Second](../clean/README.md) | [Third](../linked/README.md) | [Fourth](../autonomous/README.md) | [Fifth](../fifth/README.md) | [Sixth](calls.csv) |
|---|---:|---:|---:|---:|---:|---:|
| Reported tokens including cache | ≥1,409,746 | 1,302,238 | 697,355 | 454,284 | 671,275 | 1,073,073 |
| Estimated API equivalent | ≥$8.45 | $7.71 | $4.27 | $3.28 | $4.58 | $7.91 |
| First prompt to completion | 35m 56s | 31m 48s | 21m 53s | 12m 35s | 17m 00s | 28m 16s |
| Active model time, overlaps counted once | 28m 32s | 28m 05s | 17m 09s | 10m 00s | 13m 58s | 24m 26s |
| Priced / attempted calls | 94/95 | 86/87 | 45/45 | 30/30 | 42/42 | 59/59 |
| Discussion through planning tokens | 345,355 | 248,290 | 174,162 | 160,903 | 315,347 | 444,447 |
| Execution tokens | 1,064,391 | 1,053,948 | 523,193 | 293,381 | 355,928 | 628,626 |
| Execution estimate | $5.52 | $5.56 | $2.83 | $1.87 | $1.98 | $3.99 |
| Execution reviewer calls | 19 | 25 | 12 | 11 | 11 | 18 |
| Stops after approval | 6 plus an exception | 3 | 2 | 0 | 0 | 0 |

Compared with run five, tokens rose 59.9%, estimated cost rose about 73% and elapsed time rose 11m 16s. Run four still has the lowest totals and passed the independent replay. The sixth run received additional acceptance criteria up front. These single runs cannot isolate the effect of any one change.

## What took the time

- The [first nine inputs](inputs.txt) matched run five. The reviewer recovered missing files automatically, including the schema. Planning still treated disposable SQLite as user configuration. The operator requested a retry and then explicitly corrected the service assignments and listed relevant sources. Seven planner calls and seven plan reviews consumed 350,894 tokens. All discussion and planning cost an estimated $3.92.
- After approval, the backend baseline and original Atlas journey ran successfully. The original empty-history UI remained unverified before edits. The finished build passed that check separately.
- A supplemental backend script nested Python event loops. The manager redirected the verifier. A TypeScript error required a UI edit. The reviewer asked for additional browser observations, including checking that a second member cannot request an approved book. A verifier initially repeated cancellation instead. Verification of the final browser requirement also revisited the backend setup.
- R-003 reused R-002's browser result with separate verdicts. FINAL ran all three journeys afresh. Execution reviewers consumed 352,773 tokens across 18 calls. The three implementer calls used 33,488. Peak reported context was 28,443 tokens with zero reported compactions.

The next experiments should distinguish runner-provided settings from user setup before plan review and pass relevant existing evidence to reviewers together with the exact missing assertion. Keep all acceptance criteria and independent replay checks.

## Reproduction and limits

Follow the [fixture instructions](../README.md) with --with-regressions for a live run. This run used the original tree 50c3317582f3c59dc39032e6e4252a3445346a32, copied dependencies, a new history and a public loopback preview. The operator played the user and approved workspace writes and local server access, which also enables outbound connections. No product edits or test results were supplied by the operator.

The [call log](calls.csv) uses milliseconds from the first input, recorded to the second. Elapsed time includes conversation and approvals. Usage estimates use Deliberator's configured rates and exclude the operator, fixture preparation and independent replay. They are estimates of API cost, not billing records.

To replay only, apply the [generated patch](feature.patch) to a fresh original fixture. Run the three Chrome commands and extra.py from the fixture instructions, then run `python3 -B "$d/linked/parity.py"` from the generated directory. The independently tested patch matched the final diff byte for byte. Only api/requests.py, ui/api.ts and ui/pages/Mine.tsx changed.
