# DFOS · CALIBRATION

**Weekly projected against actual points: one row per player-week the board scored, aggregated by position and by adjustment.**

All times are Coordinated Universal Time (UTC). Positions: quarterback (QB), running back (RB), wide receiver (WR) and tight end (TE).

| | |
|---|---|
| Generated | 2027-01-01T07:45:53.898Z |
| Weekly board generated | 2026-12-31T12:10:56.677Z |
| Player board generated | 2026-12-31T12:39:36.426Z |
| Actuals source | `https://github.com/nflverse/nflverse-data/releases/download/stats_player/stats_player_week_2026.csv.gz` |
| Actuals generated | 2026-12-31T14:49:21.863Z |
| Weeks covered | 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 |
| Headline weeks (snapshot written before kickoff) | 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16 |
| Weeks written after kickoff (shown apart) | 1, 2 |
| Weeks partial (not graded) | none |
| Projections graded | frozen pre-kickoff snapshots, `src/data/intelligence/weekly_projections/` (E-052) |
| Actual points | `fantasy_points_graded`, scored under the board's own rules (`full_ppr`) |
| Matched pairs | 4596 (headline 3958, written after kickoff 638) |

Emitted by `scripts/build-calibration.js` (E-032, 2026-09-17; E-052, 2026-10-10; scoring and headline change 2026-11-07). `projected` is the week's frozen pre-kickoff snapshot `weekly_value`, graded with the model named in that snapshot's header (weeks 1 to 7: E-004 v1 (pre-2026-10-10), the board generated 2026-09-18; week 8: E-034 v2 (2026-10-10), the board generated 2026-10-27; week 9: E-034 v2 (2026-10-10), the board generated 2026-11-03; week 10: E-034 v2 (2026-10-10), the board generated 2026-11-10; week 11: E-034 v2 (2026-10-10), the board generated 2026-11-17; week 12: E-034 v2 + availability (2026-11-22), the board generated 2026-11-24; week 13: E-034 v2 + availability (2026-11-22), the board generated 2026-12-01; week 14: E-034 v2 + availability (2026-11-22), the board generated 2026-12-08; week 15: E-034 v2 + availability (2026-11-22), the board generated 2026-12-15; week 16: E-034 v2 + availability (2026-11-22), the board generated 2026-12-22; week 17: E-034 v2 + availability (2026-11-22), the board generated 2026-12-29; the first pre-kickoff freeze from E-034 v2 (base + env, no matchup term, floored at 0) is week 8). `actual` is `fantasy_points_graded`: the nflverse box score scored under the rules the projection is built under, with no interception, fumble, two-point or return term. `error` is actual minus projected, so a positive error means the board under-projected. Only complete weeks are graded. The headline tables below use only weeks whose snapshot was written before kickoff.

## Snapshots graded

| Week | Written (UTC) | First kickoff (UTC) | Before kickoff | In headline | Model |
|---|---|---|---|---|---|
| 1 | 2026-09-18T01:36:59.740Z | 2026-09-10T00:20:00.000Z | no (post-kickoff: 16 games) | no, shown apart | E-004 v1 (pre-2026-10-10) |
| 2 | 2026-09-18T01:36:59.740Z | 2026-09-18T00:15:00.000Z | no (post-kickoff: 1 game) | no, shown apart | E-004 v1 (pre-2026-10-10) |
| 3 | 2026-09-18T01:36:59.740Z | 2026-09-25T00:15:00.000Z | yes | yes | E-004 v1 (pre-2026-10-10) |
| 4 | 2026-09-18T01:36:59.740Z | 2026-10-02T00:15:00.000Z | yes | yes | E-004 v1 (pre-2026-10-10) |
| 5 | 2026-09-18T01:36:59.740Z | 2026-10-09T00:15:00.000Z | yes | yes | E-004 v1 (pre-2026-10-10) |
| 6 | 2026-09-18T01:36:59.740Z | 2026-10-16T00:15:00.000Z | yes | yes | E-004 v1 (pre-2026-10-10) |
| 7 | 2026-09-18T01:36:59.740Z | 2026-10-23T00:15:00.000Z | yes | yes | E-004 v1 (pre-2026-10-10) |
| 8 | 2026-10-27T07:36:53.659Z | 2026-10-30T00:15:00.000Z | yes | yes | E-034 v2 (2026-10-10) |
| 9 | 2026-11-03T12:25:36.510Z | 2026-11-06T01:15:00.000Z | yes | yes | E-034 v2 (2026-10-10) |
| 10 | 2026-11-10T18:34:27.716Z | 2026-11-13T01:15:00.000Z | yes | yes | E-034 v2 (2026-10-10) |
| 11 | 2026-11-17T13:54:27.453Z | 2026-11-20T01:15:00.000Z | yes | yes | E-034 v2 (2026-10-10) |
| 12 | 2026-11-24T11:48:26.172Z | 2026-11-26T01:00:00.000Z | yes | yes | E-034 v2 + availability (2026-11-22) |
| 13 | 2026-12-01T11:48:39.159Z | 2026-12-04T01:15:00.000Z | yes | yes | E-034 v2 + availability (2026-11-22) |
| 14 | 2026-12-08T11:48:30.331Z | 2026-12-11T01:15:00.000Z | yes | yes | E-034 v2 + availability (2026-11-22) |
| 15 | 2026-12-15T11:48:37.038Z | 2026-12-18T01:15:00.000Z | yes | yes | E-034 v2 + availability (2026-11-22) |
| 16 | 2026-12-22T12:09:55.835Z | 2026-12-25T01:15:00.000Z | yes | yes | E-034 v2 + availability (2026-11-22) |
| 17 | 2026-12-29T13:09:01.536Z | 2027-01-01T01:15:00.000Z | yes | not graded yet | E-034 v2 + availability (2026-11-22) |

