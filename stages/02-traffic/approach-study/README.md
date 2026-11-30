# Traffic feasibility and pre-contact reward shaping

This study asks whether clean laps are feasible with 48 moving vehicles and whether immediate feedback for closing on a nearby vehicle helps PPO. The strict environment ends at the first traffic or roadside contact and times out after 240 simulated seconds.

## Methods

**Rule controller.** A deterministic controller uses the same 23 observations and nine actions as PPO. It forecasts 2.4 seconds ahead with constant NPC speed and lateral offset. It compares seven lateral targets and seven speed targets, penalizes predicted overlap, then applies steering correction and an accelerator, coast or brake command. The forecast approximates the game. The actual lap is always scored by the unmodified strict simulator. The controller has no extra observations or access to future NPC states.

**PPO ablation.** Both runs start from the same Stage 02 model and use seed 51, 2,097,152 interactions and the same training settings. The new reward profile adds a cost based on the closest predicted contact risk among observed NPCs. A vehicle contributes only when longitudinal separation is within the forward sensing region or one segment behind, the player is faster, and lateral separation is below 0.45 road units. The cost is twice the maximum across visible vehicles of squared urgency times a lateral overlap proxy. Urgency rises from zero at a two-second time-to-contact to one at imminent contact, using a 200-unit segment margin. The normal progress reward, collision termination and incident costs remain in force. The risk proxy uses only the next observation, at the existing decision frequency.

Checkpoint selection uses 12 validation layouts, ranked by clean completions, progress before failure and time of clean laps. The policies and rules then drive the same 30 evaluation layouts used in the earlier zero-collision study. This reused evaluation set makes comparisons directly paired. The experiment includes one matched PPO seed and should be treated as exploratory.

## Reproduce

Run from the project root using the existing Python environment and a new output directory for training (for example, in a fresh checkout).

```sh
python tools/build_engine.py
node stages/02-traffic/approach-study/rule-controller.cjs validation
node stages/02-traffic/approach-study/rule-controller.cjs evaluation
python stages/02-traffic/zero-collision/run.py train --seed 51 --risk
python stages/02-traffic/approach-study/assess.py
```

The assessment also needs the archived collision-only seed 51 checkpoint. Raw rule-controller attempts and paired comparison data are stored as JSON. The new PPO training configuration, validation logs and checkpoints are under `../zero-collision/runs/seed51-risk/`.

## Results

| Policy | Clean laps | Median clean lap | Mean progress per attempt | Traffic / roadside failures |
| --- | ---: | ---: | ---: | ---: |
| Rule controller | 17/30 | 116.400 s | 72.4% | 13 / 0 |
| PPO, collision-only | 0/30 | — | 14.7% | 29 / 1 |
| PPO, pre-contact cost | 0/30 | — | 17.7% | 30 / 0 |

The rule controller completed 7/12 validation laps. Its 17 clean evaluation laps establish that clean completion is achievable under the current observations, actions and physics. Thirteen evaluation attempts still failed at vehicle contact.

The original PPO run selected its 262,144-step checkpoint with zero clean validation laps. With pre-contact cost, the 524,288-step checkpoint completed one validation lap in 114.967 s. The final checkpoint regressed to zero clean validation laps. The selected shaped policy did not reproduce clean completion on the 30 evaluation layouts. It improved mean course progress by 3.1 percentage points before rounding and reached 89.2% in its longest attempt.

In the last second before NPC contact, collision-only PPO chose accelerator 289 times, coast once and brake zero times across its 29 contact attempts. Shaped PPO chose accelerator 290 times, coast 10 times and brake zero times across 30 attempts. Training with this risk proxy did not establish reliable braking behavior. The results support testing explicit demonstrations or curriculum-based training with the rule controller as a baseline. All policies used the same strict evaluation rules. See [paired data](comparison.json).
