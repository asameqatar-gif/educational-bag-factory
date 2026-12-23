"""يجمع صور شرائح كل عرض (اسم-1.webp، اسم-2.webp…) في صورة واحدة مكدّسة عموديًا، 1280×720 للشريحة.
الاستخدام: python3 tools/pack_slides.py <مجلد صور الشرائح المفردة> site/slides"""
import collections,glob,os,re,sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
SRC,OUT=sys.argv[1:3]
decks=collections.defaultdict(dict)
for f in glob.glob(SRC+'/*.webp'):
    m=re.match(r'(.*)-(\d+)\.webp',os.path.basename(f));decks[m[1]][int(m[2])]=f
def pack(k):
    d=decks[k];out=Image.new('RGB',(1280,720*len(d)))
    for n in range(1,len(d)+1):
        im=Image.open(d[n]).convert('RGB')
        out.paste(im if im.size==(1280,720) else im.resize((1280,720)),(0,720*(n-1)))
    out.save(f'{OUT}/{k}.webp',quality=88);return k,len(d)
with ThreadPoolExecutor(4) as p:print(dict(p.map(pack,decks)))
