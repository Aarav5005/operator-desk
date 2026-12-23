"""Independent column-role checks for extracted invoice candidates."""
import re
from decimal import Decimal
Q=r'\b(?:qty|quantity)\b'
P=r'\b(?:unit\s*(?:price|rate)|rate|price)\b'
def role(row,pattern):
 return [i for i,s in enumerate(row) if re.search(pattern,s or '',re.I)]
def numeric(cell):
 s=re.sub(r'(?i)^(?:rs\.?|inr|₹)\s*','',cell.strip()).replace(',','')
 return Decimal(s) if re.fullmatch(r'\d+(?:\.\d+)?',s) else None
def verify_columns(tables,text,name,q,price,normalize):
 candidates=[]
 for table in tables:
  if not table:continue
  qty,rate=role(table[0],Q),role(table[0],P)
  if not qty or not rate:continue
  for row in table[1:]:
   if not any(normalize(cell or '')==normalize(name) for cell in row):continue
   if len(qty)!=1 or len(rate)!=1 or qty==rate or max(qty+rate)>=len(row):
    raise ValueError('ambiguous quantity or price columns')
   candidates.append((numeric(row[qty[0]] or ''),numeric(row[rate[0]] or '')))
 if not candidates:
  order=None
  for row in text.splitlines():
   header=re.search(r'('+Q+r'|'+P+r')\s+('+Q+r'|'+P+r')',row,re.I)
   if header:
    kinds=[bool(re.fullmatch(Q,x,re.I)) for x in header.groups()]
    order=kinds[0] if kinds[0]!=kinds[1] else None
    continue
   if order is None:continue
   label=re.search(re.escape(name),row,re.I)
   if not label:continue
   cells=row[label.end():].split()
   if len(cells)<2:continue
   a,b=map(numeric,cells[:2])
   candidates.append((a,b) if order else (b,a))
 if candidates and (q,price) not in candidates:raise ValueError('quantity or unit price conflicts with column headings')
 return bool(candidates)
