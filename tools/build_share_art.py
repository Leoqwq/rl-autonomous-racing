"""Draw original geometric demo art using the existing collision atlas bounds."""
import argparse
from pathlib import Path
import re

from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'common/game/upstream/racer-common-audit.js'
SLOT = re.compile(r'(\w+):\s*\{ x:\s*(\d+), y:\s*(\d+), w:\s*(\d+), h:\s*(\d+) \}')


def draw_sprite(name, width, height):
    image = Image.new('RGBA', (width, height))
    draw = ImageDraw.Draw(image)

    def box(coords, color):
        x1, y1, x2, y2 = coords
        draw.rectangle((x1 * width, y1 * height, x2 * width, y2 * height), fill=color)

    def polygon(coords, color):
        draw.polygon([(x * width, y * height) for x, y in coords], fill=color)

    if name.startswith(('PLAYER', 'CAR', 'TRUCK', 'SEMI')):
        paint = '#f1b43c' if name.startswith('PLAYER') else '#41afc1'
        box((.09, .58, .23, .99), '#1a2633')
        box((.77, .58, .91, .99), '#1a2633')
        polygon([(.02,.57),(.22,.06),(.77,.06),(.98,.57),(.94,.86),(.06,.86)], paint)
        polygon([(.20,.48),(.30,.16),(.70,.16),(.80,.48)], '#273d56')
        box((.14,.58,.30,.69), '#ea6266')
        box((.70,.58,.86,.69), '#ea6266')
        box((.33,.75,.67,.88), '#1b2e41')
    elif name.startswith('BILLBOARD'):
        box((.45,.40,.55,1), '#43546b')
        box((.04,.05,.96,.68), '#203347')
        polygon([(.28,.35),(.52,.13),(.74,.35),(.52,.58)], '#f1b43c')
    elif name.startswith(('BOULDER', 'COLUMN', 'STUMP')):
        polygon([(.01,.92),(.20,.45),(.36,.10),(.79,.19),(.99,.92)], '#455966')
        polygon([(.01,.92),(.36,.10),(.69,.58),(.54,.92)], '#74858b')
    else:
        box((.45,.50,.55,1), '#725949')
        polygon([(.5,.00),(.96,.81),(.04,.81)], '#237674')
        polygon([(.5,.00),(.50,.81),(.04,.81)], '#32958e')
    return image


def build(directory):
    directory.mkdir(parents=True, exist_ok=True)
    source = SOURCE.read_text()
    slots = SLOT.findall(source.split('var SPRITES = {', 1)[1].split('};', 1)[0])
    assert len(slots) == 34, len(slots)
    atlas = Image.new('RGBA', (1500, 1500))
    for name, x, y, width, height in slots:
        atlas.paste(draw_sprite(name, int(width), int(height)), (int(x), int(y)))
    atlas.save(directory / 'sprites.png')
    background = Image.new('RGBA', (1290, 1470))
    sky = ImageDraw.Draw(background)
    for line in range(480):
        t = line / 479
        fill = tuple(round(a + t * (b - a)) for a, b in zip((49, 105, 163), (187, 228, 221)))
        sky.line((5, 495 + line, 1284, 495 + line), fill=fill)
    for offset in (5, 645):
        sky.polygon([(offset+x, y) for x,y in [(0,257),(92,179),(178,221),(325,113),(469,205),(551,169),(639,257),(639,479),(0,479)]], fill='#628588')
        sky.polygon([(offset+x, y) for x,y in [(0,1303),(115,1250),(236,1310),(401,1229),(530,1284),(639,1303),(639,1464),(0,1464)]], fill='#336d67')
    background.save(directory / 'background.png')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    build(parser.parse_args().output)
