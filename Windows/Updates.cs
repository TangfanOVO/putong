using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly:AssemblyVersion("1.3.0.0")]
[assembly:AssemblyProduct("Putong")]

sealed class PutongRelease {
    public sealed class Asset {
        public string name {get;set;}
        public string digest {get;set;}
        public long size {get;set;}
    }
    public string tag_name {get;set;}
    public string body {get;set;}
    public bool draft {get;set;}
    public bool prerelease {get;set;}
    public Asset[] assets {get;set;}
    const string FileName="Putong-Windows-x64.exe";
    internal const string Endpoint="https://github.com/TangfanOVO/putong/releases/latest/download/Putong-update.json";
    internal static readonly Version Current=Assembly.GetExecutingAssembly().GetName().Version;
    internal Version Number { get {return new Version(tag_name.Substring(1)+".0");} }
    internal bool Newer(string ignore){return tag_name!=ignore && Number>Current;}
    internal string Summary {
        get{
            var lead=(body??"").Replace("\r","").Trim().Split(new[]{"\n\n"},StringSplitOptions.None)[0];
            return lead.Length==0?"有新版本可用。":lead.Substring(0,Math.Min(320,lead.Length));
        }
    }
    internal Asset Package(){
        var item=Array.Find(assets??new Asset[0],a=>a.name==FileName);
        if(draft||prerelease||!Regex.IsMatch(tag_name??"", @"\Av[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}\z")
            ||item==null||item.size<1||item.size>100000000||!Regex.IsMatch(item.digest??"",@"\Asha256:[0-9a-f]{64}\z"))
            throw new InvalidDataException();
        return item;
    }
    static async Task<byte[]> Get(string address,int limit){
        // The .NET Framework compiler can inherit a TLS 1.0 default.
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        var req=(HttpWebRequest)WebRequest.Create(address);
        req.UserAgent="Putong-Windows";
        req.CachePolicy=new System.Net.Cache.RequestCachePolicy(System.Net.Cache.RequestCacheLevel.NoCacheNoStore);
        using(var timeout=new System.Threading.CancellationTokenSource(60000))
        using(timeout.Token.Register(req.Abort))
        using(var res=(HttpWebResponse)await req.GetResponseAsync()){
            if(res.StatusCode!=HttpStatusCode.OK||res.ResponseUri.Scheme!="https"||res.ContentLength>limit)
                throw new InvalidDataException();
            using(var source=res.GetResponseStream())
            using(var target=new MemoryStream()){
                var buf=new byte[65536];int read;
                while((read=await source.ReadAsync(buf,0,buf.Length))>0){
                    if(target.Length+read>limit)throw new InvalidDataException();
                    target.Write(buf,0,read);
                }
                return target.ToArray();
            }
        }
    }
    internal static async Task<PutongRelease> Latest(){
        var bytes=await Get(Endpoint,16384);
        var found=new JavaScriptSerializer().Deserialize<PutongRelease>(Encoding.UTF8.GetString(bytes));
        found.Package();
        return found;
    }
    internal void Verify(byte[] bytes){
        var item=Package();
        using(var sha=SHA256.Create()){
            string digest="sha256:"+BitConverter.ToString(sha.ComputeHash(bytes)).Replace("-","").ToLowerInvariant();
            if(bytes.Length!=item.size||digest!=item.digest)throw new InvalidDataException();
        }
    }
    internal async Task<byte[]> Download(){
        var item=Package();
        // Build an immutable version path. Never use markup, URLs or file
        // paths supplied in the release notes.
        var bytes=await Get("https://github.com/TangfanOVO/putong/releases/download/"+tag_name+"/"+FileName,(int)item.size);
        Verify(bytes);
        return bytes;
    }
    internal void Restart(byte[] bytes){
        if(!Newer(null))throw new InvalidDataException();
        Verify(bytes);
        var current=Assembly.GetExecutingAssembly().Location;
        var stage=current+"."+Guid.NewGuid().ToString("N")+".tmp";
        var backup=current+"."+Guid.NewGuid().ToString("N")+".previous";
        using(var output=new FileStream(stage,FileMode.CreateNew,FileAccess.Write,FileShare.None))
            output.Write(bytes,0,bytes.Length);
        try{
            if(AssemblyName.GetAssemblyName(stage).Version!=Number ||
               FileVersionInfo.GetVersionInfo(stage).ProductName!="Putong")throw new InvalidDataException();
            File.Move(current,backup);
            try{
                File.Move(stage,current);
                try{
                    var start=new ProcessStartInfo(current,"--relaunch"){
                        UseShellExecute=true,WorkingDirectory=Path.GetDirectoryName(current)
                    };
                    if(Process.Start(start)==null)throw new IOException();
                }catch{File.Move(current,stage);throw;}
            }catch{File.Move(backup,current);throw;}
            // Windows can hold the old image open until shutdown. In that
            // case leave this backup in place, never delete an unrelated file.
            try{File.Delete(backup);}catch(IOException){}catch(UnauthorizedAccessException){}
        }finally{if(File.Exists(stage))File.Delete(stage);}
    }
}

