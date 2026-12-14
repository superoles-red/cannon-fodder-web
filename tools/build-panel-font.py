"""Regenerate the compact RU/EN lettering for the mobile controls with fonttools."""
from pathlib import Path
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen

# Hand-set shapes, one hex mask per scanline. The original game's bitmap
# panels, badges, names, scores and emblems remain separate canvas surfaces.
patterns = """
AА 0e11111f111111
BВ 1e11111e11111e
CС 0f10101010100f
D 1e11111111111e
EЕ 1f10101e10101f
F 1f10101e101010
G 0f10101711110f
HН 1111111f111111
I 07020202020207
J 0702020202120c
KК 11121418141211
L 1010101010101f
MМ 111b1515111111
N 11191915131311
OО 0e11111111110e
PР 1e11111e101010
Q 0e11111115120d
R 1e11111e141211
S 0f10100e01011e
TТ 1f040404040404
U 1111111111110e
V 111111110a0a04
W 11111115151b11
XХ 11110a040a1111
Y 11110a04040404
Z 1f01020408101f
Б 1f10101e11111e
Г 1f101010101010
Д 0e0a0a0a12121f11
Ё 0a001f101e101f
Ж 49492a1c2a4949
З 1e01010e01011e
И 11111315191111
Й 0a041113151911
Л 0f090909090911
П 1f111111111111
У 1111110f01010e
Ф 043e4949493e04
Ц 2222222222223f01
Ч 1111110f010101
Ш 4949494949497f
Щ 929292929292ff01
Ъ 3010101e11111e
Ы 41414179454579
Ь 1010101e11111e
Э 1e01010f01011e
Ю 4e51517151514e
Я 0f11110f050911
0 0e11131519110e
1 02060202020207
2 1e01010e10101f
3 1e01010e01011e
4 02060a121f0202
5 1f10101e01011e
6 0e10101e11110e
7 1f010204080808
8 0e11110e11110e
9 0e11110f01010e
! 01010101010001
? 0e110102040004
. 00000000000001
, 0000000000010102
: 00010000000100
· 00000003030000
- 00000007000000
–— 0000001f000000
+ 0004041f040400
× 00110a040a1100
/ 01010204081010
' 01010100000000
( 01020202020201
) 02010101010102
"""
rows = {'.notdef': [], 'space': []}
cmap = {32: 'space', 160: 'space'}
for line in patterns.strip().splitlines():
    letters, bits = line.split()
    name = 'uni%04X' % ord(letters[0])
    rows[name] = bytes.fromhex(bits)
    for char in letters + letters.lower():
        cmap[ord(char)] = name

font = FontBuilder(1000, isTTF=True)
font.setupGlyphOrder(list(rows))
font.setupCharacterMap(cmap)
glyphs, metrics = {}, {}
for name, glyph in rows.items():
    pen = TTGlyphPen(None)
    width = max(glyph, default=7).bit_length()
    for row, mask in enumerate(glyph):
        for col in range(width):
            if not mask & (1 << (width-1-col)):
                continue
            x, y = col*100, 600-row*100
            pen.moveTo((x,y))
            pen.lineTo((x,y+100))
            pen.lineTo((x+100,y+100))
            pen.lineTo((x+100,y))
            pen.closePath()
    glyphs[name] = pen.glyph()
    metrics[name] = ((width+1)*100, 0)

font.setupGlyf(glyphs)
font.setupHorizontalMetrics(metrics)
font.setupHorizontalHeader(ascent=850, descent=-150)
font.setupOS2(sTypoAscender=850, sTypoDescender=-150, usWinAscent=850,
              usWinDescent=150, sCapHeight=700, sxHeight=700)
font.setupNameTable({'familyName': 'CF Panel', 'styleName': 'Regular'})
font.setupPost()
font.font.recalcTimestamp = False
font.font['head'].created = font.font['head'].modified = 3827520000
font.font.flavor = 'woff'
font.save(Path(__file__).resolve().parents[1] / 'web' / 'panel.woff')
