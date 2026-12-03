#!/usr/bin/env python3
"""Builds the dice-skin strips and chest strips from the raw art packs and writes js/skins-data.js.
Run it only when you add or change a pack (the generated PNGs are already in assets/img/skins and assets/img/chests).
  python3 tools/make_skins.py /path/to/folder-with-the-unzipped-packs
Each skin becomes ONE png: six square faces side by side (face 1 to face 6). The game slices it with CSS."""
import os, sys, json
from PIL import Image
P = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/packs'
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'assets/img/skins'); os.makedirs(OUT, exist_ok=True)
SK = []   # {id, name, r (c/u/r/e/l), px (pixel art?), pack}

def load(p): return Image.open(os.path.join(P, p)).convert('RGBA')
def square(im):
    s = max(im.size); o = Image.new('RGBA', (s, s), (0, 0, 0, 0)); o.paste(im, ((s - im.width) // 2, (s - im.height) // 2)); return o
def add(sid, name, rar, px, pack, faces):
    faces = [square(f) for f in faces]; s = max(f.width for f in faces)
    strip = Image.new('RGBA', (s * 6, s), (0, 0, 0, 0))
    for i, f in enumerate(faces): strip.paste(f.resize((s, s), Image.NEAREST), (i * s, 0))
    strip.save(os.path.join(OUT, sid + '.png'), optimize=True)
    SK.append({'id': sid, 'name': name, 'r': rar, 'px': px, 'pack': pack})
def row(img, x0, y0, w, h, n=6): return [img.crop((x0 + i * w, y0, x0 + (i + 1) * w, y0 + h)) for i in range(n)]
def col(img, x0, y0, w, h, n=6): return [img.crop((x0, y0 + i * h, x0 + w, y0 + (i + 1) * h)) for i in range(n)]

# Pixel Dice Pack (CC0): 16px faces, 4 colours per block, two blocks
pdp = load('PixelDicePack/PixelDicePack/PixelDicePack.png'); X = [1, 33, 65, 97]
Y1 = [1, 18, 35, 52, 70, 87]; Y2 = [104, 121, 138, 155, 173, 190]
def pdp_faces(c, ys): return [pdp.crop((X[c], y, X[c] + 16, y + 16)) for y in ys]
add('px_red', 'Pixel Red', 'c', 1, 'PixelDicePack', pdp_faces(0, Y1)); add('px_blue', 'Pixel Blue', 'c', 1, 'PixelDicePack', pdp_faces(1, Y1))
add('px_ink', 'Pixel Ink', 'c', 1, 'PixelDicePack', pdp_faces(2, Y1)); add('px_bone', 'Pixel Bone', 'c', 1, 'PixelDicePack', pdp_faces(3, Y1))
add('px_sun', 'Pixel Sun', 'c', 1, 'PixelDicePack', pdp_faces(0, Y2)); add('px_moss', 'Pixel Moss', 'c', 1, 'PixelDicePack', pdp_faces(1, Y2))
add('px_plum', 'Pixel Plum', 'u', 1, 'PixelDicePack', pdp_faces(2, Y2)); add('px_honey', 'Honeycomb', 'u', 1, 'PixelDicePack', pdp_faces(3, Y2))
# Snoblin, Dice_1 top dice, "dice" folder sheets
add('slate', 'Slate', 'c', 1, 'Snoblin', [load(f'Snoblin_Pixel_Dice_FREE/Dice Normal/Individual Dice/dice_{i}_normal.png') for i in range(1, 7)])
add('frost', 'Frostbite', 'c', 1, 'Dice_1', [load(f'Dice_1/Dice/TopDice/Die{i}.png') for i in range(1, 7)])
add('snow', 'Snowdrift', 'c', 1, 'dice', row(load('dice/dice_32x32.png'), 0, 0, 32, 32))
add('suits', 'Suits', 'e', 1, 'dice', row(load('dice/dice_suits_32x32.png'), 0, 0, 32, 32))
add('porcelain', 'Porcelain', 'r', 0, 'dice', row(load('dice/dice_80x80.png'), 0, 0, 80, 80))
add('candy', 'Candy', 'r', 0, 'dice', row(load('dice/dice_colors_flat_33x33.png'), 0, 0, 33, 33))
add('jelly', 'Jelly', 'r', 1, 'dice', row(load('dice/dice_colors_27x28.png'), 0, 0, 27, 28))
add('prism', 'Prism', 'l', 0, 'dice', row(load('dice/dice_colors_45x48.png'), 0, 0, 45, 48))
# Cute Dice (DANI MACCARI): pips and numbers, white and pink
for c, nm in (('White', 'Cloud'), ('Pink', 'Blossom')):
    im = load(f'CuteDice_-_AssetPack_v1.0/CuteDice - AssetPack_v1.0/PixelDice_{c}.png')
    add('cute_' + c.lower(), nm, 'u', 1, 'CuteDice', row(im, 0, 0, 28, 28)); add('cute_num_' + c.lower(), nm + ' Numerals', 'u', 1, 'CuteDice', row(im, 0, 28, 28, 28))
# Glossy 60px sets
g9 = load('DiceSprites1/ColorDice1d9.png')
for i, (sid, nm, rar) in enumerate([('g_blue', 'Blueberry', 'u'), ('g_green', 'Lime', 'u'), ('g_pink', 'Bubblegum', 'r'), ('g_red', 'Strawberry', 'u'), ('g_silver', 'Silver Gloss', 'r'), ('g_gold', 'Lemon', 'r')]):
    add(sid, nm, rar, 0, 'DiceSprites1', row(g9, 0, i * 60, 60, 60))
misc = load('DiceSprites1/MiscDice1.png')
for i, (sid, nm, rar) in enumerate([('chrome', 'Chrome', 'r'), ('obsidian', 'Obsidian', 'r'), ('o_red', 'Ember Orbs', 'e'), ('o_amber', 'Amber Orbs', 'e'), ('o_green', 'Verdant Orbs', 'e'), ('o_blue', 'Azure Orbs', 'e'), ('o_violet', 'Violet Orbs', 'e'), ('stars', 'Starlight', 'l'), ('bones', 'Bonecaller', 'l')]):
    add(sid, nm, rar, 0, 'DiceSprites1', row(misc, 0, i * 60, 60, 60))
uno = load('DiceSprites1/UnoInspiredDice1.png'); one = load('DiceSprites1/OneO_Dice.png')
for c, (nm, k) in enumerate([('Green', 'green'), ('Blue', 'blue'), ('Red', 'red'), ('Yellow', 'yellow')]):
    add('lens_' + k, 'Lens ' + nm, 'u', 0, 'DiceSprites1', col(uno, c * 60, 0, 60, 60)); add('num_' + k, 'Numeral ' + nm, 'r', 0, 'DiceSprites1', col(one, c * 60, 0, 60, 60))
# Battle pass exclusives: recolours of existing strips (hue shifted). 'pass' = the pass level that gives the skin. They never drop from chests.
def recolour(src, sid, name, rar, shift, lvl, px=0):
    im = Image.open(os.path.join(OUT, src + '.png')).convert('RGBA'); a = im.getchannel('A'); h, sat, v = im.convert('RGB').convert('HSV').split()
    h = h.point(lambda x: (x + shift) % 256); out = Image.merge('HSV', (h, sat, v)).convert('RGB').convert('RGBA'); out.putalpha(a)
    out.save(os.path.join(OUT, sid + '.png'), optimize=True); SK.append({'id': sid, 'name': name, 'r': rar, 'px': px, 'pack': 'DiceSprites1 (recolour)', 'pass': lvl})
recolour('g_green', 'p_aqua', 'Aqua Gloss', 'r', 43, 10); recolour('g_blue', 'p_violet', 'Violet Gloss', 'e', 22, 20); recolour('g_red', 'p_sunset', 'Sunset Gloss', 'e', 14, 30)
recolour('o_green', 'p_mint', 'Mint Orbs', 'e', 30, 40); recolour('g_gold', 'p_rose', 'Rose Gold', 'l', -32, 50)
json.dump(SK, open('/tmp/skins.json', 'w'))
# Chests: per tier 5 idle frames + 5 opening frames, each 48x32, as one 480x32 strip
CH = os.path.join(ROOT, 'assets/img/chests'); os.makedirs(CH, exist_ok=True)
def chest(sheet, r, name):
    im = Image.open(os.path.join(P, 'Animated_Chests/Animated Chests', sheet)).convert('RGBA'); s = Image.new('RGBA', (480, 32), (0, 0, 0, 0))
    for k in range(5):
        s.paste(im.crop((k * 48, r * 32, k * 48 + 48, r * 32 + 32)), (k * 48, 0)); s.paste(im.crop((k * 48, (r + 1) * 32, k * 48 + 48, (r + 1) * 32 + 32)), ((5 + k) * 48, 0))
    s.save(os.path.join(CH, name + '.png'), optimize=True)
chest('Chests.png', 0, 'wood'); chest('Chests.png', 2, 'iron'); chest('Chests.png', 4, 'royal'); chest('Chests.png', 6, 'frost'); chest('Chests_Snow.png', 4, 'gilded')
# the data file the game reads
with open(os.path.join(ROOT, 'js/skins-data.js'), 'w') as f:
    f.write('"use strict";\n/* GENERATED by tools/make_skins.py. Do not edit by hand. One entry per collectible dice skin.\n   r = rarity (c common, u uncommon, r rare, e epic, l legendary)   px = pixel art (drawn with sharp pixels) */\nconst SKINS = ' + json.dumps(SK, separators=(',', ':')).replace('},{', '},\n  {') + ';\n')
print(len(SK), 'skins')
