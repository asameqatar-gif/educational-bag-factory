import json,re
a=json.load(open('acts.json'))
F={'title':['عنوان النشاط','عنوان الفقرة','عنوان الكتاب / النشاط','عنوان نشاط الاستراحة'],
 'level':['المستوى المستهدف'],'week':['الأسبوع / التاريخ'],'aud':['الفئة المستهدفة'],'resp':['المسؤول / المنفذ'],
 'summary':['ملخص النشاط','ملخّص النّشاط','ملّخص النشاط','ملخّص النشاط','ملخص النّشاط'],'std':['المعايير'],'goals':['الأهداف'],
 'tools':['الوسائل / المواد المطلوبة'],'strat':['الاستراتيجيات المستخدمة'],'time':['المدة الزمنية','المدّة الزّمنيّة','الوقت المطلوب'],
 'before':['قبل بدء النشاط','قبل بدء الطّابور','قبل بدء النّشاط'],'steps':['خطوات النّشاط','محتوى الطّابور','خطوات التنفيذ','خطوات نشاط القراءة'],
 'behav':['السلوك المطلوب من الطالب اليوم'],'book':['ملخص الكتاب المرتبط بالقيمة'],'notes':['ملاحظات إضافية'],'value':['القيمة المستهدفة']}
def nk(s): return re.sub(r'[\u064B-\u0652\u0640]','',re.sub(r'\s+',' ',s)).strip()
LK={}
for f,ks in F.items():
    for k in ks: LK[nk(k)]=f
def field(k):
    k=nk(k)
    for kk,f in LK.items():
        if k.startswith(kk): return f
out={}; unk=set()
for s,ws in a.items():
  for w,acts in ws.items():
    for typ,x in acts.items():
      d={'extra':[]}
      for sec in x['secs']:
        for k,v in sec['rows']:
          f=field(k) if k else None
          if f: d[f]=(d[f]+"\n"+v) if f in d and f!='title' else d.get(f,v) if f=='title' else v
          else:
            d['extra'].append([k,v]);
            if k: unk.add(k[:30])
      if not d['extra']: del d['extra']
      d.pop('value',None); d.pop('week',None)
      d['src']=x['file']
      out.setdefault(s,{}).setdefault(w,{})[typ]=d
# fill p13 wk5 assembly from p46
out['p13']['5']['assembly']=dict(out['p46']['5']['assembly'])
json.dump(out,open('acts2.json','w'),ensure_ascii=False,separators=(',',':'))
import os;print(os.path.getsize('acts2.json'),unk)
for s in out:
  print(s,[ (w,{t:out[s][w][t].get('title','—')[:25] for t in out[s][w]}) for w in ['1']])
