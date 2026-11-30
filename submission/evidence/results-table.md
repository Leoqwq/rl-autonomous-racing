# Final results table

Same 60 held-out traffic layouts for all drivers (seeds 6,300,001–6,300,060). Fixed circuit, 48 NPCs, standing start, and a 240 s timeout. The first traffic or roadside contact ends the attempt.

| Driver | Clean finishes | Attempts with contact | Attempts off road | Median clean lap (s) | Fastest clean lap (s) |
| --- | ---: | ---: | ---: | ---: | ---: |
| Imitation policy | 0/60 | 60 | 11 | — | — |
| Rule controller | 33/60 | 27 | 43 | 116.283 | 115.633 |
| Rule controller + guard | 60/60 | 0 | 0 | 118.492 | 116.017 |
| Imitation policy + guard | 60/60 | 0 | 0 | 117.217 | 115.733 |
| Imitation steering + acceleration + guard | 60/60 | 0 | 0 | 116.192 | 114.717 |

Clean completion requires zero contacts. Off-road attempts are also reported because road departure and contact are separate conditions. Lap times summarize successful clean laps only.

The selected configuration was faster on **52/60** paired layouts than standard guarded imitation, with a **0.858 s** median paired improvement. Its median was **1.925 s** above the 114.267 s empty-track lower bound. The rule controller’s median covers 33 clean laps and should not be read as a speed comparison across all 60.

The validation split (6,200,001–6,200,012) selected the accelerated guarded variant before evaluation. The guard itself achieved 60/60 with both rule and learned proposals. This table reports performance on one circuit and density. The guard uses full simulator state.

Source: [raw paired evaluations](../../stages/02-traffic/clean-driving/evaluation.json)

Source SHA-256: `db8ae114aea0cc12925b255438e8b5ee32502d098a137b04d5a8e26b5bbbbf95`
