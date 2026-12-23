import concurrent.futures as cf, pathlib, hashlib, subprocess
def pull(pair):
 name,size,sha=pair
 dest=pathlib.Path(name+'.verified')
 if dest.exists() and dest.stat().st_size==size:return
 url='https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF/resolve/main/'+name
 block=8388608
 def one(start):
  end=min(size,start+block)-1
  part=pathlib.Path(name+'.'+str(start))
  if part.exists() and part.stat().st_size==end-start+1:return part
  for i in range(6):
   pos=part.stat().st_size if part.exists() else 0
   extra=part.with_suffix(part.suffix+'.more')
   r=subprocess.run(['curl.exe','-fsSL','--max-time','260','-r',f'{start+pos}-{end}','-o',str(extra),url+f'?download=true&part={start+pos}&try={i+6}'])
   if extra.exists():
    if extra.stat().st_size<=end-start+1-pos:
     with part.open('ab') as out:out.write(extra.read_bytes())
    extra.unlink()
   if part.exists() and part.stat().st_size==end-start+1:return part
  raise ValueError(start)
 h=hashlib.sha256()
 with cf.ThreadPoolExecutor(12) as pool,open(name+'.tmp','wb') as f:
  for i,part in enumerate(pool.map(one,range(0,size,block))):
   b=part.read_bytes();h.update(b);f.write(b)
   if i%10==0:print(name,i,flush=True)
 assert h.hexdigest()==sha,h.hexdigest()
 pathlib.Path(name+'.tmp').replace(dest)
 for start in range(0,size,block):pathlib.Path(name+'.'+str(start)).unlink()
for x in [('Qwen3VL-2B-Instruct-Q4_K_M.gguf',1107409952,'089d75c52f4b7ffc56ba998ffc50aae89fcafc755f9e7208aacca281dca6c2ae'),('mmproj-Qwen3VL-2B-Instruct-Q8_0.gguf',445053216,'f9a68fabba69c3b81e153367b2c7521030b0fa8bb0de400c9599c8e6725f9c82')]:pull(x)
