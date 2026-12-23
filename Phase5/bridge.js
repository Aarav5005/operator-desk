const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('operator',(cmd,p)=>ipcRenderer.invoke('operator',cmd,p))
