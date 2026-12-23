import sys,re,subprocess
sys.path.insert(0,'/home/user/educational-bag-factory/workers/extract')
from arabic_pdf import extract
N=str.maketrans({'ی':'ي','ھ':'ه','ک':'ك','ە':'ه'})
def vocab(path):
    V=set()
    for p in extract(path):
        t=getattr(p,'text','') or ''
        for w in re.findall(r'[\u0600-\u06FF]+',t.translate(N)): V.add(re.sub(r'[\u064B-\u0652\u0640]','',w))
    return V
PAIRS=[('ال','لا'),('أل','لأ'),('إل','لإ'),('آل','لآ')]
def cands(w):
    out={w}
    for a,b in PAIRS:
        for x in list(out):
            idx=[m.start() for m in re.finditer(a,x)]
            for i in idx: out.add(x[:i]+b+x[i+2:])
            # all occurrences
            out.add(x.replace(a,b))
    return out
def fixline(l,V):
    def f(m):
        w=m.group(0); bare=re.sub(r'[\u064B-\u0652\u0640]','',w)
        if bare in V: return w
        for c in sorted(cands(w),key=len):
            if re.sub(r'[\u064B-\u0652\u0640]','',c) in V: return c
        return w
    return re.sub(r'[\u0600-\u06FF]+',f,l)
def run(path):
    V=vocab(path)
    raw=subprocess.run(['pdftotext','-layout',path,'-'],capture_output=True,text=True).stdout
    raw=re.sub(r'[\u200e\u200f\u202a-\u202e\u200b]','',raw)
    return "\n".join(fixline(l,V) for l in raw.splitlines())
if __name__=='__main__': print(run(sys.argv[1]))
