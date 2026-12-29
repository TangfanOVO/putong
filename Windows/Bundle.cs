// One Windows download. The executable embeds the offline scene, WebView2
// bindings and notices. Only fixed, versioned application files are unpacked.
using System;
using System.IO;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows;
using System.Threading;

static class Bundle {
    internal static string Data, Assets;
    static readonly string[] files={
        "Microsoft.Web.WebView2.Core.dll","Microsoft.Web.WebView2.Wpf.dll","WebView2Loader.dll",
        "scene.html","LICENSE","CREDITS.md","WebView2-LICENSE.txt","WebView2-NOTICE.txt"
    };
    static string Hash(Stream s){
        using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(s)).Replace("-","");
    }
    static void InstallFile(string name) {
        using(var source=Assembly.GetExecutingAssembly().GetManifestResourceStream("Putong."+name)){
            if(source==null)throw new InvalidDataException(name);
            InstallStream(name,source);
        }
    }
    static void InstallStream(string name,Stream source) {
        var path=Path.Combine(Assets,name);
        if(File.Exists(path)){
            using(var existing=File.OpenRead(path)){
                if(source.Length==existing.Length && Hash(existing)==Hash(source))return;
            }
            source.Position=0;
        }
        var temp=path+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
            using(var output=new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None))
                source.CopyTo(output);
            if(File.Exists(path))File.Replace(temp,path,null);else File.Move(temp,path);
        }finally{if(File.Exists(temp))File.Delete(temp);}
    }
    internal static string PreviewFile(bool harp){
        // ShellExecute receives a real document path. Only the browser
        // interprets the query and fragment, relative to this tiny file.
        Directory.CreateDirectory(Assets);
        InstallFile("scene.html");
        var name=harp?"preview-harp.html":"preview-spotted.html";
        var target="scene.html?pet="+(harp?"harp":"spotted")+"#play";
        var html="<!doctype html><meta charset=utf-8><title>扑通</title>"+
            "<meta http-equiv=refresh content=\"0;url="+target+"\">"+
            "<a href=\""+target+"\">打开试玩和动作表</a>";
        using(var bytes=new MemoryStream(System.Text.Encoding.UTF8.GetBytes(html)))
            InstallStream(name,bytes);
        return Path.Combine(Assets,name);
    }
    [STAThread] public static int Main(string[] args){
        bool test=Array.IndexOf(args,"--self-test")>=0;
        bool first;
        using(var mutex=new Mutex(true,@"Local\Putong.SpottedSeal"+(test?".Test":""),out first)){
            if(!first){
                if(args.Length!=1||args[0]!="--relaunch")return 0;
                try{if(!mutex.WaitOne(15000))return 1;}
                catch(AbandonedMutexException){/* Previous instance exited. */}
            }
            try{
                var folder=new DirectoryInfo(AppDomain.CurrentDomain.BaseDirectory);
                // A dedicated portable directory keeps cache and settings on that drive.
                Data=test?Path.Combine(folder.FullName,"验收"):
                    folder.Name=="扑通"?Path.Combine(folder.FullName,"数据"):
                    Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Putong");
                Assets=Path.Combine(Data,"Runtime",Assembly.GetExecutingAssembly().ManifestModule.ModuleVersionId.ToString("N"));
                Directory.CreateDirectory(Assets);
                foreach(var name in files)InstallFile(name);
                // The framework's default probe only sees the executable directory.
                // Bind exactly the two packaged, version-matched managed assemblies.
                var core=Assembly.LoadFrom(Path.Combine(Assets,files[0]));
                var wpf=Assembly.LoadFrom(Path.Combine(Assets,files[1]));
                AppDomain.CurrentDomain.AssemblyResolve+=(sender,e)=>{
                    if(e.Name==core.FullName)return core;
                    if(e.Name==wpf.FullName)return wpf;
                    return null;
                };
                return Seal.RunSeal(test);
            }catch(Exception ex){
                if(test)File.AppendAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"self-test.txt"),ex.ToString());
                else MessageBox.Show(ex.Message,"扑通启动失败");
                return 1;
            }
        }
    }
}
