# Phase one design

User-authorized scope: reproduce saved models, organize the project, formalize reset/step,
show autonomous driving in the browser, verify training/render consistency.

Keep the existing Python/SB3 PPO and original JavaScript physics, default track, 7 inputs,
9 actions, 60 Hz physics and 10 Hz control. No new experiments or physics changes.
Archive feasibility files unchanged. Build one shared JS engine from pinned snapshots;
Node and browser execute identical core code. Browser inference uses exported MLP weights
and tanh/argmax; compare actions to PyTorch on complete trajectories. Preserve original
renderer and local upstream assets for this local prototype; document asset license limits.
Rendering randomness must not consume the simulation RNG. Timeouts use physical step counts.

Approaches: browser automation per step is too slow; reimplementing physics in Python risks
mismatch. Shared JS core + Python bridge reuses tested behavior and enables parity checks.
This is the implementation choice under the user's instruction to begin phase one.

Deliverable: local page with model selection, start/pause/reset, simulator time/progress,
completion outcome and human-readable controls. No backend inference needed for demo.
Fixed seed 777 environment; deterministic evaluation from position zero. Preserve all
preliminary models, and mark them as feasibility checkpoints, not formal experiment results.
