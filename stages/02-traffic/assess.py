"""Choose between training seeds on validation only, then evaluate held-out traffic."""
import csv
import json
from pathlib import Path
import sys
import torch
from train import (STAGE, SOURCE, COUNT, TEST, PPO, BlindPolicy, RacerVec,
                   evaluate, evaluate_scenarios)


def main():
    torch.set_num_threads(1)
    folders = [Path(arg).resolve() for arg in sys.argv[1:]]
    if not folders:
        raise SystemExit('Supply one or more completed run directories')
    for folder in folders:
        if not (folder / 'final.zip').is_file():
            raise ValueError(f'Incomplete run: {folder}')
    scores = {folder.name: json.loads((folder / 'selection.json').read_text()) for folder in folders}
    selected = max(folders, key=lambda folder: scores[folder.name]['score'])
    env = RacerVec(1, False, traffic_count=COUNT)
    try:
        policies = {'Stage 01 frozen': BlindPolicy(PPO.load(SOURCE, device='cpu')),
                    'Stage 02 selected': PPO.load(selected / 'best.zip', device='cpu')}
        rows = [{'policy': name, **row} for name, model in policies.items()
                for row in evaluate_scenarios(model, env, TEST)]
        first_success = next((row for row in rows
                              if row['policy'] == 'Stage 02 selected' and row['completed']), None)
        reference = None
        if first_success is not None:
            seed = first_success['scenario_seed']
            metrics, trace = evaluate(policies['Stage 02 selected'], env, capture=True, scenario_seed=seed)
            reference = dict(scenario_seed=seed, metrics=metrics, actions=[row['action'] for row in trace])
    finally:
        env.close()
    output = STAGE / 'evaluation'
    output.mkdir(exist_ok=True)
    if reference is not None:
        (output / 'browser-reference.json').write_text(json.dumps(reference, indent=2) + '\n')
    (output / 'held-out.json').write_text(json.dumps(dict(
        selected_run=str(selected.relative_to(STAGE)), validation=scores, rows=rows), indent=2) + '\n')
    with (output / 'held-out.csv').open('w', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    for name in policies:
        group = [row for row in rows if row['policy'] == name]
        print(name, 'completed', sum(r['completed'] for r in group), '/', len(group),
              'traffic collision steps', sum(r['trafficCollisionSteps'] for r in group))
    print('Selected:', selected)


if __name__ == '__main__':
    main()