## Headline: weeks 3 to 16

| N | Mean error | Mean absolute error | Root mean square error |
|---|---|---|---|
| 3958 | 0.5 | 4.98 | 6.81 |

**Second line, beside the headline (added 2026-11-22):** every player the snapshot projected, with a player who had no stat line that week counted as 0 points: he did not play (injured, inactive or a healthy scratch) or played and recorded nothing. The headline above counts only player-weeks with a stat line, so it cannot see a projection given to a player who did not play. 3441 of 7399 projected player-weeks had no stat line; most are backups.

| N | Mean error | Mean absolute error | Root mean square error |
|---|---|---|---|
| 7399 | -1.45 | 4.52 | 6.44 |

## By position (headline weeks)

| Pos | N | Mean error | Mean absolute error | Root mean square error |
|---|---|---|---|---|
| QB | 448 | 0.39 | 6.85 | 8.68 |
| RB | 1026 | 0.66 | 5.05 | 7.04 |
| WR | 1596 | 0.81 | 5.02 | 6.81 |
| TE | 888 | -0.2 | 3.87 | 5.29 |

## Written after kickoff: weeks 1 and 2 (not in the headline)

These snapshots were seeded after the week had kicked off, so they are not a fair pre-kickoff test. They stay graded row by row and are kept out of every headline table.

| Pos | N | Mean error | Mean absolute error | Root mean square error |
|---|---|---|---|---|
| All | 638 | 0.29 | 5.34 | 6.99 |
| QB | 72 | 0.92 | 7.21 | 8.75 |
| RB | 158 | -0.18 | 4.91 | 6.56 |
| WR | 270 | 0.43 | 5.64 | 7.25 |
| TE | 138 | 0.23 | 4.27 | 5.79 |

## Per adjustment: fired against not fired (headline weeks)

If an adjustment adds signal, the fired mean error should sit closer to 0 than the not-fired mean error. If both are similar, the adjustment is not moving the needle. If the fired mean error is worse, the adjustment is hurting.

| Adjustment | Fired N | Fired mean error | Fired mean absolute error | Not-fired N | Not-fired mean error | Not-fired mean absolute error |
|---|---|---|---|---|---|---|
| matchup | 1450 | 0.81 | 5.12 | 2508 | 0.32 | 4.9 |
| dome_home | 397 | 0.37 | 4.88 | 3561 | 0.51 | 4.99 |
| short_week | 299 | 1.36 | 5.12 | 3659 | 0.43 | 4.97 |
| bye_return | 305 | -0.66 | 4.67 | 3653 | 0.59 | 5 |
| tz_travel | 264 | 1.12 | 4.84 | 3694 | 0.45 | 4.99 |

**The ±4 matchup cap:** if the fired mean error and mean absolute error are close to the not-fired ones, the cap is not buying signal. If the fired mean absolute error is materially smaller (about 2 points), it is.

## Top 20 misses, headline weeks (largest absolute error)

