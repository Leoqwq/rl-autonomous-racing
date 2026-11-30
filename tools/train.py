"""Train a new PPO run without overwriting archived or existing experiments."""
from pathlib import Path
import argparse
import json
import sys
import time
import torch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'common/training'))
from racer_env import RacerVec
from evaluation import evaluate
from stable_baselines3 import PPO
from stable_baselines3.common.callbacks import BaseCallback

class EvaluationCallback(BaseCallback):
    def __init__(self, env, folder, interval=8192):
        super().__init__()
        self.env, self.folder, self.interval = env, folder, interval
        self.best = float('inf')
        self.started = time.monotonic()

    def record(self, kind):
        metrics, _ = evaluate(self.model, self.env)
        entry = {'kind': kind, 'steps': self.num_timesteps,
                 'wall_seconds': time.monotonic()-self.started, 'metrics': metrics}
        with (self.folder/'metrics.jsonl').open('a') as file:
            file.write(json.dumps(entry)+'\n')
        print(json.dumps(entry), flush=True)
        if metrics['completed'] and metrics['elapsed'] < self.best:
            self.best = metrics['elapsed']; self.model.save(self.folder/'best.zip')

    def _on_training_start(self):
        self.record('initial')

    def _on_step(self):
        if self.n_calls % self.interval == 0:
            self.record('evaluation')
        return True

    def _on_training_end(self):
        self.record('final')

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--seed', type=int, default=12)
    parser.add_argument('--steps', type=int, default=3145728)
    parser.add_argument('--output', required=True, help='New directory; existing paths are never overwritten')
    args = parser.parse_args()
    if args.steps <= 0:
        parser.error('steps must be positive')
    folder = Path(args.output)
    folder.mkdir(parents=True, exist_ok=False)
    torch.set_num_threads(1)
    settings = dict(n_steps=256, batch_size=256, n_epochs=5, learning_rate=3e-4,
                    gamma=.995, gae_lambda=.95, ent_coef=.01)
    (folder/'config.json').write_text(json.dumps({'seed': args.seed, 'requested_steps': args.steps,
        'environments': 16, 'network': [64,64], 'environment_seed': 777, **settings}, indent=2)+'\n')
    env, evaluation = RacerVec(16, True, args.seed), RacerVec(1, False)
    try:
        model = PPO('MlpPolicy', env, policy_kwargs={'net_arch': dict(pi=[64,64], vf=[64,64])},
                    **settings, seed=args.seed, device='cpu', verbose=0)
        model.learn(total_timesteps=args.steps, callback=EvaluationCallback(evaluation, folder))
        model.save(folder/'final.zip')
    finally:
        env.close(); evaluation.close()
