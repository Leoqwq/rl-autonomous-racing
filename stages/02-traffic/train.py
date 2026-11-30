"""Fine-tune a Stage 01 policy on seeded traffic and select on validation scenarios."""
from pathlib import Path
import argparse
import json
import sys
import time

import numpy as np
import torch
from stable_baselines3 import PPO
from stable_baselines3.common.callbacks import BaseCallback

STAGE = Path(__file__).resolve().parent
ROOT = STAGE.parents[1]
sys.path.insert(0, str(ROOT / 'common/training'))
from racer_env import RacerVec
from evaluation import evaluate

SOURCE = ROOT / 'stages/01-no-traffic/models/ppo-best-12.zip'
COUNT = 48
VALIDATION = [2000001, 2000002, 2000003, 2000004]
TEST = list(range(3000001, 3000021))
SETTINGS = dict(n_steps=256, batch_size=256, n_epochs=5, learning_rate=0.00015,
                gamma=0.995, gae_lambda=0.95, ent_coef=0.003)


class BlindPolicy:
    def __init__(self, model):
        self.model = model

    def predict(self, observations, **kwargs):
        return self.model.predict(observations[:, :7], **kwargs)


def warm_start(model, source):
    old = source.policy.state_dict()
    weights = model.policy.state_dict()
    for name, weight in weights.items():
        if weight.shape == old[name].shape:
            weight.copy_(old[name])
        else:
            assert name in {'mlp_extractor.policy_net.0.weight', 'mlp_extractor.value_net.0.weight'}
            weight.zero_()
            weight[:, :7].copy_(old[name])
    model.policy.load_state_dict(weights)


def evaluate_scenarios(model, env, seeds):
    return [{'scenario_seed': seed, **evaluate(model, env, scenario_seed=seed)[0]} for seed in seeds]


def selection_key(rows):
    return (
        sum(row['completed'] for row in rows),
        -sum(row['trafficCollisionSteps'] for row in rows),
        sum(row['progress'] for row in rows if not row['completed']),
        -sum(row['elapsed'] for row in rows),
    )


class Validation(BaseCallback):
    def __init__(self, env, directory):
        super().__init__()
        self.env, self.directory = env, directory
        self.best = None
        self.started = time.monotonic()

    def record(self, kind):
        rows = evaluate_scenarios(self.model, self.env, VALIDATION)
        key = selection_key(rows)
        entry = dict(kind=kind, steps=self.num_timesteps, score=key,
                     wall_seconds=time.monotonic() - self.started, scenarios=rows)
        with (self.directory / 'metrics.jsonl').open('a') as log:
            log.write(json.dumps(entry) + '\n')
        print(json.dumps({k: v for k, v in entry.items() if k != 'scenarios'}), flush=True)
        if kind != 'initial' and (self.best is None or key > self.best):
            self.best = key
            self.model.save(self.directory / 'best.zip')
            (self.directory / 'selection.json').write_text(json.dumps(entry, indent=2) + '\n')

    def _on_training_start(self):
        self.record('initial')

    def _on_step(self):
        return True

    def _on_rollout_start(self):
        if self.num_timesteps and self.num_timesteps % 262144 == 0:
            self.record('checkpoint')

    def _on_training_end(self):
        self.record('final')


def train(seed, steps, directory):
    directory.mkdir(parents=True)
    config = dict(seed=seed, steps=steps, traffic_count=COUNT, vector_envs=16,
                  training_seed_range=[1, 1000000], validation_seeds=VALIDATION,
                  test_seeds=TEST, initialization=str(SOURCE.relative_to(ROOT)), **SETTINGS)
    (directory / 'config.json').write_text(json.dumps(config, indent=2) + '\n')
    env = RacerVec(16, True, seed, COUNT)
    validation = RacerVec(1, False, traffic_count=COUNT)
    try:
        source = PPO.load(SOURCE, device='cpu')
        model = PPO('MlpPolicy', env, policy_kwargs={'net_arch': dict(pi=[64, 64], vf=[64, 64])},
                    **SETTINGS, seed=seed, device='cpu')
        warm_start(model, source)
        obs = validation.reset(scenario_seed=VALIDATION[0])
        np.testing.assert_array_equal(model.predict(obs, deterministic=True)[0],
                                      BlindPolicy(source).predict(obs, deterministic=True)[0])
        model.learn(total_timesteps=steps, callback=Validation(validation, directory))
        model.save(directory / 'final.zip')
    finally:
        env.close()
        validation.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--seed', type=int, default=21)
    parser.add_argument('--steps', type=int, default=2097152)
    parser.add_argument('--output', required=True, type=Path)
    args = parser.parse_args()
    torch.set_num_threads(1)
    train(args.seed, args.steps, args.output)
