import json, re
acts=json.load(open('acts2.json'))
NUM=['الأول','الثاني','الثالث','الرابع','الخامس','السادس','السابع','الثامن']
prim=[("المعرفة","صيّاد الصدق","ماذا أعرف حقًا؟"),("المعرفة","عالم الأصوات","الله السميع… يسمع كلامي كله."),("القناعة","مغامرة الصدق","حين لا يراني أحد…"),("القناعة","الهدية والداخل","طريق الصدق يبدأ من القلب."),("المهارة","باب التوبة","إذا أخطأت… فكيف أعود إلى الصواب؟"),("المهارة","محقق الحقيقة","لا تنقل الخبر… حتى تعرف الحقيقة!"),("السلوك","بذور الصدق","كل يوم أسقي خُلُقي بالصدق."),("السلوك","مدينة الصدق","بصدقي أحفظ الحقوق وأنشر الخير.")]
up=[("المعرفة","ميزان الحقيقة","الصدق أكبر من كلمة!"),("المعرفة","للكلمة أمانة","بين ما نعلم وما نظن... مسؤولية!"),("القناعة","حين تغيب العيون","حين لا يراك الناس... ما الذي يوجّه اختيارك؟"),("القناعة","أصدق مع الله","هل يوافق عملي ما في قلبي؟"),("المهارة","شجاعة الاعتراف","الصدق طريق الإصلاح"),("المهارة","قبل أن تنشر","ليس كل ما يُقال يُنقل!"),("السلوك","على خُطى الصادقين","الصدق ليس موقفًا عابرًا، بل خُلُق يُلازَم."),("السلوك","حين يشهد السمت","الصدق الذي يستقر في القلب يظهر في المعاملة.")]
def edu(lst,pre):
    return [{"n":i+1,"week":"الأسبوع "+NUM[i],"domain":d,"title":t,"tagline":g,"scene":f"scene/{pre}{i+1}.jpg","pages":[f"img/{pre}-{2*i+1:02d}.jpg",f"img/{pre}-{2*i+2:02d}.jpg"]} for i,(d,t,g) in enumerate(lst)]
FB={('p13',5,'sub'):[f"img/p13w5sub-{k}.jpg" for k in range(1,6)],('p13',5,'lib'):[f"img/p13w5lib-{k:02d}.jpg" for k in range(1,13)],('p13',6,'sub'):[f"img/p13w6sub-{k}.jpg" for k in range(1,6)],('p13',6,'lib'):[f"img/p13w6lib-{k:02d}.jpg" for k in range(1,11)]}
def stu(sid,ref):
    out=[]
    for i in range(8):
        a=acts[sid][str(i+1)]
        for (s,w,t),pages in FB.items():
            if s==sid and w==i+1: a[t]={"pagesOnly":pages,"src":"ملف PDF الأصلي"}
        lvl=next((x.get('level') for x in a.values() if x.get('level')),"")
        out.append({"n":i+1,"week":"الأسبوع "+NUM[i],"domain":lvl,"title":ref[i][1],"tagline":ref[i][2],"scene":f"scene/{'sp' if sid in('p13','p46') else 'su'}{i+1}.jpg","acts":a})
    return out
sidq={"id":"sidq","name":"الصدق","journey":"رحلة الصدق","summary":"الصدق عبادة لله، يظهر في القول والعمل والوعد والأمانة.","cover":"scene/su1.jpg",
 "tracks":{"edu-prim":edu(prim,'sp'),"edu-upper":edu(up,'su'),"p13":stu('p13',prim),"p46":stu('p46',prim),"mid":stu('mid',up),"sec":stu('sec',up)},
 "letters":[{"t":"رسالة المربي الأولى","img":"img/letter1-1.jpg"},{"t":"رسالة المربي الثانية","img":"img/letter2-1.jpg"},{"t":"رسالة المربي الثالثة","img":"img/letter3-1.jpg"},{"t":"رسالة المربي الرابعة","img":"img/letter4-1.jpg"}],
 "refs":[{"t":"ملف استزادة - قيمة الصدق","file":"files/sidq-ref.pdf"}],
 "source":"مجلد «1- قيمة الصدق»: زاد المربي (الابتدائية والمراحل العليا)، رسائل المربي، أنشطة المراحل الأربع لثمانية أسابيع، وملف الاستزادة"}
json.dump(sidq,open('sidq.json','w'),ensure_ascii=False,separators=(',',':'))
print(len(json.dumps(sidq,ensure_ascii=False)))
