"""Evaluate the rule controller and two PPO policies on the same 30 scenarios."""
from pathlib import Path
import json
from statistics import mean, median
import sys

import torch

STUDY = Path(__file__).resolve().parent
ZERO_STUDY = STUDY.parent / 'zero-collision'
sys.path.insert(0, str(ZERO_STUDY))
from run import TEST, PPO, environment
from evaluation import evaluate


def summarize(rows):
    laps = [r for r in rows if r['completed']]
    totals = [sum(r['action_counts'][i] for r in rows) for i in range(3)]
    collision_final_second = [r['pre_collision_action_counts'] for r in rows
                              if 'pre_collision_action_counts' in r and r['trafficCollisionSteps']]
    return dict(
        clean_laps=len(laps), attempts=len(rows),
        traffic_failures=sum(r['trafficCollisionSteps'] > 0 for r in rows),
        roadside_failures=sum(r['roadsideCollisionSteps'] > 0 for r in rows),
        timeouts=sum(r['timeout'] for r in rows),
        median_clean_seconds=median(r['elapsed'] for r in laps) if laps else None,
        mean_progress=mean(min(r['progress'], 1) for r in rows),
        max_progress=max(min(r['progress'], 1) for r in rows),
        throttle_coast_brake=totals,
        final_second_before_traffic_contact=(
            [sum(counts[i] for counts in collision_final_second) for i in range(3)]
            if collision_final_second else None
        ),
    )


def load_ppo_runs():
    env = environment()
    policies = {'PPO collision-only': 'seed51', 'PPO with approach cost': 'seed51-risk'}
    rows = {}
    try:
        for name, folder in policies.items():
            model = PPO.load(ZERO_STUDY / 'runs' / folder / 'best.zip', device='cpu')
            results = []
            for seed in TEST:
                metrics, trace = evaluate(model, env, capture=True, scenario_seed=seed)
                counts = [0, 0, 0]
                final_counts = [0, 0, 0]
                for index, entry in enumerate(trace):
                    pedal = entry['action'] % 3
                    counts[pedal] += 1
                    if index >= len(trace) - 10:
                        final_counts[pedal] += 1
                results.append(dict(scenario_seed=seed, timeout=metrics['TimeLimit.truncated'],
                                    action_counts=counts, pre_collision_action_counts=final_counts, **metrics))
            rows[name] = results
    finally:
        env.close()
    return rows


def main():
    torch.set_num_threads(1)
    rules = json.loads((STUDY / 'rules-evaluation.json').read_text())
    rows = {'Rule controller': [
        {**row, 'scenario_seed': row['seed'], 'timeout': row['truncated'],
         'action_counts': row['actionCounts']} for row in rules
    ]} | load_ppo_runs()
    for group in rows.values():
        assert [r['scenario_seed'] for r in group] == TEST
        assert all(not r['completed'] or not (r['trafficCollisionSteps'] or r['roadsideCollisionSteps']) for r in group)
    summary = {name: summarize(group) for name, group in rows.items()}
    output = {'summary': summary, 'scenarios': rows}
    (STUDY / 'comparison.json').write_text(json.dumps(output, indent=2) + '\n')
    print(json.dumps(summary, indent=2))


if __name__ == '__main__':
    main()
