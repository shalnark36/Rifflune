using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Win32;

static class Setup {
    static readonly string Root = Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\')).FullName;
    static readonly string Local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
    static readonly string Target = Path.Combine(Local, File.Exists(Path.Combine(Local,"VK Pulse","discord.json")) ? "VK Pulse" : "Rifflune");
    static readonly UTF8Encoding Utf8 = new UTF8Encoding(false);
    static readonly Dictionary<string,string> Hosts = new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
    static readonly string[] RuntimeFiles = {"Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.Wpf.dll","WebView2Loader.dll","LICENSE.txt","NOTICE.txt"};
    static readonly string[] Assets = {"ui/forest.jpg","ui/popup.html","ui/popup.css","ui/studio.css","ui/player.css","ui/desktop.css","core/common.js","ui/glass.js","ui/effects.js","ui/lang.js","ui/motion.js","ui/inputs.js","ui/sound.js","ui/desktop.js"};
    const string Youtube = "ru.vkpulse.youtube";
    const string Discord = "ru.vkpulse.discord";
    const string Chrome = @"Google\Chrome";

    static string ExtensionId() {
        string path = Root;
        if(path.Length>1 && path[1]==':') path=char.ToUpperInvariant(path[0])+path.Substring(1);
        using(var sha=SHA256.Create()){
            byte[] hash=sha.ComputeHash(Encoding.Unicode.GetBytes(path));
            var id=new StringBuilder();
            for(int i=0;i<16;i++)id.Append((char)('a'+(hash[i]>>4))).Append((char)('a'+(hash[i]&15)));
            return id.ToString();
        }
    }
    static void RegisterPath(string browser,string name,string file) {
        Hosts.Add(@"Software\"+browser+@"\NativeMessagingHosts\"+name,Path.Combine(Target,file));
    }
    static string Current(string key) {
        using(var k=Registry.CurrentUser.OpenSubKey(key))return k==null ? null : k.GetValue("") as string;
    }
    static void Remove(){
        foreach(var pair in Hosts){
            string current=Current(pair.Key);
            if(current!=null&&!String.Equals(current,pair.Value,StringComparison.OrdinalIgnoreCase))
                throw new Exception("Different installation found. Removal cancelled.");
        }
        foreach(var pair in Hosts)
            if(String.Equals(Current(pair.Key),pair.Value,StringComparison.OrdinalIgnoreCase))
                Registry.CurrentUser.DeleteSubKey(pair.Key,false);
        foreach(var file in new[]{"discord.json","youtube.json","youtube-firefox.json","DiscordBridge.exe","YouTubeSignal.exe","YouTubeSignalFirefox.exe","icon.txt"})
            File.Delete(Path.Combine(Target,file));
        foreach(var file in RuntimeFiles)File.Delete(Path.Combine(Target,file));
    }
    static void Compile(string args) {
        string net=RuntimeEnvironment.GetRuntimeDirectory();
        var info=new ProcessStartInfo(Path.Combine(net,"csc.exe"),"/nologo /codepage:65001 /target:exe /platform:x64 /optimize+ "+args);
        info.UseShellExecute=false;
        info.WorkingDirectory=Root;
        using(var p=Process.Start(info)){
            p.WaitForExit();
            if(p.ExitCode!=0)throw new Exception("Build failed. Extract the entire ZIP and check .NET Framework 4.x.");
        }
    }
    static void Manifest(string dir,string file,object data){
        File.WriteAllText(Path.Combine(dir,file),new JavaScriptSerializer().Serialize(data),Utf8);
    }
    static void Build(string dir,string id){
        if(!Regex.IsMatch(id,@"\A[a-p]{32}\z"))throw new Exception("Invalid Chrome extension ID. Use 32 letters from chrome://extensions.");
        string icon=Path.Combine(dir,"icon.txt");
        File.WriteAllText(icon,Convert.ToBase64String(File.ReadAllBytes(Path.Combine(Root,@"icons\icon128.png"))),Utf8);
        var resources=new StringBuilder(" /resource:\""+icon+"\",icon.txt");
        foreach(var file in Assets)resources.Append(" /resource:").Append(file.Replace('/','\\')).Append(',').Append(Path.GetFileName(file));
        foreach(var file in RuntimeFiles)File.Copy(Path.Combine(Root,@"discord\webview",file),Path.Combine(dir,file));
        string desktop="DiscordBridge.exe", signal="YouTubeSignal.exe";
        Compile("/lib:\""+Path.Combine(RuntimeEnvironment.GetRuntimeDirectory(),"WPF")+"\" /r:System.Web.Extensions.dll /r:System.Drawing.dll /r:System.Xaml.dll /r:WindowsBase.dll /r:PresentationCore.dll /r:PresentationFramework.dll "+
            @"/r:discord\webview\Microsoft.Web.WebView2.Core.dll /r:discord\webview\Microsoft.Web.WebView2.Wpf.dll "+
            "/out:\""+Path.Combine(dir,desktop)+"\""+resources+@" discord\DiscordBridge.cs discord\Island.cs");
        Compile("/out:\""+Path.Combine(dir,signal)+"\" "+@"discord\Signal.cs");
        string origin="chrome-extension://"+id+"/";
        Manifest(dir,"discord.json",new {name=Discord,description="Rifflune Windows",path=Path.Combine(Target,desktop),type="stdio",allowed_origins=new[]{origin}});
        string exe=Path.Combine(Target,signal);
        Manifest(dir,"youtube.json",new {name=Youtube,description="Rifflune YouTube",path=exe,type="stdio",allowed_origins=new[]{origin,"chrome-extension://djgbifoohicenekhdbmepfignemmeokd/"}});
        Manifest(dir,"youtube-firefox.json",new {name=Youtube,description="Rifflune YouTube",path=exe,type="stdio",allowed_extensions=new[]{"youtube@vk-pulse.local"}});
        var assembly=System.Reflection.Assembly.ReflectionOnlyLoad(File.ReadAllBytes(Path.Combine(dir,desktop)));
        if(assembly.GetManifestResourceNames().Length!=Assets.Length+1)throw new Exception("Incomplete build");
    }
    static void Install(string dir) {
        foreach(var kv in Hosts){
            string current=Current(kv.Key);
            if(current!=null&&!String.Equals(current,kv.Value,StringComparison.OrdinalIgnoreCase))
                throw new Exception("Conflicting registration: "+kv.Key+". Check the older installation.");
        }
        Directory.CreateDirectory(Target);
        var files=new Dictionary<string,byte[]>();
        var newKeys=new List<string>();
        try{
            foreach(var src in Directory.GetFiles(dir)){
                string path=Path.Combine(Target,Path.GetFileName(src));
                byte[] old=null;
                if(File.Exists(path)){
                    using(File.Open(path,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){}
                    old=File.ReadAllBytes(path);
                }
                files.Add(path,old);
                File.Copy(src,path,true);
            }
            foreach(var kv in Hosts){
                if(Current(kv.Key)==null)newKeys.Add(kv.Key);
                using(var key=Registry.CurrentUser.CreateSubKey(kv.Key))key.SetValue("",kv.Value);
                if(Current(kv.Key)!=kv.Value)throw new Exception("Registration failed: "+kv.Key);
            }
        }catch{
            foreach(var key in newKeys)if(Current(key)==Hosts[key])Registry.CurrentUser.DeleteSubKey(key,false);
            foreach(var file in files){
                if(file.Value==null)File.Delete(file.Key);
                else File.WriteAllBytes(file.Key,file.Value);
            }
            throw;
        }
    }
    [DllImport(@"webview\WebView2Loader.dll",CharSet=CharSet.Unicode,ExactSpelling=true)]
    static extern int GetAvailableCoreWebView2BrowserVersionString(string folder,out IntPtr version);
    static void CheckRuntime(){
        IntPtr version;
        if(GetAvailableCoreWebView2BrowserVersionString(null,out version)!=0 || version==IntPtr.Zero)
            throw new Exception("Install Microsoft Edge WebView2 Runtime first: https://developer.microsoft.com/microsoft-edge/webview2/");
        Console.WriteLine("WebView2: "+Marshal.PtrToStringUni(version));
        Marshal.FreeCoTaskMem(version);
    }
    static int Main(string[] args){
        try{
            Directory.SetCurrentDirectory(Path.Combine(Root,"discord"));
            RegisterPath(Chrome,Discord,"discord.json");
            foreach(string browser in new[]{Chrome,@"Microsoft\Edge","Chromium",@"BraveSoftware\Brave-Browser","Vivaldi",@"Yandex\YandexBrowser"})
                RegisterPath(browser,Youtube,"youtube.json");
            RegisterPath("Mozilla",Youtube,"youtube-firefox.json");
            bool check=args.Length==1&&args[0]=="--check";
            string id=ExtensionId();
            Console.WriteLine("Rifflune 4.7.4 | Windows x64 | Chrome ID: "+id);
            if(!check){
                Console.WriteLine("Close browsers. Install for current user: player, notifications, Discord and YouTube.");
                Console.Write("Enter = install with detected ID, or paste Chrome ID, remove = uninstall, q = cancel: ");
                string input=Console.ReadLine();
                if(input==null||input=="q")return 0;
                if(input=="remove"){
                    Console.Write("Type YES to remove the Windows module: ");
                    if(Console.ReadLine()=="YES"){Remove();Console.WriteLine("Removed.");}
                    return 0;
                }
                if(input.Trim().Length>0)id=input.Trim();
            }
            CheckRuntime();
            string temp=Directory.CreateDirectory(Path.Combine(Path.GetTempPath(),"Rifflune-"+Guid.NewGuid().ToString("N"))).FullName;
            try{
                Build(temp,id);
                if(check){Console.WriteLine("Build OK. No registration changes.");return 0;}
                Install(temp);
                Console.WriteLine("Rifflune Windows installed for "+id+". Restart Chrome.");
            }finally{
                foreach(var f in Directory.GetFiles(temp))File.Delete(f);
                Directory.Delete(temp);
            }
            return 0;
        }catch(Exception e){
            Console.Error.WriteLine(e.Message);
            if(e is IOException)Console.Error.WriteLine("Close browsers and extract all files before retrying.");
            return 1;
        }
    }
}
