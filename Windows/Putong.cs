using System;
using System.IO;
using System.Threading.Tasks;
using System.Windows;
using System.Windows.Media;
using System.Windows.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.Wpf;
using Forms=System.Windows.Forms;
using Pixel=System.Drawing.Point;
using Timer=System.Windows.Threading.DispatcherTimer;

partial class Seal : Window {
    static readonly string dir=AppDomain.CurrentDomain.BaseDirectory;
    readonly string page=Path.Combine(Bundle.Assets,"scene.html");
    readonly string data=Bundle.Data;
    readonly JavaScriptSerializer json=new JavaScriptSerializer();
    readonly WebView2CompositionControl web=new WebView2CompositionControl();
    readonly Window renderer=new Window();
    readonly Timer timeout=new Timer{Interval=TimeSpan.FromSeconds(25)};
    readonly bool testing;
    CoreWebView2 core;
    PreviewLink link;
    bool ready,paused,preview,active,closing;
    public static int RunSeal(bool test) {
        CoreWebView2Environment.SetLoaderDllFolderPath(Bundle.Assets);
        try { CoreWebView2Environment.GetAvailableBrowserVersionString(); }
        catch(WebView2RuntimeNotFoundException){
            if(test)throw;
            var reply=MessageBox.Show("这台电脑还需要 Microsoft Edge WebView2 运行时。打开微软官方下载页吗？",
                "扑通",MessageBoxButton.YesNo);
            if(reply==MessageBoxResult.Yes)System.Diagnostics.Process.Start("https://developer.microsoft.com/microsoft-edge/webview2/");
            return 1;
        }
        var app=new Application();
        var panel=new Seal(test);
        app.DispatcherUnhandledException+=(s,e)=>{e.Handled=true;panel.Fail(e.Exception);};
        return app.Run(panel);
    }
    Seal(bool test) {
        testing=test;
        Title="扑通 · 海豹光标";
        WindowStyle=WindowStyle.None;
        ResizeMode=ResizeMode.NoResize;
        Width=218; Height=210; Left=24; Top=24;
        AllowsTransparency=true;
        Background=Brushes.Transparent;
        ShowInTaskbar=false; ShowActivated=false; Topmost=true; Focusable=false;
        IsHitTestVisible=false;
        web.DefaultBackgroundColor=System.Drawing.Color.Transparent;
        web.IsHitTestVisible=false;
        // Chromium has its own native input surface behind the transparent
        // WPF panel. Keep the renderer outside the virtual desktop and share
        // its live visual. Only a click-through WPF drawing follows the mouse.
        renderer.WindowStyle=WindowStyle.None;
        renderer.ResizeMode=ResizeMode.NoResize;
        renderer.ShowInTaskbar=false;
        renderer.ShowActivated=false;
        renderer.Focusable=false;
        renderer.IsHitTestVisible=false;
        renderer.Width=Width;renderer.Height=Height;
        renderer.Left=-30000;renderer.Top=-30000;
        renderer.Content=web;
        Content=new System.Windows.Shapes.Rectangle {
            Fill=new VisualBrush(web){Stretch=Stretch.Fill},IsHitTestVisible=false
        };
        SourceInitialized+=delegate{SetupInput();};
        Loaded+=LoadScene;
        timeout.Tick+=delegate{Fail(new TimeoutException("载入海豹超时"));};
        Closed+=delegate{
            closing=true; timeout.Stop();Listen(false);
            if(link!=null)link.Dispose();
            if(tray!=null)tray.Dispose();
            web.Dispose();
            renderer.Close();
        };
    }
    async void LoadScene(object sender,RoutedEventArgs args) {
        try {
            renderer.Show();
            ParkRenderer();
            timeout.Start();
            Directory.CreateDirectory(data);
            if(!testing){ReadPreferences();SetupTray();}
            var env=await CoreWebView2Environment.CreateAsync(null,
                Path.Combine(data,testing?"测试":"WebView2"),
                new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required --disable-backgrounding-occluded-windows --disable-renderer-backgrounding"));
            await web.EnsureCoreWebView2Async(env);
            core=web.CoreWebView2;
            core.Settings.AreDefaultContextMenusEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.NewWindowRequested+=(s,e)=>e.Handled=true;
            core.PermissionRequested+=(s,e)=>e.State=CoreWebView2PermissionState.Deny;
            core.NavigationStarting+=(s,e)=>e.Cancel=!IsScene(e.Uri);
            core.NavigationCompleted+=(s,e)=>{if(!e.IsSuccess && !closing)Fail(new Exception(e.WebErrorStatus.ToString()));};
            core.ProcessFailed+=(s,e)=>{
                if(!closing && e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited){
                    SuspendSeal();ready=false;timeout.Start();core.Reload();
                }
            };
            core.WebMessageReceived+=Received;
            await core.AddScriptToExecuteOnDocumentCreatedAsync("window.putongPanel=true");
            core.Navigate(new Uri(page).AbsoluteUri);
        }catch(Exception ex){Fail(ex);}
    }
    bool IsScene(string url) {
        Uri u;
        return Uri.TryCreate(url,UriKind.Absolute,out u) && u.IsFile &&
            String.Equals(u.LocalPath,page,StringComparison.OrdinalIgnoreCase);
    }
    async void Received(object sender,CoreWebView2WebMessageReceivedEventArgs e) {
        if(closing || !IsScene(e.Source))return;
        var msg=json.Deserialize<Dictionary<string,object>>(e.WebMessageAsJson);
        if(msg.ContainsKey("error")){Fail(new Exception(msg["error"].ToString()));return;}
        if(msg.ContainsKey("ready")){
            if(ready)return;
            ready=true;timeout.Stop();
            if(testing){await Check((bool)msg["gpu"]);return;}
            if(link==null) {
                link=new PreviewLink(inside=>{preview=inside;Refresh();});
                link.Start();
            }
            Refresh();
        }else if(active && msg.ContainsKey("x") && msg.ContainsKey("y")){
            Position(Convert.ToDouble(msg["x"]),Convert.ToDouble(msg["y"]));
        }
    }
    void Input(string kind,Pixel p=default(Pixel),double a=0,double b=0){
        if(!ready || closing)return;
        core.PostWebMessageAsJson(json.Serialize(new object[]{kind,p.X/scale,-p.Y/scale,a,b}));
    }
    void SuspendSeal() {
        Listen(false);active=false;
        Input("stop");
        Hide();
    }
    void Refresh(){
        if(!ready || closing)return;
        if(paused || preview){if(active)SuspendSeal();return;}
        if(active)return;
        Show();
        scale=GetDpiForWindow(hwnd)/96.0;
        GetCursorPos(out last);
        Position(last.X/scale,-last.Y/scale);
        active=true;
        Input("pet",new Pixel(),pet);
        Input("start",last,sizes[size],volumes[volume]);
        Listen(true);
    }
    void Fail(Exception ex) {
        if(closing)return;
        closing=true;
        Listen(false);
        if(testing)Log("FAIL "+ex);
        else MessageBox.Show(ex.Message,"扑通未能运行");
        Application.Current.Shutdown(1);
    }
}
