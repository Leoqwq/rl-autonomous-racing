# Zero-collision PPO trial

This experiment tests whether a learned policy can finish the original circuit with 48 moving vehicles and no contact. Contact with a vehicle or a roadside object immediately ends the episode as a failure. A timeout also fails. Off-road driving retains its per-decision penalty and is reported separately. A successful lap must reach one full circuit of net progress before the 240-second limit.

## Method

- Initialize the 23-input policy and critic from the Stage 02 seed 22 checkpoint. Train with a fresh optimizer for each run.
- Use the same road observations, nearby-vehicle slots, discrete actions and physics as Stage 02.
- Retain the progress reward, decision time cost and +10 clean completion bonus. The per-decision incident costs are 3 for leaving the road and 2.5 for contact, with the larger cost taken if both occur. A collision failure also applies a one-time 25-point terminal cost.
- Train on random standing starts and traffic seeds 1 through 1,000,000. Evaluate from a fixed standing start using deterministic policy actions.
- Select on 12 reserved validation scenarios. Rank by clean completions, progress on failed attempts, then time on clean laps. Evaluate the selected checkpoints and the incumbent on 30 separate traffic layouts.

## Reproduce

Run from the project root using the existing Python environment. The training commands require new run directories.

```sh
python tools/build_engine.py
node --test stages/02-traffic/traffic.test.cjs
python stages/02-traffic/zero-collision/run.py train --seed 51
python stages/02-traffic/zero-collision/run.py train --seed 52
python stages/02-traffic/zero-collision/run.py assess --seeds 51 52
```

Full checkpoints, run configuration and validation traces are in `runs/`. The assessment writes per-scenario data and totals to `held-out.json`. The summary counts traffic collisions, roadside collisions and timeouts separately.

## Results

The checkpoint selected on validation is **seed51**. The incumbent uses the same first-contact failure rule in this comparison.

| Policy | Clean laps | Traffic failures | Roadside failures | Timeouts | Mean progress | Best progress | Median clean time |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| incumbent | 0/30 | 28 | 2 | 0 | 16.5% | 85.1% | — |
| seed51 | 0/30 | 29 | 1 | 0 | 14.7% | 69.2% | — |
| seed52 | 0/30 | 30 | 0 | 0 | 20.3% | 79.6% | — |

| Training seed | Interactions | Selected step | Clean validation laps at selection | Mean progress at selection | Mean progress at final |
| --- | ---: | ---: | ---: | ---: | ---: |
| seed51 | 2,097,152 | 262,144 | 0/12 | 22.0% | 19.7% |
| seed52 | 2,097,152 | 2,097,152 | 0/12 | 21.9% | 21.9% |

This trial produced no verified zero-collision model for the 48-vehicle circuit. Progress measures how far a policy drives before failure, so it can improve without yielding a clean lap. The incumbent remains the demo policy.
