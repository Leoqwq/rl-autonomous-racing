"""Train and evaluate a seeded PPO policy with collision-terminated episodes."""
import argparse
import json
import statistics
import sys
from pathlib import Path

import torch

STUDY = Path(__file__).resolve().parent
sys.path.insert(0, str(STUDY.parent))
from train import COUNT, PPO, RacerVec, SETTINGS, Validation, evaluate_scenarios, warm_start

SOURCE = STUDY.parent / 'runs/seed22/best.zip'
PROFILE = 'zero-collision'
VALIDATION = list(range(5100001, 5100013))
TEST = list(range(5200001, 5200031))
STEPS = 2097152


def score(rows):
    clean = [r for r in rows if r['completed']]
    return (
        len(clean),
        sum(min(r['progress'], 1) for r in rows if not r['completed']),
        -sum(r['elapsed'] for r in clean),
    )


class CleanValidation(Validation):
    def record(self, kind):
        rows = evaluate_scenarios(self.model, self.env, VALIDATION)
        key = score(rows)
        record = dict(kind=kind, steps=self.num_timesteps, score=key, scenarios=rows)
        with (self.directory / 'metrics.jsonl').open('a') as log:
            log.write(json.dumps(record) + '\n')
        print(self.directory.name, kind, self.num_timesteps,
              f'clean laps {key[0]}/{len(rows)}, avg progress {(key[0]+key[1])/len(rows):.1%}', flush=True)
        if self.best is None or key > self.best:
            self.best = key
            self.model.save(self.directory / 'best.zip')
            (self.directory / 'selection.json').write_text(json.dumps(record, indent=2) + '\n')


def environment(n=1, training=False, seed=1, profile=PROFILE):
    return RacerVec(n, training, seed, COUNT, profile)


def train(seed, steps, profile=PROFILE):
    suffix = '-risk' if profile != PROFILE else ''
    folder = STUDY / 'runs' / f'seed{seed}{suffix}'
    folder.mkdir(parents=True)
    settings = SETTINGS | {'learning_rate': 0.0001, 'gamma': 0.99, 'ent_coef': 0.002}
    config = dict(seed=seed, steps=steps, traffic_count=COUNT, reward_profile=profile,
                  validation=VALIDATION, test=TEST, vector_envs=16,
                  initialization=str(SOURCE.relative_to(STUDY.parents[2])), **settings)
    (folder / 'config.json').write_text(json.dumps(config, indent=2) + '\n')
    env, validation = environment(16, True, seed, profile), environment()
    try:
        model = PPO('MlpPolicy', env, policy_kwargs={'net_arch': dict(pi=[64, 64], vf=[64, 64])},
                    **settings, seed=seed, device='cpu')
        warm_start(model, PPO.load(SOURCE, device='cpu'))
        model.learn(steps, callback=CleanValidation(validation, folder))
        model.save(folder / 'final.zip')
    finally:
        env.close()
        validation.close()


def assess(seeds):
    folders = [STUDY / 'runs' / f'seed{seed}' for seed in seeds]
    if not all((folder / 'final.zip').is_file() for folder in folders):
        raise RuntimeError('All requested runs must finish before assessment')
    selected = max(folders, key=lambda folder: json.loads((folder / 'selection.json').read_text())['score'])
    policies = {'incumbent': SOURCE, **{f.name: f / 'best.zip' for f in folders}}
    env = environment()
    try:
        rows = {name: evaluate_scenarios(PPO.load(path, device='cpu'), env, TEST)
                for name, path in policies.items()}
    finally:
        env.close()
    summary = {}
    for name, group in rows.items():
        successful = [r['elapsed'] for r in group if r['completed']]
        summary[name] = dict(
            clean_laps=len(successful),
            attempts=len(group),
            traffic_collision_failures=sum(r['trafficCollisionSteps'] > 0 for r in group),
            roadside_collision_failures=sum(r['roadsideCollisionSteps'] > 0 for r in group),
            timeout_failures=sum(r['TimeLimit.truncated'] for r in group),
            mean_progress=statistics.mean(min(r['progress'], 1) for r in group),
            max_progress=max(min(r['progress'], 1) for r in group),
            median_clean_lap=statistics.median(successful) if successful else None,
        )
    result = dict(selected=selected.name, summary=summary, scenarios=rows)
    (STUDY / 'held-out.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=['train', 'assess'])
    parser.add_argument('--seed', type=int, default=51)
    parser.add_argument('--steps', type=int, default=STEPS)
    parser.add_argument('--seeds', type=int, nargs='+', default=[51, 52])
    parser.add_argument('--risk', action='store_true', help='Add pre-contact risk shaping to training')
    args = parser.parse_args()
    torch.set_num_threads(1)
    if args.command == 'train':
        train(args.seed, args.steps, 'zero-collision-risk' if args.risk else PROFILE)
    else:
        assess(args.seeds)
