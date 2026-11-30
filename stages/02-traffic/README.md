# Stage 02 · Autonomous driving in traffic

The agent drives the original circuit with 48 moving vehicles. The same 60 Hz physics and 10 Hz control run in training and in the browser. Stage 01 used an empty circuit and supplies the initialization and paired comparison policy.

## Reproduce

Run from the project root with the existing Python environment activated.

```sh
python tools/build_engine.py
npm test
node --test stages/02-traffic/traffic.test.cjs
python stages/02-traffic/train.py --seed 21 --output stages/02-traffic/runs/seed21
python stages/02-traffic/train.py --seed 22 --output stages/02-traffic/runs/seed22
python stages/02-traffic/assess.py stages/02-traffic/runs/seed21 stages/02-traffic/runs/seed22
```

Training requires a new output directory. Each run logs four fixed validation scenarios, stores its strongest validation checkpoint and also saves the final weights. The assessment selects a run solely from validation records before evaluating 20 held-out traffic seeds. The evaluation CSV gives paired results.

Traffic is placed in 48 equally spaced longitudinal regions with seeded jitter, lateral offsets and speeds. Traffic uses the existing NPC and collision logic. Nearby traffic is represented by four vehicle slots containing a presence flag, signed distance, lateral displacement and relative speed. The first seven inputs retain Stage 01 values. The training reward adds explicit traffic collision, roadside collision and off-road penalties. A collision-triggered forward position correction receives no additional progress credit.

The English report explains the setup, measured results and limitations.

## Selected model and measurements

Run seed 22 at 1,572,864 training interactions was selected on the four validation scenarios. The held-out test used the same 20 layouts for both policies.

| Metric | Frozen Stage 01 | Stage 02 |
| --- | ---: | ---: |
| Completed laps | 17/20 | 20/20 |
| Completed laps with zero NPC contact | 0/20 | 0/20 |
| Mean NPC contact steps per attempt | 500.75 | 20.65 |
| Median valid lap time | 147.58 s | 127.15 s |

A contact step is one invocation of the collision branch at 60 Hz. Repeated contact with one vehicle can contribute multiple steps. See the [paired evidence](evaluation/held-out.csv).

## Run the browser demo

```sh
python tools/export_policy.py --model stages/02-traffic/runs/seed22/best.zip --output common/web/models/ppo-traffic.json
python tools/serve.py
```

Open http://127.0.0.1:8765/?stage=traffic. The browser runs the exported actor against the live simulator. Use the traffic seed input to replay a layout. To verify the browser against the PyTorch reference, run `npm ci` once and then `node stages/02-traffic/browser.cjs` with Chrome installed and the local server running.

Build the English report using Python with ReportLab installed: `python stages/02-traffic/report.py`.

## Follow-up reward experiment

[Ranked incident penalties](reward-study/README.md) compares off-road-first reward shaping with the original reward using matched PPO continuation runs and 20 fresh test scenarios.

## Zero-collision trial

[First-contact termination](zero-collision/README.md) archives two PPO runs and a 30-scenario held-out comparison on the 48-vehicle circuit.

## Pre-contact feedback and feasibility

[Traffic feasibility and risk shaping](approach-study/README.md) records a predictive rule controller and matched PPO reward comparison on the strict 48-vehicle circuit.

## Guarded clean driving

[Clean-lap driving](clean-driving/README.md) documents the imitation model, the live simulator check, speed optimization and the 60-layout held-out test. The demo offers it under **Guarded imitation** in traffic mode.
