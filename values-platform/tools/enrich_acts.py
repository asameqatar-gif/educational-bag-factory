"""يضيف إلى site/data: حصص PDF الأربع، روابط مرفقات كل نشاط، بيانات الشرائح، وملف الاستزادة.
الاستخدام: python3 tools/enrich_acts.py <مجلد قيمة الصدق> <مجلد صور الشرائح>"""
import glob,json,os,re,sys
import docx
H=os.path.dirname(os.path.abspath(__file__));B=os.path.dirname(H);D=B+'/site/data/'
sys.path.insert(0,H)
from qfrag import frag
ROOT=sys.argv[1].rstrip('/')+'/';SL=sys.argv[2]
W='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}';RID='{http://schemas.openxmlformats.org/officeDocument/2006/relationships}id'
def verse(t): return re.sub(r'\{(\d+):(\d+)\|([^}]+)\}',lambda m:'﴿'+frag(int(m[1]),int(m[2]),m[3])[0].lstrip('۞ ')+'﴾',t)
def links(path):
    d=docx.Document(path);out=[]
    def one(par):
        prev=None
        for el in par.iter(W+'hyperlink',W+'r'):
            if el.tag==W+'r':
                if el.getparent().tag!=W+'hyperlink' and ''.join(x.text or '' for x in el.iter(W+'t')).strip(): prev=None
                continue
            r=el.get(RID)
            if not r or r not in d.part.rels: continue
            u=d.part.rels[r].target_ref;t=''.join(x.text or '' for x in el.iter(W+'t'))
            if prev and prev[1]==u: prev[0]+=t
            else: prev=[t,u];out.append(prev)
    for p in d.element.body.iter(W+'p'): one(p)
    res={}
    for t,u in out:
        t=re.sub(r'\s+',' ',t).strip(' .،:-–')
        if not u.startswith('https://') : u=u.replace('http://','https://') if u.startswith('http://') else ''
        if not u: continue
        k=re.sub(r'\?.*','',u) if 'drive.google' in u else u
        bad=lambda s:not s or s.startswith('http')
        if k not in res: res[k]=[t,u]
        elif bad(res[k][0]) and not bad(t): res[k][0]=t
    return [{'t':('' if a.startswith('http') else a),'u':u} for a,u in res.values()]
ns={};exec(open(B+'/source/p13_pdf.py',encoding='utf-8').read(),ns)
acts={s:json.load(open(D+f'acts-{s}.json')) for s in ['p13','p46','mid','sec']}
for (w,k),a in ns['A'].items():
    a=dict(a);lk=a.pop('links');a={x:verse(y) for x,y in a.items()};a['links']=[{'t':t,'u':u} for t,u in lk]
    acts['p13'][w][k]=a
n=0
for s,ws in acts.items():
    for w,ts in ws.items():
        for k,a in ts.items():
            if a['src'].endswith('.docx'): a['links']=links(ROOT+a['src'])
            n+=len(a['links'])
            if not a['links']: a.pop('links')
            m=len(glob.glob(f'{SL}/{s}-{w}-{k}-*.webp'))
            if m: a['slides']=m
    json.dump(ws,open(D+f'acts-{s}.json','w'),ensure_ascii=False,separators=(',',':'))
ns={};exec(open(B+'/source/enrich.py',encoding='utf-8').read(),ns)
json.dump({'books':[dict(zip('tanu',b)) for b in ns['BOOKS']],'stories':[dict(zip(['t','p','m','s','u'],b)) for b in ns['STORIES']],'banks':[dict(zip('tau',b)) for b in ns['BANKS']],'kids':[dict(zip('tan',b)) for b in ns['KIDS']],'videos':[dict(zip('tau',b)) for b in ns['VIDEOS']],'sites':[dict(zip('tau',b)) for b in ns['SITES']]},open(D+'library.json','w'),ensure_ascii=False,separators=(',',':'))
print('links',n)
