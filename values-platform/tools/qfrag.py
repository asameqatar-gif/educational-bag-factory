import json,re,unicodedata
Q=json.load(open('__import__('os').environ.get('QURAN_JSON','/tmp/w/q/package/dist/quran.json')'))
OPEN=str.maketrans({'\u065E':'\u08F1','\u0657':'\u08F0','\u0656':'\u08F2'})
def sk(w):
    w=''.join(c for c in w if not unicodedata.combining(c) and unicodedata.category(c)[0]=='L')
    w=re.sub('[اأإآٱءئؤىٰـۥۦ]','',w.replace('ي','ى').replace('ة','ه'))
    w=w.replace('ى','ي')
    return w.replace('ي','')  # ya often elided (e.g. ابرهيم)
def frag(s,a,f):
    v=Q[s-1]['verses'][a-1]['text']; ws=v.split()
    ks=[sk(x) for x in ws]; fk=[sk(x) for x in f.split()]
    F=''.join(fk)
    for i in range(len(ws)):
      for j in range(i+1,len(ws)+1):
        if ''.join(ks[i:j])==F:
            out=' '.join(ws[i:j])
            return re.sub(r'[\u06D6-\u06DC\u06DE\u06E9]+$','',out).strip().translate(OPEN), Q[s-1]['name']
    raise Exception(f'nomatch {s}:{a} {f} | {v}')
if __name__=='__main__':
    import sys
    for m in ['sp','su','wf']:
        ns={}; exec(open(f'/tmp/w/data/{m}_st.py').read(),ns)
        for st in ns['ST']:
            for w in st['wahy']:
                if w[0]=='a': print(m,w[4],frag(w[1],w[2],w[3]))
