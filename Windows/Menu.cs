using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Windows.Forms;

partial class Seal {
    NotifyIcon tray;
    int size=1,volume=2,pet=0;
    static readonly string[] petNames={"斑海豹","竖琴海豹 · 雪团"};
    static readonly int[] sizes={15,21,28};
    static readonly double[] volumes={0,.2,.42,.72};
    string Prefs { get { return Path.Combine(data,"偏好.txt"); } }
    void ReadPreferences(){
        if(!File.Exists(Prefs))return;
        int s,v;
        var lines=File.ReadAllLines(Prefs);
        if(lines.Length>=2 && int.TryParse(lines[0],out s) && int.TryParse(lines[1],out v) &&
            s>=0 && s<sizes.Length && v>=0 && v<volumes.Length){size=s;volume=v;}
        if(lines.Length>=3 && lines[2]=="1")pet=1;
        if(lines.Length>=4 && lines[3]=="Always")gameMode=GameMode.Always;
        if(lines.Length>=4 && lines[3]=="Off")gameMode=GameMode.Off;
    }
    void Save(){
        File.WriteAllLines(Prefs,new[]{size.ToString(),volume.ToString(),pet.ToString(),gameMode.ToString()});
    }
    static string PreviewUrl(bool harp){
        return "https://tangfanovo.github.io/putong/?pet="+(harp?"harp":"spotted")+"#play";
    }
    static bool TryPreview(bool harp,Action<string> open){
        try{
            open(Bundle.PreviewFile(harp));
            return true;
        }catch(Exception){
            // A blocked file association or read-only cache need not
            // prevent the default HTTPS browser from opening the same pet.
            try{open(PreviewUrl(harp));return true;}
            catch(Exception){return false;}
        }
    }
    void OpenPreview(){
        bool harp=pet==1;
        if(!TryPreview(harp,path=>{
            using(Process.Start(new ProcessStartInfo(path){UseShellExecute=true})){}
        })){
            MessageBox.Show("无法打开默认浏览器。请在浏览器里打开这个地址：\n\n"+PreviewUrl(harp),
                "扑通",MessageBoxButtons.OK,MessageBoxIcon.Information);
        }
    }
    void SetupTray(){
        var menu=new ContextMenuStrip();
        tray=new NotifyIcon{Icon=System.Drawing.Icon.ExtractAssociatedIcon(Process.GetCurrentProcess().MainModule.FileName),
            ContextMenuStrip=menu,Text="扑通 · "+petNames[pet],Visible=true};
        var toggle=new ToolStripMenuItem();
        toggle.Click+=delegate{paused=!paused;Refresh();};
        tray.DoubleClick+=delegate{paused=!paused;Refresh();};
        var heading=menu.Items.Add(tray.Text);
        heading.Enabled=false;
        var species=new ToolStripMenuItem("品种");
        menu.Items.Add(species);
        foreach(var name in petNames){
            int i=species.DropDownItems.Count;
            species.DropDownItems.Add(name,null,delegate{
                pet=i;Save();heading.Text=tray.Text="扑通 · "+petNames[pet];
                if(active)Input("pet",new Point(),pet);
            });
        }
        menu.Items.Add(toggle);
        var gameMenu=new ToolStripMenuItem("游戏兼容");
        menu.Items.Add(gameMenu);
        foreach(var title in new[]{"自动 · 全屏或锁定指针时","始终开启 · 窗口游戏","关闭 · 保留拖动顶球"}){
            int i=gameMenu.DropDownItems.Count;
            gameMenu.DropDownItems.Add(title,null,delegate{
                gameMode=(GameMode)i;Save();
                if(active)CheckContext(false);
            });
        }
        var scaleMenu=new ToolStripMenuItem("大小");
        var soundMenu=new ToolStripMenuItem("音效");
        var actions=new ToolStripMenuItem("做个动作");
        menu.Items.Add(scaleMenu);
        menu.Items.Add(soundMenu);
        menu.Items.Add(actions);
        foreach(var title in new[]{"小","中","大"}){
            int i=scaleMenu.DropDownItems.Count;
            scaleMenu.DropDownItems.Add(title,null,delegate{size=i;Save();if(active)Input("size",new Point(),sizes[i]);});
        }
        foreach(var title in new[]{"静音","轻声","标准","响亮"}){
            int i=soundMenu.DropDownItems.Count;
            soundMenu.DropDownItems.Add(title,null,delegate{volume=i;Save();if(active)Input("volume",new Point(),volumes[i]);});
        }
        foreach(var title in new[]{"拍左鳍 · 左键","拍右鳍 · 右键","双鳍连拍 · 中键、左右键同按或双击","顶球 · 拖动","思考","打滚 · 滚轮","转晕","伸懒腰","叫一声","坐起","睡觉","睡醒","蹭蹭转圈","挺胸拍肚皮","侧躺拍肚皮"}){
            int i=actions.DropDownItems.Count;
            actions.DropDownItems.Add(title,null,delegate{
                if(!ready || preview)return;
                paused=false;Refresh();Input("action",new Point(),i);
            });
        }
        menu.Items.Add(new ToolStripSeparator());
        menu.Items.Add("打开试玩和动作表",null,delegate{OpenPreview();});
        SetupUpdates(menu);
        menu.Items.Add("退出扑通",null,delegate{Close();});
        menu.Opening+=delegate{
            menuOpen=true;
            ResetButtons();
            for(int i=0;i<gameMenu.DropDownItems.Count;i++)((ToolStripMenuItem)gameMenu.DropDownItems[i]).Checked=i==(int)gameMode;
            toggle.Text=paused?"继续跟随":"暂停并隐藏";
            for(int i=0;i<petNames.Length;i++)((ToolStripMenuItem)species.DropDownItems[i]).Checked=i==pet;
            actions.Enabled=ready && !preview;
            for(int i=0;i<sizes.Length;i++)((ToolStripMenuItem)scaleMenu.DropDownItems[i]).Checked=i==size;
            for(int i=0;i<volumes.Length;i++)((ToolStripMenuItem)soundMenu.DropDownItems[i]).Checked=i==volume;
        };
        menu.Closed+=delegate{ignored=MouseState();menuOpen=false;};
    }
}
