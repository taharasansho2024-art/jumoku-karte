# PDFに埋め込む日本語フォントを作る。使い方：python make-font.py 元のttf 出力ttf
import sys

from fontTools import subset
from fontTools.ttLib import TTFont

font = TTFont(sys.argv[1])
# 文字は減らさない（減らしても1割しか軽くならず、人名の字が欠ける）。PDFで使わない表だけを落とす
subsetter = subset.Subsetter(subset.Options(layout_features=[], hinting=False, notdef_outline=True))
subsetter.populate(unicodes=font.getBestCmap())
subsetter.subset(font)
# 1文字ごとのデータを4バイト境界に揃える。
# 揃えないと、fontkit がPDF用に文字を抜き出すとき位置がずれ、文字が消えたPDFがエラーなしでできる
font['glyf'].padding = 4
font.save(sys.argv[2])
