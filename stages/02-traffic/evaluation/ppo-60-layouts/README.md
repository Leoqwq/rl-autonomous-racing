# PPO evaluation on the final 60-seed split

The saved empty-track PPO checkpoint 12 and the saved traffic PPO checkpoint were evaluated with deterministic actions in the shared simulator. All runs used the fixed circuit, a standing start, 60 Hz physics, 10 Hz decisions, and a 240-second timeout. The traffic runs used 48 vehicles and the same seeds (6,300,001–6,300,060) as the [guarded imitation evaluation](../../clean-driving/evaluation.json). With no traffic to randomize, the 60 empty-track runs repeat the same deterministic setup.

| Policy | Evaluation protocol | Attempts | Finishes | Contact-free finishes | Attempts with contact | Median completed lap (s) |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| PPO, no traffic | Stop at first contact | 60 | 60 | 60 | 0 | 114.267 |
| PPO with traffic | Continue after contact | 60 | 60 | 0 | 60 | 127.967 |
| PPO with traffic | Stop at first contact | 60 | 0 | 0 | 60 | — |

The traffic PPO finished in 116.533–198.850 s when allowed to continue after contact. Under first-contact termination, the median time to contact was 16.725 s. No attempts timed out.

[Per-attempt data](laps.csv) contains 180 records. Lap time is blank for unfinished attempts. A contact step counts a physics frame that triggers a contact branch. Contact-free completion requires zero traffic and roadside contacts, with road departure recorded separately.

| Artifact | SHA-256 |
| --- | --- |
| `laps.csv` | `af824fd3522038fa582eedf00ee3dcc221ce2599d566333a230c29bb102b113f` |
| `common/web/models/ppo-best-12.json` | `e8efedf1d798df4ed02ac315807a0bc831fd52bed9892845e8b2a82b15164518` |
| `common/web/models/ppo-traffic.json` | `f14c717e85797c8bc847eefe9956c7ae8dc55f455f218768d4be662a51dbc057` |
| `common/web/engine.js` | `d9cfa3707cfdaa2d3d39b774fb0429fe32538ef60df6d3f024b6b455c4de2aa1` |
