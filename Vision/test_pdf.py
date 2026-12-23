"""Run the identical local reader, checks and isolated form replay for every PDF."""
from reader import ROOT, document, run, weights, MODEL, PROJ
from validate import validate
from pathlib import Path
import subprocess, sys, json, hashlib, time, os
def write(path,data):
 tmp=path.with_suffix('.partial')
 tmp.write_text(json.dumps(data,indent=2),encoding='utf8')
 tmp.replace(path)
def execute(src,model,projector,visible=False):
 raw=src.read_bytes()
 if len(raw)>12000000 or raw[:4]!=b'%PDF':raise ValueError('Choose a PDF up to 12 MB')
 digest=hashlib.sha256(raw).hexdigest()
 folder=Path(os.environ.get('OPERATOR_DRAFT_ROOT',ROOT/'sessions'))/digest[:16]
 folder.mkdir(parents=True,exist_ok=True)
 pages=document(src)
 answer={'sha256':digest,'model':MODEL,'pages':[]}
 for index,page in enumerate(pages):
  print('Reading page',index+1,'of',len(pages),flush=True)
  data,elapsed=run(page,model,projector)
  print('Extracted',len(data['items']),'items in',elapsed,'seconds',flush=True)
  answer['pages'].append(dict(page=index+1,seconds=elapsed,extraction=data))
  write(folder/'vision.json',answer)
 replay(src,answer,folder,visible)
def replay(src,answer,folder,visible=False):
 checked=validate(src,answer)
 target=folder/'draft.json'
 write(target,checked)
 exe=ROOT.parent/'Phase5/runtime/electron.exe'
 launcher=ROOT.parent/'BillingTrial'
 args=[str(exe),str(launcher),'--vision='+str(target)]
 result=Path(str(target)+'.result.json')
 before=result.stat().st_mtime_ns if result.exists() else None
 if visible:
  subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
 else:
  subprocess.run(args+['--check'],check=True,timeout=90,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
  if result.stat().st_mtime_ns==before:raise ValueError('No fresh form verification')
  r=json.loads(result.read_text())
  print('Form rows',r['rows'],'fields',r['verified'],'total',r.get('draft'),'saved',r['saved'],flush=True)
 print('Review in',folder,flush=True)
if __name__=='__main__':
 files=[Path(f).resolve() for f in sys.argv[1:] if not f.startswith('--')]
 if not files:
  from tkinter import Tk,filedialog
  root=Tk();root.withdraw()
  files=[Path(f) for f in filedialog.askopenfilenames(title='Choose supplier PDF for offline testing',filetypes=[('PDF','*.pdf')])]
  root.destroy()
 if not files:sys.exit(0)
 model,proj=weights(MODEL),weights(PROJ)
 failures=[]
 for file in files:
  print('Starting',file.name,flush=True)
  try:execute(file,model,proj,'--check' not in sys.argv)
  except Exception as e:
   print('Held',str(e)[:750],flush=True);failures.append(file.name)
 if failures:sys.exit(1)
