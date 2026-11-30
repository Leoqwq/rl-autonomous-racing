# Reinforcement Learning for Autonomous Racing project rules

- Completed stages: `stages/01-no-traffic/` and `stages/02-traffic/`. Traffic runs and their evaluation evidence belong to Stage 02.
- Shared system lives in `common/`; runnable commands in `tools/`; root README is the entry point.
- Preserve original evidence in `stages/01-no-traffic/archive/feasibility/` byte-for-byte.
- Never overwrite existing experiment directories or label final checkpoints as best without evaluation.
- Keep future traffic experiments in a new stage directory.
- Edit `common/simulation/episode.js`, then run `python tools/build_engine.py`; do not edit generated engine.js.
- Preserve 60 Hz physics / 10 Hz decisions unless a new experimental protocol explicitly changes them.
- Maintain terminal observations, timeout truncation and net-progress completion semantics.
- Test commands: `npm test`; `python -m unittest discover -s stages/01-no-traffic/tests -p 'test_*.py' -v`.
- Browser tests require local `python tools/serve.py` and Chrome: `npm run test:browser`.
- Read `common/README.md` for interfaces and the stage README for evidence limits.
- Original sprite assets are not automatically covered by the game-code MIT license.
