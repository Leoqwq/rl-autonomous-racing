# Reward study: ranked penalties for racing incidents

The objective is to complete the lap as quickly as possible. Collisions already reduce speed in the simulator. This experiment tests whether an explicit penalty hierarchy helps the policy leave the road less often, avoid contact and achieve a faster lap.

The ranked profile deducts 3 points for any off-road frame during a decision, 2.5 for a traffic or roadside collision, and zero otherwise. A decision with both receives the larger cost. The original profile deducts 0.04 per off-road frame, 0.8 per traffic collision frame and 0.4 per roadside collision frame. Both profiles use the same net progress reward, decision time cost and completion bonus. The ranked profile increases the cost of isolated contacts while capping the charge from repeated contact within one decision.

Both runs start from the Stage 02 seed 22 checkpoint, use training seed 31 and receive 1,048,576 additional interactions each. Settings differ only in the reward profile. Four periodic or final checkpoints and the starting checkpoint are compared on eight validation scenarios, ranked by number of completions and then by summed lap times. The starting checkpoint remains eligible so a training run may finish without producing a better selection. All policies are evaluated on the same 20 fresh test seeds.

```sh
python tools/build_engine.py
node --test stages/02-traffic/traffic.test.cjs
python stages/02-traffic/reward-study/run.py original
python stages/02-traffic/reward-study/run.py ranked-incidents
python stages/02-traffic/reward-study/run.py assess
```

The training commands require new output directories. Run them in a separate checkout to reproduce the archived study. Each run directory holds its configuration, validation logs and selected and final checkpoints. The paired test data are in [held-out.json](held-out.json).

## Results

All checkpoints completed all 20 test laps. The table reports the median valid lap time, mean incident duration per attempt and the median of paired lap-time differences against the incumbent.

| Policy | Median lap (s) | Mean NPC contact steps | Mean off-road (s) | Paired lap-time change (s) |
| --- | ---: | ---: | ---: | ---: |
| Incumbent | 127.633 | 46.35 | 3.223 | 0.000 |
| Original reward, validation selection | 127.058 | 89.25 | 1.966 | +1.475 |
| Original reward, final | 128.083 | 34.95 | 5.869 | +1.183 |
| Ranked penalties, validation selection | 127.633 | 46.35 | 3.223 | 0.000 |
| Ranked penalties, final | 126.483 | 22.75 | 3.747 | -1.650 |

The ranked final checkpoint halved average NPC contact steps relative to the incumbent and improved median paired lap time by 1.650 s. It spent slightly longer off road and every test lap still involved NPC contact. Contact steps measure duration, with repeated frames from a single encounter counted separately.

On validation, the incumbent completed eight laps in 1,023.317 s total. The ranked final completed eight in 1,038.267 s with 594 NPC contact steps versus 126 for the incumbent. The ranked run therefore selected step zero. The browser still demonstrates the incumbent. The test result for the ranked final is exploratory evidence from one training seed and disagrees with validation, so it does not establish a reliable improvement.
