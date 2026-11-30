"""Train a nine-action state policy on successful rule-controller demonstrations."""
import argparse
import gzip
import json
from pathlib import Path
import sys

import numpy as np
import torch
from torch import nn

STUDY = Path(__file__).resolve().parent
sys.path.insert(0, str(STUDY.parent))
from train import PPO

TRAFFIC_MODEL = STUDY.parent / 'runs/seed22/best.zip'


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--epochs', type=int, default=32)
    args = parser.parse_args()
    torch.manual_seed(61)
    torch.set_num_threads(1)
    with gzip.open(STUDY / 'demonstrations.json.gz', 'rt') as file:
        data = json.load(file)
    x = torch.from_numpy(np.array([r[0] for r in data['rows']], dtype=np.float32))
    y = torch.tensor([r[1] for r in data['rows']], dtype=torch.long)
    counts = y.bincount(minlength=9).float().clamp_min(1)
    weights = (counts.mean() / counts).pow(0.24).clamp(0.6, 4)
    model = PPO.load(TRAFFIC_MODEL, device='cpu')
    actor = model.policy.mlp_extractor.policy_net
    head = model.policy.action_net
    optimizer = torch.optim.Adam([*actor.parameters(), *head.parameters()], lr=0.001)
    criterion = nn.CrossEntropyLoss(weight=weights)
    metrics = []
    for epoch in range(args.epochs):
        correct = 0
        loss_sum = 0
        for batch in torch.randperm(len(x)).split(1024):
            logits = head(actor(x[batch]))
            loss = criterion(logits, y[batch])
            optimizer.zero_grad(set_to_none=True)
            loss.backward()
            optimizer.step()
            correct += (logits.argmax(dim=1) == y[batch]).sum().item()
            loss_sum += loss.item() * len(batch)
        metrics.append(dict(epoch=epoch+1, accuracy=correct/len(x), loss=loss_sum/len(x)))
    model.save(STUDY / 'imitation.zip')
    (STUDY / 'imitation-training.json').write_text(json.dumps(
        dict(seed=61, demonstration_laps=data['successful'], examples=len(x), metrics=metrics), indent=2) + '\n')
    print(metrics[-1])


if __name__ == '__main__':
    main()
