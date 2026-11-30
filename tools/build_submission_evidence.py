"""Render the final paired results and the training/inference diagram."""
import csv
import hashlib
import json
from pathlib import Path
from statistics import median

import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'stages/02-traffic/clean-driving/evaluation.json'
OUTPUT = ROOT / 'submission/evidence'
VARIANTS = [
    ('imitation', 'Imitation policy'),
    ('rules', 'Rule controller'),
    ('guarded-rules', 'Rule controller + guard'),
    ('guarded-imitation', 'Imitation policy + guard'),
    ('guarded-imitation-accelerate', 'Imitation steering + acceleration + guard'),
]


def results():
    data = json.loads(SOURCE.read_text())
    seeds = list(range(6300001, 6300061))
    summary = []
    for key, label in VARIANTS:
        rows = data[key]
        assert [row['seed'] for row in rows] == seeds
        contacts = sum(bool(row['trafficCollisionSteps'] or row['roadsideCollisionSteps']) for row in rows)
        clean = [row for row in rows if row['completed'] and
                 not (row['trafficCollisionSteps'] or row['roadsideCollisionSteps'])]
        times = [row['elapsed'] for row in clean]
        assert len(clean) + contacts + sum(row['truncated'] for row in rows) == len(seeds)
        summary.append((label, len(clean), len(seeds), contacts,
                        sum(row['offroad'] > 0 for row in rows),
                        median(times) if times else None, min(times) if times else None))
    with (OUTPUT / 'results-table.csv').open('w', newline='') as file:
        writer = csv.writer(file)
        writer.writerow(['driver', 'clean_finishes', 'attempts', 'attempts_with_contact',
                         'attempts_with_offroad', 'median_clean_lap_s', 'fastest_clean_lap_s'])
        writer.writerows(summary)

    standard = data['guarded-imitation']
    fast = data['guarded-imitation-accelerate']
    assert all(row['completed'] and not (row['trafficCollisionSteps'] or
               row['roadsideCollisionSteps'] or row['offroad']) for row in standard + fast)
    gains = [before['elapsed'] - after['elapsed'] for before, after in zip(standard, fast)]
    high = [
        '# Final results table', '',
        'Same 60 held-out traffic layouts for all drivers (seeds 6,300,001–6,300,060). '
        'Fixed circuit, 48 NPCs, standing start, and a 240 s timeout. '
        'The first traffic or roadside contact ends the attempt.', '',
        '| Driver | Clean finishes | Attempts with contact | Attempts off road | Median clean lap (s) | Fastest clean lap (s) |',
        '| --- | ---: | ---: | ---: | ---: | ---: |',
    ]
    for label, clean, total, contact, offroad, middle, fastest in summary:
        mid, best = ('—', '—') if middle is None else (f'{middle:.3f}', f'{fastest:.3f}')
        high.append(f'| {label} | {clean}/{total} | {contact} | {offroad} | {mid} | {best} |')
    high.extend([
        '', 'Clean completion requires zero contacts. Off-road attempts are also reported because '
        'road departure and contact are separate conditions. Lap times summarize successful clean laps only.',
        '', f'The selected configuration was faster on **{sum(g > 0 for g in gains)}/60** paired '
        f'layouts than standard guarded imitation, with a **{median(gains):.3f} s** median paired '
        'improvement. Its median was **1.925 s** above the 114.267 s empty-track lower bound. '
        'The rule controller’s median covers 33 clean laps and should not be read as a speed comparison across all 60.',
        '', 'The validation split (6,200,001–6,200,012) selected the accelerated guarded variant before '
        'evaluation. The guard itself achieved 60/60 with both rule and learned proposals. '
        'This table reports performance on one circuit and density. The guard uses full simulator state.',
        '', f'Source: [raw paired evaluations](../../{SOURCE.relative_to(ROOT).as_posix()})', '',
        f'Source SHA-256: `{hashlib.sha256(SOURCE.read_bytes()).hexdigest()}`', '',
    ])
    (OUTPUT / 'results-table.md').write_text('\n'.join(high))


def methods():
    plt.rcParams.update({'font.family': 'DejaVu Sans', 'svg.fonttype': 'none'})
    fig = plt.figure(figsize=(10.6, 4.0), facecolor='white')
    ax = fig.add_axes([0,0,1,1], xlim=(0,106), ylim=(0,40))
    ax.axis('off')
    ink, muted, line = '#172f3f', '#425963', '#647983'
    teal, pale, ochre = '#116a79', '#eef6f7', '#fff4e4'

    def box(x, y, w, title, detail, fill, edge):
        ax.add_patch(FancyBboxPatch((x, y), w, 7.8,
                     boxstyle='round,pad=0.28,rounding_size=0.65',
                     facecolor=fill, edgecolor=edge, linewidth=1))
        ax.text(x + w/2, y + 5.3, title, ha='center', va='center', color=ink,
                fontsize=10.1, fontweight='bold')
        ax.text(x + w/2, y + 2.35, detail, ha='center', va='center', color=muted, fontsize=8)

    def arrow(x1, y1, x2, y2, style='-'):
        ax.annotate('', (x2,y2), (x1,y1), arrowprops={
            'arrowstyle':'-|>', 'lw':1.25, 'color':line, 'linestyle':style,
            'shrinkA':0, 'shrinkB':0})

    ax.text(3, 36.8, 'Training and live driving', color=ink, fontsize=19, fontweight='bold')
    ax.text(3, 33.6, 'OFFLINE TRAINING', color=teal, fontsize=9, fontweight='bold')
    box(3, 23.4, 28, 'Rule controller', '350 demonstration layouts', pale, '#91b6bf')
    box(39, 23.4, 28, '203 clean laps', '236,685 state–action pairs', pale, '#91b6bf')
    box(75, 23.4, 28, 'Train the actor', 'PPO initialization + imitation', pale, '#91b6bf')
    arrow(31.5,27.3,38.5,27.3)
    arrow(67.5,27.3,74.5,27.3)
    ax.text(3, 19, 'LIVE DRIVING · ONE DECISION EVERY 0.1 S', color=teal, fontsize=9, fontweight='bold')
    box(3, 9.1, 21, '23 state inputs', 'Vehicle, road and traffic', '#f3f6f8', '#a8b8c3')
    box(29, 9.1, 21, 'Learned steering', 'Propose acceleration', pale, '#91b6bf')
    box(55, 9.1, 22, 'Simulate a stop', 'Check proposal or alternatives', ochre, '#bb9058')
    box(82, 9.1, 21, 'Execute action', 'Advance six physics steps¹', '#f3f6f8', '#a8b8c3')
    for left, right in [(24.5,28.5),(50.5,54.5),(77.5,81.5)]:
        arrow(left,13,right,13)
    ax.plot([89,89,39.5],[23,21,21], '--', color=line, lw=1.15)
    arrow(39.5,21,39.5,17.35,'--')
    ax.plot([92.5,92.5,13.5],[8.65,5.3,5.3], color=line, lw=1.2)
    arrow(13.5,5.3,13.5,8.65)
    ax.text(53, 3.8, 'Observe the next state', fontsize=8, color=muted, ha='center')
    ax.text(3, 1, '¹ Ends early at a collision, the finish, or the time limit.', fontsize=7.5, color=muted)
    fig.savefig(OUTPUT / 'methods-flow.svg')
    fig.savefig(OUTPUT / 'methods-flow.png', dpi=230)
    plt.close(fig)


if __name__ == '__main__':
    OUTPUT.mkdir(parents=True, exist_ok=True)
    results()
    methods()
