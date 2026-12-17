import os, glob, json, re, sys
sys.path.insert(0,'/home/user/sidq')
from conv import walk
import docx
ROOT="/mnt/project-files/1- قيمة الصدق"
ST={'p13':'المرحلة الإبتدائية (١-٣)','p46':'المرحلة الإبتدائية (٤-٦)','mid':'المرحلة الإعدادية','sec':'المرحلة الثانوية'}
TY=[('الطابور','assembly'),('احتياط','sub'),('مكتبية','lib'),('إذاعة','radio'),('الاستراحة','break')]
def kind(b):
    if 'إذاعة' in b: return 'radio'
    for k,t in TY:
        if k in b: return t
def norm(blocks):
    title=None; secs=[]; cur=None
    for b in blocks:
        if b[0] in ('b','h') and title is None: title=b[1]; continue
        if b[0] in ('b','h'):
            cur={'t':b[1],'rows':[]}; secs.append(cur); continue
        if cur is None: cur={'t':'','rows':[]}; secs.append(cur)
        if b[0]=='table':
            for r in b[1]:
                r=[c for c in r if c is not None]
                if len(r)>=2 and r[0]!=r[1]: cur['rows'].append([r[0],"\n".join(x for x in r[1:] if x)])
                else: cur['rows'].append(['',r[0]])
        else: cur['rows'].append(['',b[1]])
    return title, secs
out={}
missing=[]
for sid,sd in ST.items():
    for w in range(1,9):
        d=f"{ROOT}/{sd}/الأسبوع {'١٢٣٤٥٦٧٨'[w-1]}"
        acts={}
        for f in sorted(glob.glob(d+'/*.docx')):
            k=kind(os.path.basename(f))
            title,secs=norm(walk(docx.Document(f)))
            acts[k]={'kind':title,'secs':secs,'file':os.path.relpath(f,ROOT)}
        out.setdefault(sid,{})[w]=acts
        for k in ['assembly','sub','lib','break']:
            if k not in acts: missing.append((sid,w,k))
json.dump(out,open('acts.json','w'),ensure_ascii=False)
print('missing',missing)
print(os.path.getsize('acts.json'))