partial class Seal {
    PutongRelease available;
    ToolStripMenuItem updates,automatic;
    string updating;
    readonly System.Windows.Threading.DispatcherTimer daily=new System.Windows.Threading.DispatcherTimer{Interval=TimeSpan.FromDays(1)};
    string IgnoreFile {get{return Path.Combine(data,"忽略的版本.txt");}}
    string AutoOff {get{return Path.Combine(data,"关闭自动检查.txt");}}
    void SetupUpdates(ContextMenuStrip menu){
        updates=new ToolStripMenuItem("检查更新…");
        automatic=new ToolStripMenuItem("自动检查更新"){Checked=!File.Exists(AutoOff)};
        updates.Click+=delegate{if(available!=null)Offer(available);else CheckRelease(true);};
        automatic.Click+=delegate{
            try{
                if(automatic.Checked)File.WriteAllText(AutoOff,"off");else File.Delete(AutoOff);
                automatic.Checked=!automatic.Checked;
                if(automatic.Checked)CheckRelease(false);
            }catch{MessageBox.Show("无法保存更新偏好。","扑通");}
        };
        menu.Items.Add(updates);menu.Items.Add(automatic);menu.Items.Add(new ToolStripSeparator());
        daily.Tick+=delegate{CheckRelease(false);};daily.Start();
        Closed+=delegate{daily.Stop();};
        CheckRelease(false);
    }
    void UpdateTitle(string state){
        updating=state;
        updates.Enabled=state==null;
        updates.Text=state??(available==null?"检查更新…":"有更新 · "+available.Number.ToString(3)+"　去看看…");
    }
    async void CheckRelease(bool manual){
        if(closing||testing||updating!=null||(!manual&&!automatic.Checked))return;
        UpdateTitle("正在检查更新…");
        try{
            var found=await PutongRelease.Latest();
            if(closing)return;
            var ignore=!manual&&File.Exists(IgnoreFile)?File.ReadAllText(IgnoreFile):null;
            available=found.Newer(ignore)?found:null;
            UpdateTitle(null);
            if(manual){
                if(available!=null)Offer(found);
                else MessageBox.Show("扑通 "+PutongRelease.Current.ToString(3)+" 已是最新版本。","扑通");
            }
        }catch{
            if(closing)return;
            UpdateTitle(null);
            if(manual)MessageBox.Show("暂时无法从 GitHub 确认新版本。请稍后重试。","扑通");
        }
    }
    async void Offer(PutongRelease found){
        if(updating!=null||closing)return;
        DialogResult choice;
        using(var box=new Form()){
            box.Text="扑通 "+found.Number.ToString(3)+" 有什么新变化？";
            box.Icon=tray.Icon;box.StartPosition=FormStartPosition.CenterScreen;
            box.FormBorderStyle=FormBorderStyle.FixedDialog;box.MinimizeBox=false;box.MaximizeBox=false;
            box.Font=new Font("Microsoft YaHei UI",10);box.AutoScaleMode=AutoScaleMode.Dpi;
            box.ClientSize=new Size(448,254);
            box.Controls.Add(new TextBox{ReadOnly=true,Multiline=true,BorderStyle=BorderStyle.None,TabStop=false,
                ScrollBars=ScrollBars.Vertical,Text=found.Summary.Replace("\n",Environment.NewLine),
                Location=new Point(22,20),Size=new Size(408,125)});
            box.Controls.Add(new Label{Text="当前版本 "+PutongRelease.Current.ToString(3)+"。更新会保留大小和音效设置。",
                Location=new Point(22,155),Size=new Size(409,35)});
            var skip=new Button{Text="忽略此版本",DialogResult=System.Windows.Forms.DialogResult.Ignore,Location=new Point(18,200),Size=new Size(110,36)};
            var later=new Button{Text="稍后",DialogResult=System.Windows.Forms.DialogResult.Cancel,Location=new Point(207,200),Size=new Size(90,36)};
            var update=new Button{Text="更新并重启",DialogResult=System.Windows.Forms.DialogResult.OK,Location=new Point(309,200),Size=new Size(119,36)};
            box.Controls.AddRange(new Control[]{skip,later,update});
            box.CancelButton=later;box.AcceptButton=update;box.ActiveControl=later;
            UpdateTitle("查看更新…");
            choice=box.ShowDialog();
            UpdateTitle(null);
        }
        if(choice==System.Windows.Forms.DialogResult.Ignore){
            try{File.WriteAllText(IgnoreFile,found.tag_name);available=null;UpdateTitle(null);}
            catch{MessageBox.Show("无法保存更新偏好。","扑通");}
        }
        if(choice!=System.Windows.Forms.DialogResult.OK)return;
        UpdateTitle("正在下载并验证…");
        try{
            var bytes=await found.Download();
            if(closing)return;
            found.Restart(bytes);
            Close();
        }catch{
            if(closing)return;
            UpdateTitle(null);
            MessageBox.Show("更新未完成。请检查网络、磁盘空间和扑通所在文件夹的写入权限后重试。","扑通");
        }
    }
}
