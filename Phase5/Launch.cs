using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
class Launch{
 [STAThread] static int Main(string[] args){
  var dir=AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
  var runtime=Path.Combine(dir,"runtime","electron.exe");
  bool check=args.Length==1 && args[0]=="--self-test";
  if(!File.Exists(runtime)){if(!check)MessageBox.Show("Extract the entire Operator Desk package first.");return 3;}
  var p=new ProcessStartInfo(runtime,"\""+dir+"\""){WorkingDirectory=dir,UseShellExecute=false};
  foreach(string key in new[]{"ELECTRON_RUN_AS_NODE","NODE_OPTIONS","NODE_PATH","OPENAI_API_KEY","DEEPSEEK_API_KEY"})p.EnvironmentVariables.Remove(key);
  if(!check){Process.Start(p);return 0;}
  string id=Guid.NewGuid().ToString("N");
  foreach(string stage in new[]{"initial","restart"}){
   p.Arguments="\""+dir+"\" --fixture --pilot-id="+id+" --stage="+stage;
   using(var child=Process.Start(p)){
    child.WaitForExit();
    if(child.ExitCode!=0)return child.ExitCode;
   }
  }
  return 0;
 }
}
