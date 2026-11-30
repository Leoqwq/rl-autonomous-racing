"""Paired continuation experiment for ranked incident penalties."""
import argparse
import hashlib
import json
from pathlib import Path
import sys

import torch

STUDY = Path(__file__).resolve().parent
sys.path.insert(0, str(STUDY.parent))
from train import COUNT, PPO, SETTINGS, RacerVec, Validation, evaluate_scenarios, warm_start

SOURCE = STUDY.parent / 'runs/seed22/best.zip'
VALIDATION_SEEDS = list(range(4100001, 4100009))
TEST_SEEDS = list(range(4200001, 4200021))
TRAIN_SEED = 31
STEPS = 1048576
PROFILES = ('original', 'ranked-incidents')
RUNS = STUDY / 'runs'


def score(rows):
    laps = [r for r in rows if r['completed']]
    return len(laps), -sum(r['elapsed'] for r in laps)


class FastestValidation(Validation):
    def record(self, kind):
        rows = evaluate_scenarios(self.model, self.env, VALIDATION_SEEDS)
        if kind == 'initial':
            self.best = score(rows)
        key = score(rows)
        record = dict(kind=kind, steps=self.num_timesteps, score=key, scenarios=rows)
        with (self.directory / 'metrics.jsonl').open('a') as file:
            file.write(json.dumps(record) + '\n')
        print(self.directory.name, kind, self.num_timesteps, key,
              'contact steps', sum(r['trafficCollisionSteps'] for r in rows), flush=True)
        if key >= self.best and (kind == 'initial' or key > self.best):
            self.best = key
            self.model.save(self.directory / 'best.zip')
            (self.directory / 'selection.json').write_text(json.dumps(record, indent=2) + '\n')


def train(profile):
    folder = RUNS / profile
    folder.mkdir(parents=True)
    settings = SETTINGS | {'learning_rate': 0.0001}
    config = dict(profile=profile, train_seed=TRAIN_SEED, interactions=STEPS, cars=COUNT,
                  validation_seeds=VALIDATION_SEEDS, test_seeds=TEST_SEEDS,
                  source_sha256=hashlib.sha256(SOURCE.read_bytes()).hexdigest(), **settings)
    (folder / 'config.json').write_text(json.dumps(config, indent=2) + '\n')
    env = RacerVec(16, True, TRAIN_SEED, COUNT, profile)
    validation = RacerVec(1, False, traffic_count=COUNT)
    try:
        model = PPO('MlpPolicy', env, policy_kwargs={'net_arch': dict(pi=[64, 64], vf=[64, 64])},
                    **settings, seed=TRAIN_SEED, device='cpu')
        warm_start(model, PPO.load(SOURCE, device='cpu'))
        model.learn(STEPS, callback=FastestValidation(validation, folder))
        model.save(folder / 'final.zip')
    finally:
        env.close()
        validation.close()


def assess():
    paths = {'incumbent': SOURCE}
    for profile in PROFILES:
        paths[f'{profile} selected'] = RUNS / profile / 'best.zip'
        paths[f'{profile} final'] = RUNS / profile / 'final.zip'
    for profile in PROFILES:
        if not (RUNS / profile / 'final.zip').exists():
            raise RuntimeError(f'Incomplete run: {profile}')
    env = RacerVec(1, False, traffic_count=COUNT)
    try:
        data = {name: evaluate_scenarios(PPO.load(path, device='cpu'), env, TEST_SEEDS)
                for name, path in paths.items()}
    finally:
        env.close()
    (STUDY / 'held-out.json').write_text(json.dumps(data, indent=2) + '\n')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('command', choices=(*PROFILES, 'assess'))
    args = parser.parse_args()
    torch.set_num_threads(1)
    if args.command == 'assess':
        assess()
    else:
        train(args.command)
