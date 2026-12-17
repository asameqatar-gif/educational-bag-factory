import json,sys,re,os
sys.path.insert(0,'/tmp/w'); from qfrag import frag
D='/tmp/w/data'; OUT=sys.argv[1] if len(sys.argv)>1 else '/tmp/w/site/data'
def load(n):
    ns={}; exec(open(f'{D}/{n}.py').read(),ns); return ns
def wahy(lst):
    out=[]
    for w in lst:
        if w[0]=='a':
            t,_=frag(w[1],w[2],w[3]); t=t.lstrip('۞')
            out.append({'k':'ayah','text':t,'ref':w[4],'s':w[1],'a':w[2]})
        else: out.append({'k':'hadith','text':w[1],'src':w[2]})
    return out
tracks={}
for key,name,stage,img in [('sp','الصدق','المرحلة الابتدائية','sp'),('su','الصدق','المراحل العليا','su'),('wf','الوفاء','المرحلة الابتدائية','wf')]:
    c=load(f'{key}_cov')['COV']; s=load(f'{key}_st')
    weeks=[]
    for i,(wk,dom,title,tag,plant) in enumerate(c):
        st=s['ST'][i]; talk=st['talk'] if isinstance(st['talk'],list) else [st['talk']]
        weeks.append({'n':i+1,'week':wk,'domain':dom,'title':title,'tagline':tag,'plant':plant,'play':st['play'],'game':st['game'],'url':s['U'][i],
          'talk':talk,'wahy':wahy(st['wahy']),'live':st['live'],'msg':st['msg'],'img':f'img/{img}{i+1}.jpg'})
    tracks[key]={'value':name,'stage':stage,'weeks':weeks}
lt=load('letters')
letters=[]
for L in lt['L']:
    b=[]
    for x in L['b']:
        if x[0]=='a': t,_=frag(x[1],x[2],x[3]); b.append({'k':'ayah','text':t,'ref':x[4]})
        elif x[0]=='h': b.append({'k':'hadith','text':x[1],'src':x[2]})
        else: b.append({'k':x[0],'text':x[1]})
    letters.append({'n':L['n'],'t':L['t'],'intro':lt['INTRO'],'b':b})
json.dump({'tracks':tracks,'letters':letters},open(f'{OUT}/guides.json','w'),ensure_ascii=False,separators=(',',':'))
print(os.path.getsize(f'{OUT}/guides.json'))
