"""Create a fresh repository tree with replacement art and no private artifacts."""
import argparse
from pathlib import Path, PurePosixPath
import shutil
import subprocess

from build_share_art import build

ROOT = Path(__file__).resolve().parents[1]
OMIT = {
    'stages/01-no-traffic/source-snapshot.zip',
    'stages/01-no-traffic/reports/stage-01-report.html',
    'common/web/assets/background.png',
    'common/web/assets/sprites.png',
    'tools/build_stage_report.py',
    'tools/print_stage_report.cjs',
    'tools/normalize_pdf_text.py',
    'tools/freeze_stage.py',
    'tools/print_submission_report.cjs',
    'stages/02-traffic/report.py',
}
SHARE_IMAGES = (
    'stages/01-no-traffic/reports/figures/',
    'submission/evidence/methods-flow.png',
    'submission/evidence/methods-flow.svg',
)
NEW_FILES = ('tools/build_share_art.py', 'tools/package_github.py')


def included(name):
    if name in OMIT or name.startswith(('course/', 'submission/report/', 'submission/github/')):
        return False
    suffix = PurePosixPath(name).suffix.lower()
    if suffix == '.pdf':
        return False
    return suffix not in {'.png', '.jpg', '.jpeg', '.svg'} or name.startswith(SHARE_IMAGES)


def write_notes(directory):
    updates = {
        'stages/01-no-traffic/README.md': [
            ('状态：已完成并归档。完整叙述见 [PDF](reports/stage-01-no-traffic-report.pdf)，\n可编辑版本见 [HTML](reports/stage-01-report.html)。此阶段不包含道路预览对照或车流训练。',
             'Stage 01 contains the archived traffic-free PPO baseline and its evaluation data. The course report is submitted separately.'),
        ],
        'stages/02-traffic/README.md': [
            ('See the [English report](stage-02-traffic-report.pdf) and [paired evidence](evaluation/held-out.csv).',
             'See the [paired evidence](evaluation/held-out.csv).'),
        ],
        'submission/evidence/README.md': [
            ('[Braking intervention screenshot](demo-guard-braking.png) and [verification record](demo-verification.json) document the video example.',
             '[Browser verification record](demo-verification.json) documents the video example.'),
        ],
    }
    for name, replacements in updates.items():
        file = directory / name
        text = file.read_text()
        for old, new in replacements:
            text = text.replace(old, new)
        file.write_text(text)
    with (directory / 'README.md').open('a') as readme:
        readme.write('\nCourse handouts, reports and screenshots accompany the separate course submission. '
                     'This repository contains implementation, models and machine-readable experimental evidence.\n')


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path, help='A new directory for the repository')
    args = parser.parse_args()
    output = args.output.resolve()
    output.mkdir(parents=True)
    names = subprocess.check_output(['git', 'ls-files', '-z'], cwd=ROOT).decode().split('\0')
    for name in sorted(set(names) | set(NEW_FILES)):
        if not name or not included(name):
            continue
        source = ROOT / name
        target = output / name
        target.parent.mkdir(parents=True, exist_ok=True)
        if source.is_symlink():
            target.symlink_to(source.readlink())
        else:
            shutil.copy2(source, target)
    build(output / 'common/web/assets')
    write_notes(output)
    print(f'Prepared clean repository at {output}')


if __name__ == '__main__':
    main()
