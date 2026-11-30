# Clean-lap driving with a learned policy and simulator checks

## Objective and outcome

On the original JavaScript Racer circuit with 48 moving vehicles, the selected driver completed 60 of 60 held-out laps with zero vehicle contacts, roadside contacts or off-road time. The median was 116.192 simulated seconds, 1.925 s above the traffic-free lower bound of 114.267 s. The fastest lap was 114.717 s and the slowest was 124.767 s. These figures describe a fixed circuit, density and simulator, with newly seeded traffic. The learned actor depends on the simulator checks at inference time to achieve this result.

## Training and action selection

1. Run the prior rule controller on 350 demonstration layouts (seeds 6,100,001–6,100,350). Keep the 203 completed clean laps, providing 236,685 observation/action pairs.
2. Initialize the actor from the Stage 02 PPO checkpoint. Train the actor and action head for 32 epochs with weighted cross-entropy. Training action agreement is 86.60%. The resulting checkpoint is evaluated as a policy on complete laps.
3. Run each proposed action through the original game engine as a temporary simulation. Test one six-frame action followed by braking while steering toward the road center. Accept the action when the simulation can stop, finish or reach the time limit without contact or leaving the road. Restore the exact player, traffic, and episode state after each preview.
4. If a proposal fails, try deterministic alternatives, including the first move of the previously verified stopping strategy. At each decision the controller can either execute a newly accepted action or continue braking. It replans every 0.1 simulated seconds. Initial state is a standing start.
5. Compare standard guarded imitation, guarded rule driving and guarded imitation that tries to accelerate in the neural network's proposed steering direction. The latter was the fastest among the three all-clean variants on validation, so it is the demo configuration.

The safety check can predict game NPC movement because it runs the same deterministic physics on a saved state, including NPC positions and velocities. Its result is specific to the game. The unguarded actor sees the 23-element observation. The simulator check has access to full internal state.

## Validation and held-out performance

Validation seeds were 6,200,001–6,200,012. Guarded imitation, guarded rules and guarded imitation with an acceleration proposal all finished 12/12 clean laps. Their median times were 116.792 s, 118.433 s and 115.417 s, respectively. The held-out set uses 6,300,001–6,300,060.

| Driver | Clean finishes | Median clean lap | Contact attempts |
| --- | ---: | ---: | ---: |
| Learned imitation policy | 0/60 | — | 60 |
| Rule controller | 33/60 | 116.283 s | 27 |
| Imitation with simulator check | 60/60 | 117.217 s | 0 |
| Rule controller with simulator check | 60/60 | 118.492 s | 0 |
| Selected: imitation steering, acceleration proposal and simulator check | 60/60 | 116.192 s | 0 |

Every guarded lap in this test remained on the road. Relative to standard guarded imitation, the selected variant was faster on 52 of 60 paired layouts, with a median paired gain of 0.858 s. The selected controller replaced its initial acceleration proposal an average of 49.37 times per lap. For the unguarded rule controller, the median is calculated over its 33 successful laps, so it is not a paired speed comparison against 60 completions.

The 60/60 result is an empirical completion rate. It does not estimate performance on unseen circuits, other densities, non-deterministic NPCs or real driving. A safe stop can also lead to a timeout in an unusually obstructed scenario. No global fastest-lap claim is made.

## Reproduce and demo

From the project root, use the existing Python environment. The archived demonstration file may be reused. To regenerate it, use a clean working copy.

```sh
python tools/build_engine.py
node stages/02-traffic/clean-driving/demonstrate.cjs
python stages/02-traffic/clean-driving/imitate.py
python tools/export_policy.py --model stages/02-traffic/clean-driving/imitation.zip --output stages/02-traffic/clean-driving/imitation.json
node stages/02-traffic/clean-driving/check.cjs validation
node stages/02-traffic/clean-driving/check.cjs evaluation
python tools/serve.py
```

The local page offers **Track mode → Traffic (48 vehicles) → Guarded imitation**. Enter a seed from the validation or held-out range to replay a tested layout. The browser uses the same check and action selection as Node. Run `node stages/02-traffic/clean-driving/browser.cjs` with the server active to check a complete browser lap against the headless result.

[Training log](imitation-training.json) · [Validation laps](validation.json) · [Held-out laps](evaluation.json)
