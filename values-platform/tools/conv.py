import sys, json, re, docx
from docx.table import Table
from docx.text.paragraph import Paragraph
NS='{http://schemas.openxmlformats.org/wordprocessingml/2006/main}'
def clean(t): return re.sub(r'[ \t\u00a0]+',' ',t).strip()
def cell_text(c): return "\n".join(clean(p.text) for p in c.paragraphs if clean(p.text))
def is_list(p):
    pPr=p._p.pPr
    return (pPr is not None and pPr.numPr is not None) or (p.style is not None and 'List' in (p.style.name or ''))
def walk(d):
    out=[]
    for el in d.element.body.iterchildren():
        if el.tag==NS+'p':
            p=Paragraph(el,d); t=clean(p.text)
            if not t: continue
            st=(p.style.name or '') if p.style else ''
            bold = all(r.bold for r in p.runs if r.text.strip()) and len(t)<80
            if st.startswith('Heading') or st=='Title': out.append(['h',t])
            elif is_list(p): out.append(['li',t])
            elif bold: out.append(['b',t])
            else: out.append(['p',t])
        elif el.tag==NS+'tbl':
            tb=Table(el,d); rows=[]
            for r in tb.rows:
                cells=[]; prev=None
                for c in r.cells:
                    if prev is not None and c._tc is prev: continue
                    prev=c._tc; cells.append(cell_text(c))
                if any(cells): rows.append(cells)
            if rows: out.append(['table',rows])
    return out
if __name__=='__main__':
    print(json.dumps(walk(docx.Document(sys.argv[1])),ensure_ascii=False,indent=0))
