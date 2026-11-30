from pathlib import Path
import argparse
import json
import sys
import torch
sys.path.insert(0, str(Path(__file__).resolve().parents[1]/'common/training'))
from racer_env import RacerVec
from evaluation import evaluate
from stable_baselines3 import PPO

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', default='stages/01-no-traffic/models/ppo-best-12.zip')
    parser.add_argument('--output', default='stages/01-no-traffic/verification/evaluation.json')
    parser.add_argument('--trace', action='store_true')
    args = parser.parse_args()
    torch.set_num_threads(1)
    env = RacerVec(1, False)
    try:
        model = PPO.load(args.model, device='cpu')
        metrics, trace = evaluate(model, env, args.trace)
        result = {'model': args.model, 'metrics': metrics}
        if args.trace:
            result['trace'] = trace
        path = Path(args.output); path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(result, indent=2)+'\n')
        print(json.dumps(metrics, indent=2))
    finally:
        env.close()
