"""Validate local vision predictions against the source before isolated draft entry."""
import re,sys,json,hashlib
from decimal import Decimal as D,ROUND_HALF_UP
from datetime import datetime
from reader import ROOT,document
from columns import verify_columns
from pathlib import Path
def norm(s):return re.sub(r'[^a-z0-9]','',s.lower())
def party_role(raw,value):
 """Reject buyer evidence even where a company also occurs in the header."""
 key=norm(value)
 if not key:return 'unknown'
 label=re.compile(r'(?i)\b(supplier|seller|vendor|sold by|issued by|bill(?:ed)?[ -]to|ship(?:ped)?[ -]to|sold[ -]to|buyer|customer|consignee|recipient)\b\s*(?:name\b)?\s*[:\-]?\s*')
 seller={'supplier','seller','vendor','sold by','issued by'}
 roles=set()
 for page in raw.split('\f'):
  role='unknown'
  for line in page.splitlines():
   if re.search(r'(?i)\b(?:qty|quantity|subtotal|grand total|bank details|terms and conditions)\b',line):role='unknown'
   parts=label.split(line)
   if key in norm(parts[0]):roles.add(role)
   for name,tail in zip(parts[1::2],parts[2::2]):
    role='seller' if name.lower() in seller else 'buyer'
    if key in norm(tail):roles.add(role)
 if 'buyer' in roles:return 'buyer'
 return 'seller' if 'seller' in roles else 'unknown'
def number(s):
 s=s.strip().replace(',','').rstrip('%')
 if not re.fullmatch(r'[0-9]{1,10}(?:\.\d{1,4})?',s):raise ValueError('missing or invalid number')
 return D(s)
def paisa(n):return int((n*100).quantize(D('1'),rounding=ROUND_HALF_UP))
def validate(src,report):
 if hashlib.sha256(src.read_bytes()).hexdigest()!=report['sha256']:raise ValueError('Input changed')
 pages=document(src)
 if len(pages)!=len(report['pages']):raise ValueError('Missing pages')
 raw='\n'.join(p[1] for p in pages)
 source=norm(raw)
 warnings=[]
 result={'lines':[],'warnings':warnings,'sourcePages':len(pages)}
 predictions=[p['extraction'] for p in report['pages']]
 def field(k):
  vals={p[k].strip() for p in predictions if p[k].strip()}
  if len(vals)>1:warnings.append('Conflicting '+k)
  return next(iter(vals)) if len(vals)==1 else ''
 for k in ('supplier','invoice','address','phone','email'):
  v=field(k)
  if k in ('supplier','address','phone','email') and v:
   role=party_role('\f'.join(page[1] for page in pages),v)
   if role=='buyer':
    warnings.append('Possible buyer details withheld for '+k)
    continue
   if k=='supplier' and role=='unknown':warnings.append('Confirm seller identity against the document header')
   if k!='supplier' and 'supplier' not in result:
    warnings.append('Confirm supplier before using '+k)
    continue
  if k=='phone':v=re.sub(r'\D','',v)
  if k=='email' and (not re.fullmatch(r'[^@\s]+@[^@\s]+\.[^@\s]+',v) or v.lower() not in raw.lower()):v=''
  if k=='phone' and not 7<=len(v)<=15:v=''
  if v and norm(v) and norm(v) in source and len(v)<=220:result[k]=v
  else:warnings.append('Check '+k)
 for k in ('date','due_date'):
  try:
   value=field(k).replace('/','-')
   for fmt in ('%Y-%m-%d','%d-%m-%Y','%d %B %Y','%d %b %Y'):
    try:dt=datetime.strptime(value,fmt);break
    except ValueError:continue
   else:raise ValueError('Unknown date')
   if any(norm(dt.strftime(fmt)) in source for fmt in ('%Y-%m-%d','%d-%m-%Y','%d %B %Y','%d %b %Y')):result[k]=dt.date().isoformat()
   else:warnings.append('Check '+k)
  except ValueError:
   if k=='date':warnings.append('Missing invoice date')
 def contains(text,n):
  return any(D(x)==n for x in re.findall(r'(?<![\d.])\d+(?:\.\d+)?(?!\d)',re.sub(r'(?i)\b(?:rs|inr)\.', ' ', text.replace(',',''))))
 try:
  total=number(field('grand_total'))
  if contains(raw,total):result['total']=paisa(total)
  else:warnings.append('Unverified total')
 except ValueError:warnings.append('Missing grand total')
 seen=set()
 for p,(_,text,tables) in zip(predictions,pages):
  printrows=[[cell or '' for cell in r] for t in tables for r in t[1:] if len(r)>=3]
  for i,item in enumerate(p['items']):
   try:
    name=item['description'].strip()
    if not norm(name) or len(name)>240:raise ValueError('missing description')
    q=number(item['quantity']);price=number(item['unit_price'])
    if q<1 or int(q)!=q or price<=0:raise ValueError('invalid price or quantity')
    evidence=[row for row in text.splitlines() if norm(name) in norm(row)]
    evidence+=[' '.join(r) for r in printrows if any(norm(name)==norm(cell) for cell in r)]
    match=[row for row in evidence if contains(row,q) and contains(row,price)]
    if not match:raise ValueError('description, quantity or price not verified on the same row')
    if not verify_columns(tables,text,name,q,price,norm):
     warnings.append('Check column order for item '+str(i+1))
    disc=number(item['discount_percent'] or '0')
    gst=number(item['gst_percent']) if item['gst_percent'] else None
    if disc>100 or disc and not any(contains(row,disc) for row in match):raise ValueError('discount unsupported')
    if gst is not None and (gst>100 or not any(contains(row,gst) and '%' in row for row in match) and not any(contains(row,gst) and '%' in row and 'gst' in row.lower() for row in text.splitlines())):
     warnings.append('Unsupported tax removed from item '+str(i+1))
     gst=None
    if gst is None:warnings.append('Unspecified GST for item '+str(i+1))
    rate=paisa(price*(1-disc/100)*(1+(gst or D(0))/100))
    identity=(norm(name),q,price)
    if identity in seen:raise ValueError('possible duplicate product, quantity and price. Check source before repeating')
    seen.add(identity)
    result['lines'].append(dict(name=name,qty=int(q),rate=rate,gst=str(gst) if gst!=None else ''))
   except ValueError as e:warnings.append('Hold item '+str(i+1)+' · '+str(e))
 result['predicted']=sum(len(p['items']) for p in predictions)
 result['expectedDraft']=sum(r['rate']*r['qty'] for r in result['lines'])
 if not result['lines']:warnings.append('No supported lines')
 if result['expectedDraft']!=result.get('total'):warnings.append('Draft differs from PDF total. Check rates, rounding and freight.')
 freight=field('freight')
 if freight:
  try:
   fee=number(freight)
   if fee and any(re.search(r'freight|shipping|delivery',row,re.I) and contains(row,fee) for row in raw.splitlines()):
    result['freight']=paisa(fee)
    warnings.append('Freight requires separate entry')
   elif fee:warnings.append('Unverified freight')
  except ValueError:warnings.append('Invalid freight')
 return result
if __name__=='__main__':
 for file in sys.argv[1:]:
  src=Path(file)
  report=json.loads((ROOT/(src.stem+'.vision.json')).read_text())
  result=validate(src,report)
  (ROOT/(src.stem+'.draft.json')).write_text(json.dumps(result,indent=2))
  print(src.name,result['predicted'],len(result['lines']),result['expectedDraft'],result['warnings'][:4])
