"""Export only the discrete tanh MLP actor for local browser inference."""
from pathlib import Path
import argparse
import hashlib
import json
import torch
from stable_baselines3 import PPO

if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--model', required=True)
    parser.add_argument('--output', required=True)
    args = parser.parse_args()
    model = PPO.load(args.model, device='cpu')
    actor = list(model.policy.mlp_extractor.policy_net)
    assert len(actor) == 4 and all(isinstance(actor[i], torch.nn.Tanh) for i in [1,3]), 'Only two-layer tanh MLP supported'
    assert model.observation_space.shape in {(7,), (23,)} and model.action_space.n == 9
    layers = []
    for layer in [actor[0], actor[2], model.policy.action_net]:
        assert isinstance(layer, torch.nn.Linear)
        layers.append({'weights': layer.weight.detach().tolist(), 'bias': layer.bias.detach().tolist()})
    output = {'format': 'racer-tanh-mlp-v1', 'source': Path(args.model).name,
              'sha256': hashlib.sha256(Path(args.model).read_bytes()).hexdigest(),
              'observation_size': model.observation_space.shape[0], 'action_size': 9, 'layers': layers}
    path = Path(args.output); path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(output)+'\n')
    print(f'Exported {path}')