| Player | Pos | Team | Wk | Opp | Projected | Actual | Error | Rationale |
|---|---|---|---|---|---|---|---|---|
| Chuba Hubbard | RB | CAR | 12 | TB | 8.49 | 44 | +35.51 | base pace, no context adjustments fired |
| DeVonta Smith | WR | PHI | 12 | DAL | 10.87 | 43 | +32.13 | short week (Thu after Sun) -1.00 |
| Chuba Hubbard | RB | CAR | 14 | NO | 8.49 | 39.5 | +31.01 | base pace, no context adjustments fired |
| CeeDee Lamb | WR | DAL | 4 | HOU | 11.44 | 41.3 | +29.86 | HOU allows 25.7 WR fpts/g (median 31.1) -4.00 |
| Joe Milton III | QB | PHI | 12 | DAL | 3.08 | 32.74 | +29.66 | short week (Thu after Sun) -1.00 |
| Tyler Allgeier | RB | ARI | 8 | DAL | 7.24 | 36.1 | +28.86 | base pace, no context adjustments fired |
| Rhamondre Stevenson | RB | NE | 12 | LAC | 13.21 | 42 | +28.79 | coming off bye +0.80 · -3h TZ delta -0.50 |
| Tetairoa McMillan | WR | CAR | 4 | DET | 16.55 | 45.2 | +28.65 | DET allows 35.7 WR fpts/g (median 31.1) +4.00 |
| Justin Jefferson | WR | MIN | 13 | CAR | 12.31 | 40.9 | +28.59 | dome home +0.50 |
| Matthew Golden | WR | GB | 9 | NE | 4.65 | 32.4 | +27.75 | base pace, no context adjustments fired |
| Joe Burrow | QB | CIN | 8 | TEN | 18.06 | 45.48 | +27.42 | base pace, no context adjustments fired |
| Jahmyr Gibbs | RB | DET | 12 | CHI | 21.2 | 48.2 | +27 | short week (Thu after Sun) -1.00 · dome home +0.50 |
| George Pickens | WR | DAL | 10 | SF | 17.05 | 43.5 | +26.45 | base pace, no context adjustments fired |
| Anthony Richardson | QB | IND | 16 | CIN | 0.13 | 26.42 | +26.29 | base pace, no context adjustments fired |
| Samaje Perine | RB | CIN | 16 | IND | 5.46 | 31.6 | +26.14 | base pace, no context adjustments fired |
| Pat Bryant | WR | DEN | 13 | MIA | 5.75 | 31.5 | +25.75 | base pace, no context adjustments fired |
| Chuba Hubbard | RB | CAR | 10 | NO | 8.49 | 34.2 | +25.71 | base pace, no context adjustments fired |
| Anthony Richardson | QB | IND | 14 | PHI | 0.93 | 26.5 | +25.57 | coming off bye +0.80 |
| Kedon Slovis | QB | ARI | 13 | PHI | 0 | 25.36 | +25.36 | base pace, no context adjustments fired · floored at 0 (raw -0.04) |
| Carnell Tate | WR | TEN | 13 | WAS | 5.34 | 30.7 | +25.36 | base pace, no context adjustments fired |

## Note, 2026-11-07: grading moved to the board's own scoring

Until 2026-11-07 `actual` was nflverse's `fantasy_points_ppr`. That column takes 2 points off per interception and per fumble lost and adds 2 per two-point conversion and 6 per special teams touchdown. The projection is built without any of those terms, so the two sides of each row were scored by different rules. From 2026-11-07 `actual` is `fantasy_points_graded`, scored under the board's rules (`full_ppr`), and the headline leaves out weeks 1 and 2, whose snapshots were written after kickoff. Nothing in the projection changed. 228 of 2353 graded rows in weeks 1 to 8 had a different actual that day.

Old is nflverse's points; new is the board's rules. These figures were frozen on 2026-11-07, when the change landed, and later stat corrections from nflverse do not move them. The same figures recomputed from today's rows are in `calibration_2026.json` under `scoring_change_2026_11_07.live_recompute`; today none of them differ from the frozen ones.

| Week | N | Old mean error | New mean error | Old mean absolute error | New mean absolute error | QB old mean error | QB new mean error | In new headline |
|---|---|---|---|---|---|---|---|---|
| 1 | 316 | +0.35 | +0.6 | 5.52 | 5.52 | +0.23 | +1.89 | no |
| 2 | 322 | -0.16 | 0 | 5.22 | 5.16 | -1.08 | 0 | no |
| 3 | 316 | +0.59 | +0.75 | 5.07 | 5.04 | -0.4 | +1.35 | yes |
| 4 | 310 | +0.97 | +1.12 | 5.24 | 5.2 | -1.44 | -0.09 | yes |
| 5 | 296 | +0.53 | +0.71 | 5.37 | 5.37 | +0.33 | +1.36 | yes |
| 6 | 273 | +0.61 | +0.77 | 5.12 | 5.09 | -0.42 | +0.81 | yes |
| 7 | 255 | +0.54 | +0.67 | 4.88 | 4.85 | -0.33 | +0.64 | yes |
| 8 | 265 | +0.14 | +0.33 | 5.05 | 5.01 | -2.32 | -0.99 | yes |

| Headline | Weeks | N | Mean error | Mean absolute error | QB N | QB mean error | QB mean absolute error |
|---|---|---|---|---|---|---|---|
| Old: nflverse points, every week | 1, 2, 3, 4, 5, 6, 7, 8 | 2353 | +0.44 | 5.19 | 256 | -0.69 | 6.82 |
| Board's rules, same weeks | 1, 2, 3, 4, 5, 6, 7, 8 | 2353 | +0.62 | 5.16 | 256 | +0.62 | 6.54 |
| New: board's rules, written before kickoff | 3, 4, 5, 6, 7, 8 | 1715 | +0.74 | 5.1 | 184 | +0.5 | 6.28 |

**The quarterback read flips.** On nflverse's points the board read as over-projecting quarterbacks (mean error -0.69). On the board's own rules it under-projects them (+0.62 over the same weeks, +0.5 in the new headline). The shift is nflverse's interception and fumble penalties, net of its two-point and return points; the projection counts none of them.

---

*Regenerated on every build of `data:calibration`. E-032 (2026-09-17).*
