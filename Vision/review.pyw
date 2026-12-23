"""Open only previously checked local practice drafts, with saving disabled."""
from pathlib import Path
from tkinter import Tk,ttk
import subprocess,json
base=Path(__file__).resolve().parent
window=Tk()
window.title('Operator Desk   /   Local drafts')
window.geometry('660x410')
window.configure(bg='#f4f8f6')
style=ttk.Style()
style.theme_use('clam')
style.configure('TButton',font=('Segoe UI',11),padding=11,background='white',foreground='#104639',anchor='w')
style.map('TButton',background=[('active','#d8f2e5')])
style.configure('TLabel',background='#f4f8f6',foreground='#173a33',font=('Segoe UI',10))
ttk.Label(window,text='Review a supplier bill',font=('Segoe UI',18,'bold')).pack(anchor='w',padx=24,pady=(20,4))
ttk.Label(window,text='Local practice only. Saving is disabled.').pack(anchor='w',padx=24,pady=(0,12))
def show(path):
 subprocess.Popen([str(base.parent/'Phase5/runtime/electron.exe'),str(base.parent/'BillingTrial'),'--vision='+str(path)])
for path in sorted((base/'sessions').glob('*/draft.json'),key=lambda x:-x.stat().st_mtime):
 data=json.loads(path.read_text())
 count=len(data['lines'])
 label=data.get('supplier','Check supplier')+'    /    '+data.get('invoice','No reference')+'    /    '+str(count)+' rows'
 ttk.Button(window,text=label,command=lambda p=path:show(p)).pack(fill='x',padx=24,pady=4)
window.mainloop()
