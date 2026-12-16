# Reinforcement Learning for Autonomous Racing

An ENGR 501 self-defined project on state-based NPC control in an arcade racing game. The final driver uses learned steering to propose an action and checks that action against a simulated stop. The goal is a fast lap without traffic or roadside contact.

[Final technical report (PDF)](submission/rl-autonomous-racing-report.pdf) · [Presentation video (YouTube)](https://www.youtube.com/watch?v=qNNzaocJNgM)

![Guarded imitation driving in JavaScript Racer with the Live decisions panel](submission/demo.png)

## Results

### PPO and guarded imitation (report Table I)

All traffic runs used the same 60 held-out layouts on a fixed circuit. The empty-track reference repeats one deterministic setup 60 times. A clean finish has no vehicle or roadside contact. The median uses completed laps, including laps with contact if the protocol allows them.

| Controller | Moving vehicles | Contact protocol | Total finishes | Clean finishes | Attempts with contact | Median completed lap (s) |
| --- | ---: | --- | ---: | ---: | ---: | ---: |
| PPO, no traffic | 0 | — | 60/60 | — | — | 114.267 |
| PPO with traffic | 48 | Continue after contact | 60/60 | 0/60 | 60 | 127.967 |
| PPO with traffic | 48 | Stop at first contact | 0/60 | 0/60 | 60 | — |
| **Guarded imitation** | 48 | Stop at first contact | **60/60** | **60/60** | 0 | **116.192** |

The two traffic PPO rows use the same checkpoint. Under first-contact termination, the median time to contact was 16.725 s. Guarded imitation finished every attempt with zero contact and zero time off road. [PPO evaluation protocol](stages/02-traffic/evaluation/ppo-60-layouts/README.md) · [PPO per-attempt data](stages/02-traffic/evaluation/ppo-60-layouts/laps.csv)

### Effect of the stop check and throttle rule (report Table II)

The rule controller follows hand-written driving rules. The imitation policy learns from its trajectories. The stop check simulates braking and can replace the proposed action. The throttle rule proposes acceleration in the policy’s chosen direction. All five configurations ran the same 60 traffic layouts with a 240 s limit and first-contact termination.

| Driving policy | Stop check | Throttle rule | Clean finishes | Attempts with contact | Attempts off road | Median clean lap (s) | Fastest clean lap (s) |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| Imitation policy | Off | Off | 0/60 | 60 | 11 | — | — |
| Rule controller | Off | Off | 33/60 | 27 | 43 | 116.283 | 115.633 |
| Rule controller | On | Off | 60/60 | 0 | 0 | 118.492 | 116.017 |
| Imitation policy | On | Off | 60/60 | 0 | 0 | 117.217 | 115.733 |
| **Imitation policy (final)** | On | On | **60/60** | 0 | 0 | **116.192** | **114.717** |

The last row is the guarded imitation controller in Table I. The stop check raised both policies to 60/60 clean finishes. With that check enabled, the throttle rule improved 52/60 paired laps with a median gain of 0.858 s. The unguarded rule controller’s median covers its 33 clean laps. [Methods diagram](submission/evidence/methods-flow.png) · [Component results](submission/evidence/results-table.md) · [Per-layout records](stages/02-traffic/clean-driving/evaluation.json)

## Run the demo

From the repository root, run:

```sh
python3 tools/serve.py
```

Open http://127.0.0.1:8765/. Select **Traffic (48 vehicles)** and **Guarded imitation**, enter seed **6300001**, and press **Start lap**. The reference replay completes in **116.800 simulated seconds** with zero contact and zero off-road time. Watch **Live decisions** near 9.40 s to see a throttle proposal replaced by braking. The browser loads the exported model locally and executes decisions live. Python here serves the static files.

## Evaluate the saved model

Node.js 20 or newer runs the headless evaluation. The commands write results locally, so reproduce in a separate copy if you need to preserve archived outputs.

```sh
npm test
node stages/02-traffic/clean-driving/check.cjs evaluation guarded-imitation-accelerate
```

The evaluation replays seeds 6300001–6300060. For Chrome automation, install Chrome and run `npm ci`. Keep the local server running and use `npm run test:browser` for the empty circuit or `node stages/02-traffic/clean-driving/browser.cjs` for the guarded traffic demo. The guarded browser check uses the first lap record from the evaluation above.

## Training and repository map

| Location | Contents |
| --- | --- |
| [common/](common/) | Shared simulator, Python/Node bridge, browser inference, stop check and interface |
| [stages/01-no-traffic/](stages/01-no-traffic/) | Empty-circuit PPO baseline, saved weights and feasibility evidence |
| [stages/02-traffic/](stages/02-traffic/) | Traffic PPO, reward experiments, rule baseline and guarded imitation |
| [clean-driving/](stages/02-traffic/clean-driving/) | Final training commands, demonstrations, model weights, raw evaluations and browser check |
| [submission/](submission/) | Final technical report, demo screenshot, results table and methods diagram |
| [tools/](tools/) | Build, train, evaluate, serve and packaging commands |

Training was tested with Python 3.12 and Node.js 25 on macOS ARM64. Set up the Python environment with `python3.12 -m venv .venv`, activate it, and run `python -m pip install -r requirements.txt`. See the [final training instructions](stages/02-traffic/clean-driving/README.md) for the demonstration dataset, imitation run and export. Use `python tools/build_engine.py` to regenerate the shared engine from the pinned upstream code and local adapter.

## Attribution and assets

The game code builds on [Jake Gordon's JavaScript Racer](https://github.com/jakesgordon/javascript-racer) under the [upstream MIT license](common/web/assets/UPSTREAM-LICENSE). The PPO training uses [Stable-Baselines3](https://jmlr.org/papers/v22/20-1364.html). The browser loads the background and sprite sheet from the original game's site. A local copy in `../local/demo-assets/` takes priority when both files are present. If the original images cannot be loaded, the demo uses the bundled geometric artwork. The selected artwork affects rendering only.
