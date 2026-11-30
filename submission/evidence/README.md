# Submission evidence

## Report and video assets

- [Final comparison table](results-table.md) and [CSV](results-table.csv) summarize five configurations on the same 60 held-out traffic layouts.
- [Methods diagram (SVG)](methods-flow.svg) and [PNG](methods-flow.png) show the demonstration training pipeline and the live control loop.
- [Browser verification record](demo-verification.json) documents the video example.

**Suggested figure caption.** A policy initialized from PPO learns steering from successful rule-controller demonstrations. At runtime it processes 23 numerical inputs. The pace rule proposes acceleration in its chosen direction, while the simulator guard checks the candidate and alternatives against a stopping plan using full simulator state. The chosen action runs for up to six 60 Hz physics steps before the next decision.

**Results interpretation.** The original traffic PPO comparison used a separate 20-layout protocol that allowed contact and measured contact steps. The final table uses the same 60 layouts for all five rows and ends attempts on first contact. Guarded rules and guarded imitation each achieved 60/60 clean finishes, so the matched evidence shows that the guard enables clean completion for both proposals. In the guarded imitation comparison, acceleration improves paired lap time while preserving clean completion. Report 60/60 on this circuit and density.

## Verified video example

Run `python tools/serve.py` and open http://127.0.0.1:8765/. Select **Traffic (48 vehicles) → Guarded imitation**, set traffic seed **6300001**, and record at 1× with the racing view and **Live decisions** side by side. Capture approximately **8.5–11.0 simulated seconds**. At **9.40 s**, the model proposed **Left · Coast**, the pace rule proposed **Left · Throttle**, and the stop check selected **Left · Brake**. Chrome subsequently finished the lap in **116.800 s** with zero contact and zero off-road duration, matching the headless result at **7,008 physics frames**.

Use **116.800 s** when labeling the demo replay and **116.192 s** for the 60-layout median. The local project is focused on NPC control in an arcade racing game.

## Regenerate

With the project Python environment and `requirements-report.txt` installed, run `python tools/build_submission_evidence.py` from the root to regenerate the comparison and the methods diagram. The [final experiment](../../stages/02-traffic/clean-driving/README.md) documents the models, training data, validation split and evaluation commands.
