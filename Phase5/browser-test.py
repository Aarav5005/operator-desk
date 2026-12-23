"""Isolated Chromium integration test. Uses only generated records and loopback."""
import tempfile, threading, os, json, ssl, shutil, subprocess, datetime, ipaddress
from pathlib import Path
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from playwright.sync_api import sync_playwright
from cryptography import x509
from cryptography.hazmat.primitives import hashes,serialization
from cryptography.hazmat.primitives.asymmetric import rsa
root=Path(__file__).resolve().parent
class Form(BaseHTTPRequestHandler):
 def log_message(self,*args): pass
 def do_GET(self):
  label='Part code' if self.path=='/sku' else 'Order ref'
  self.send_response(200)
  self.send_header('Content-Type','text/html')
  self.end_headers()
  self.wfile.write(f'<form><label>{label}<input required></label></form>'.encode())
def secure(server,tmp):
 key=rsa.generate_private_key(public_exponent=65537,key_size=2048)
 name=x509.Name([x509.NameAttribute(x509.NameOID.COMMON_NAME,'127.0.0.1')])
 now=datetime.datetime.now(datetime.timezone.utc)
 cert=(x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key()).serial_number(x509.random_serial_number()).not_valid_before(now-datetime.timedelta(minutes=1)).not_valid_after(now+datetime.timedelta(hours=1)).add_extension(x509.SubjectAlternativeName([x509.IPAddress(ipaddress.ip_address('127.0.0.1'))]),False).sign(key,hashes.SHA256()))
 pem=tmp/'local.pem'
 pem.write_bytes(cert.public_bytes(serialization.Encoding.PEM)+key.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
 tls=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
 tls.load_cert_chain(pem)
 server.socket=tls.wrap_socket(server.socket,server_side=True)
def run(p,tmp,https):
 ext=root/'extension'
 server=ThreadingHTTPServer(('127.0.0.1',0),Form)
 if https:
  secure(server,tmp)
  ext=shutil.copytree(ext,tmp/'test-extension')
  manifest=ext/'manifest.json'
  data=json.loads(manifest.read_text(encoding='utf8'))
  data['host_permissions'].append('https://127.0.0.1/*')
  manifest.write_text(json.dumps(data))
 threading.Thread(target=server.serve_forever,daemon=True).start()
 base=('https' if https else 'http')+'://127.0.0.1:'+str(server.server_port)
 exe=os.getenv('TEST_CHROMIUM',p.chromium.executable_path)
 ctx=p.chromium.launch_persistent_context(str(tmp/'profile'),executable_path=exe,headless=True,channel='chromium',ignore_https_errors=https,args=['--disable-extensions-except='+str(ext),'--load-extension='+str(ext),'--disable-background-networking'])
 try:
  worker=ctx.service_workers[0] if ctx.service_workers else ctx.wait_for_event('serviceworker',timeout=8000)
  panel=ctx.pages[0]
  panel.on('pageerror',lambda e:print('page error',e))
  panel.goto(worker.url.rsplit('/',1)[0]+'/panel.html')
  page=ctx.new_page()
  def act(k):
   page.bring_to_front()
   panel.evaluate('k=>act(k)',k)
  def enter(id,value):
   panel.evaluate('([k,v])=>document.getElementById(k).value=v',[id,value])
  for iteration in [1,2]:
   page.goto(base+'/sku')
   if https:
    enter('flowName','Test orders')
    act('flowRecord' if iteration==1 else 'flowPlay')
   for kind in (['sku','po'] if https else ['sku']):
    page.goto(base+'/'+kind)
    val=kind.upper()+'-00'+str(iteration)
    if https:
     js="const h=require('./handoff.cjs');h.offer(h.draft({status:'Done',ops:[{kind:process.argv[1],header:{reference:process.argv[2]}}]},0,process.argv[3])).then(o=>console.log(o.code))"
     proc=subprocess.Popen(['node','-e',js,kind.upper(),val,page.url],cwd=root,stdout=subprocess.PIPE,text=True)
     try:
      enter('deskCode',proc.stdout.readline().strip())
      act('receive')
     finally:
      if proc.poll() is None:proc.terminate()
      proc.wait()
    else:
     enter('goal','Enter SKU')
     enter('source','reference = '+val)
     act('scan')
    field=page.locator('input')
    if iteration==1:
     act('watch')
     field.fill(val);field.press('Tab')
     act('finish');act('approve')
     field.fill('');field.press('Tab')
    assert not panel.locator('#allowed').is_disabled()
    panel.evaluate("document.getElementById('allowed').checked=true")
    act('run')
    assert field.input_value()==val
   if https and iteration==1:act('flowSave')
  if https:assert 'All drafts verified' in panel.locator('#flowStatus').inner_text()
  print('PASS',base,'two distinct orders', 'temporary HTTPS host grant and live handoff' if https else 'unchanged manifest and real extension injection')
 finally:
  ctx.close();server.shutdown();server.server_close()
if __name__=='__main__':
 with sync_playwright() as p:
  for https in [False,True]:
   with tempfile.TemporaryDirectory() as tmp:run(p,Path(tmp),https)
