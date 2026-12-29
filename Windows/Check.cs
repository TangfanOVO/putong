using System;
using System.IO;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.Collections.Generic;
using System.Windows;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Pixel=System.Drawing.Point;

partial class Seal {
    [DllImport("user32.dll")] static extern IntPtr WindowFromPoint(Pixel point);
    [DllImport("user32.dll")] static extern bool GetWindowRect(IntPtr window,out BoundsPx bounds);
    async Task CheckTargets(){
        // Layered-window styles alone miss WebView2's secondary input HWND.
        // Compare actual OS hit targets at the same physical pixels on either
        // side of a hide/show. No system mouse clicks, captures or window titles.
        BoundsPx area;
        if(!GetWindowRect(hwnd,out area))throw new Exception("No window rectangle");
        var points=new List<Pixel>();
        for(int y=area.y+1;y<area.bottom;y+=9)
            for(int x=area.x+1;x<area.right;x+=9)points.Add(new Pixel(x,y));
        for(int pass=0;pass<2;pass++){
            Hide();renderer.Hide();await Task.Delay(180);
            var before=points.ConvertAll(p=>WindowFromPoint(p));
            renderer.Show();ParkRenderer();Show();await Task.Delay(360);
            int unchanged=0;
            for(int i=0;i<points.Count;i++)if(WindowFromPoint(points[i])==before[i])unchanged++;
            Log("OS hit targets unchanged "+unchanged+"/"+points.Count);
            if(points.Count==0 || unchanged!=points.Count)throw new Exception("Hit target changed");
        }
    }
    static void Log(string text){File.AppendAllText(Path.Combine(dir,"self-test.txt"),text+Environment.NewLine);}
    int barrier;
    async Task Expect(string expression) {
        // PostWebMessageAsJson is asynchronous. Wait for a marker on the
        // same channel before evaluating any assertion or advancing a clip.
        int ticket=++barrier;
        core.PostWebMessageAsJson("{\"check\":"+ticket+"}");
        for(int i=0;;i++){
            if(await core.ExecuteScriptAsync("window.testTicket==="+ticket)=="true")break;
            if(i>=50)throw new Exception("Test message not delivered");
            await Task.Delay(10);
        }
        var ok=await core.ExecuteScriptAsync("!!("+expression+")");
        if(ok!="true")throw new Exception("Check failed: "+expression+" ("+ok+")");
    }
    async Task CheckCamera(Pixel p){
        // Feed relative packets into the same sampler as WM_INPUT, with a
        // fixed crosshair. This never hides, warps or generates real input.
        var crosshair=new Pixel(960,540);
        gameMode=GameMode.Auto;last=p;
        Input("start",last,21,0);
        ApplyContext(true,false);
        Accumulate(new Mouse{dx=70,dy=-80});
        if(SamplePosition(p)!=p)throw new Exception("Visible game cursor must use screen coordinates");
        Buttons(4,0,p,13000);
        Accumulate(new Mouse{dx=88,dy=-40});
        ApplyContext(true,true);
        cameraBounds=new System.Drawing.Rectangle(0,0,1920,1080);
        Accumulate(new Mouse{dx=32,dy=10});
        Accumulate(new Mouse{motion=1,dx=50000,dy=60000});
        last=SamplePosition(crosshair);
        if(last!=new Pixel(p.X+120,p.Y-30) || SamplePosition(crosshair)!=last)
            throw new Exception("Relative motion, absolute rejection or stationary lock");
        Input("move",last);
        await Task.Delay(60);
        await Expect("gameInput && !ballFollow && !petPress && lastInput[0]===530 && lastInput[1]===270");
        Accumulate(new Mouse{dx=111,dy=222});
        ApplyContext(true,false);
        if(!game || relative || SamplePosition(p)!=p)throw new Exception("Cursor restored before release");
        Buttons(8,0,p,13040);
        gameMode=GameMode.Always;ApplyContext(false,true);
        cameraBounds=new System.Drawing.Rectangle(-1920,-80,1920,1080);
        last=new Pixel(-60,45);
        Accumulate(new Mouse{dx=int.MaxValue,dy=int.MinValue});
        last=SamplePosition(crosshair);
        if(last!=new Pixel(-1,-80))throw new Exception("Monitor limits");
        Accumulate(new Mouse{dx=-7,dy=2});
        if(SamplePosition(crosshair)!=new Pixel(-8,-78))throw new Exception("Reverse at edge");
        Accumulate(new Mouse{dx=44,dy=99});ResetButtons();
        if(relative || motionX!=0 || motionY!=0)throw new Exception("Focus reset");
        gameMode=GameMode.Off;ApplyContext(true,true);
        if(relative || game || SamplePosition(p)!=p)throw new Exception("Game mode disabled");
        last=p;gameMode=GameMode.Auto;
        Log("PASS visible, locked, relative XY, stationary, absolute rejection, recapture, monitor edges, focus reset and disabled");
    }
    async Task CheckGameInput(Pixel p){
        var far=new Pixel(p.X+110,p.Y+25);
        // Exercise the native probes without changing focus or moving the actual pointer.
        CheckContext(true);
        gameMode=GameMode.Off;ApplyContext(true,true);
        if(game)throw new Exception("Desktop preference");
        gameMode=GameMode.Always;ApplyContext(false,false);
        if(!game)throw new Exception("Windowed game preference");
        gameMode=GameMode.Auto;ApplyContext(true,false);
        if(!game)throw new Exception("Full screen");
        ApplyContext(false,false);
        if(game)throw new Exception("Return to desktop");
        Input("start",p,21,0);
        Buttons(1,0,p,11000);Input("move",far);
        await Task.Delay(60);await Expect("ballFollow && !!petPress");
        // A missed raw UP must recover even if the pointer never moves again.
        SampleButtons(0,p,11050);
        await Task.Delay(60);await Expect("!ballFollow && !petPress && key!=='ball'");
        Buttons(4,0,p,11080);SampleButtons(0,p,11100);Buttons(1,0,p,11120);
        await Task.Delay(60);await Expect("key==='left'");
        Input("move",far);ApplyContext(false,true);ApplyContext(false,false);
        if(!game)throw new Exception("Capture ended before button up");
        await Task.Delay(60);await Expect("gameInput && !petPress && !ballFollow && key==='left'");
        Buttons(4,0,p,11130);
        await Expect("(()=>{if(nextPat==='right')advance(.28);return key==='right'})()");
        Buttons(2,0,p,11140);Buttons(1,0,p,11150);Input("move",far);
        await Expect("(()=>{if(nextPat==='left')advance(.28);return key==='left' && !ballFollow && !petPress})()");
        Buttons(10,0,p,11160);
        Buttons(1,0,p,11200);Buttons(2,0,p,11230);Buttons(1,0,p,11260);
        await Task.Delay(60);await Expect("key==='left' && !petPress");
        for(int i=0;i<100;i++)Input("move",i%2==0?p:far);
        await Task.Delay(70);await Expect("!ballFollow && !petPress");
        ResetButtons();ApplyContext(false,false);
        Buttons(1,0,p,11400);Input("move",far);
        await Task.Delay(60);await Expect("!gameInput && ballFollow");
        ResetButtons();
        await Task.Delay(60);await Expect("!ballFollow && !petPress");
        Buttons(3,0,p,12000);
        await Task.Delay(60);await Expect("!petPress && key==='left'");
        if(held!=0)throw new Exception("Down and up in the same packet");
        Log("PASS auto / always / off, lost releases, game capture mid-drag, alternating buttons, held camera, repeated left and desktop recovery");
    }
    async Task CheckButtonSamples(Pixel p){
        Input("start",p,21,0);
        ResetButtons();ignored=5;
        SampleButtons(5,p,14000);
        if(held!=0)throw new Exception("Carried a click across focus");
        SampleButtons(0,p,14020);
        // Entire drag without a single WM_INPUT button packet.
        SampleButtons(1,p,14040);
        SampleButtons(1,p,14056);
        Buttons(1,0,p,14040); // delayed copy, must not become a double click
        if(lastClick!=14040 || held!=1)throw new Exception("Duplicate left edge");
        Input("move",new Pixel(p.X+70,p.Y));
        await Expect("ballFollow && !!petPress");
        SampleButtons(1,p,14250);
        await Expect("ballFollow && holdUntilSample>performance.now()");
        SampleButtons(0,p,14270);
        await Expect("!ballFollow && !petPress && key!=='ball'");
        ApplyContext(true,false);
        SampleButtons(4,p,14300);
        Input("move",new Pixel(p.X+100,p.Y+60));
        await Expect("gameInput && key==='right' && !petPress");
        SampleButtons(0,p,14340);SampleButtons(1,p,14360);
        await Expect("(()=>{if(nextPat==='left')advance(.28);return key==='left'&&!ballFollow})()");
        SampleButtons(0,p,14390);
        ResetButtons();ApplyContext(false,false);
        if(held!=0||polled!=0)throw new Exception("Sampled state leaked");
        // A missing UP together with loss of further host messages must
        // still self-heal while idle, without a restart or another click.
        Input("left",p);Input("move",new Pixel(p.X+70,p.Y));
        await Expect("ballFollow && !!petPress");
        await Task.Delay(1150);
        await Expect("!ballFollow && !petPress && key!=='ball'");
        Input("held");Input("move",p);
        await Expect("!ballFollow && !petPress");
        Log("PASS missing L/R down, delayed raw duplicate, stationary release, focus guard, moving game pats, silent host");
    }
    async Task CheckPreview(){
        // Exercise the menu path without starting the user's browser. Use an
        // independent, hidden WebView so the desktop's script is never injected.
        var controller=await core.Environment.CreateCoreWebView2ControllerAsync(hwnd);
        try{
            controller.IsVisible=false;
            controller.Bounds=new System.Drawing.Rectangle(0,0,1024,720);
            var tab=controller.CoreWebView2;
            await tab.AddScriptToExecuteOnDocumentCreatedAsync("delete window.WebSocket");
            tab.NavigationStarting+=(s,e)=>{if(!new Uri(e.Uri).IsFile)e.Cancel=true;};
            foreach(bool white in new[]{false,true}){
                string file=null;
                if(!TryPreview(white,path=>file=path) || !File.Exists(file) ||
                   Path.GetExtension(file)!=".html" || file.Contains("?"))
                    throw new Exception("Expected a local HTML document");
                tab.Navigate(new Uri(file).AbsoluteUri);
                string petId=white?"harp":"spotted";
                // .NET Framework treats '?' as part of a file URI's LocalPath.
                // The browser owns the suffix. Compare the underlying file separately.
                string suffix="?pet="+petId+"#play";
                for(int i=0;;i++){
                    await Task.Delay(100);
                    var at=tab.Source;
                    if(at!=null && at.EndsWith(suffix,StringComparison.Ordinal) &&
                        IsScene(at.Substring(0,at.Length-suffix.Length)) &&
                        await tab.ExecuteScriptAsync("typeof ready!='undefined'&&ready&&!desktop&&isPlay()&&!landing&&document.body.dataset.pet==='"+
                            petId+"'")=="true")break;
                    if(i>=90)throw new Exception("Cannot load offline preview "+petId);
                }
                await tab.ExecuteScriptAsync("document.getElementById('sheetTab').click()");
                for(int i=0;;i++){
                    await Task.Delay(70);
                    if(await tab.ExecuteScriptAsync("location.hash==='#sheet'&&tab==='sheet'&&!document.getElementById('sheet').hidden")=="true")break;
                    if(i>=30)throw new Exception("Cannot open action sheet "+petId);
                }
                int attempts=0;
                if(!TryPreview(white,path=>{
                    if(++attempts==1)throw new System.ComponentModel.Win32Exception(2);
                    if(path!="https://tangfanovo.github.io/putong/?pet="+petId+"#play")
                        throw new Exception("Incorrect fallback");
                }) || attempts!=2 || TryPreview(white,path=>{throw new System.ComponentModel.Win32Exception(1155);}))
                    throw new Exception("Shell failure handling");
                Log("PASS offline preview, action sheet, default browser fallback and no association: "+petId);
            }
        }finally{controller.Close();}
    }
    async Task Check(bool gpu) {
        try{
            Log("ready GPU="+gpu+" DPI="+GetDpiForWindow(hwnd));
            await core.ExecuteScriptAsync("chrome.webview.addEventListener('message',e=>{if(e.data.check)window.testTicket=e.data.check})");
            var offer=new PutongRelease{tag_name="v99.10.3",body="新伙伴\r\n\r\n更多",
                assets=new[]{new PutongRelease.Asset{name="Putong-Windows-x64.exe",size=3,
                    digest="sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"}}};
            if(!offer.Newer(null)||offer.Newer(offer.tag_name)||offer.Summary!="新伙伴")throw new Exception("Update notice");
            offer.Verify(new byte[]{97,98,99});
            try{offer.Verify(new byte[]{97,98,100});throw new Exception("Digest mismatch accepted");}
            catch(InvalidDataException){}
            Log("PASS update version, ignore, notes, digest rejection");
            // Check registration and removal before pumping any real events.
            Listen(true); Listen(false);
            if((GetWindowLong(hwnd,ExStyle)&(ClickThrough|NoActivate))!=(ClickThrough|NoActivate))
                throw new Exception("Window styles missing");
            await Expect("desktop && W>215 && H>208 && document.documentElement.classList.contains('desktop')");
            await Expect("getComputedStyle(document.body).backgroundColor==='rgba(0, 0, 0, 0)'");
            if(gpu){
                await Expect("(()=>{desktopInput('pet',0,0,1);draw();return harp && !gl.getError()})()");
                await Expect("(()=>{desktopInput('pet',0,0,0);draw();return !harp && !gl.getError()})()");
                Log("PASS harp and spotted meshes");
            }
            var p=new Pixel(410,300);
            Input("start",new Pixel(120,450),21,0);
            Input("move",p);
            await Task.Delay(160);
            await Expect("(()=>{for(let i=0;i<30;i++)advance(1/60);return Math.hypot(centerX-410,centerY-300)<3})()");
            Buttons(1,0,p,6000);
            await Task.Delay(50);await Expect("key==='left'");
            Buttons(2,0,p,6030);Buttons(1,0,p,6090);
            await Task.Delay(50);await Expect("key==='both'");
            Buttons(2,0,p,6150);Buttons(4,0,p,6200);
            await Task.Delay(50);await Expect("key==='right'");
            Buttons(1,0,p,6220);
            await Task.Delay(50);await Expect("key==='both' && !petPress");
            Buttons(10,0,p,6250);
            Buttons(1,0,p,6260);Buttons(4,0,p,6270);
            await Task.Delay(50);await Expect("key==='both' && !petPress");
            Buttons(10,0,p,6290);
            Buttons(16,0,p,6300);
            await Task.Delay(50);await Expect("key==='both'");
            Buttons(1,0,p,9000);Input("move",new Pixel(520,315));
            await Task.Delay(50);await Expect("ballFollow&&key==='ball'");
            Buttons(2,0,p,9100);
            await Expect("(()=>{advance(1.01);return !ballFollow})()");
            await CheckGameInput(p);
            await CheckCamera(p);
            await CheckButtonSamples(p);
            Buttons(0x400,120,p,9200);
            await Task.Delay(50);await Expect("key==='roll'");
            Buttons(0x400,-120,p,9300);Buttons(0x400,120,p,9400);
            await Task.Delay(50);await Expect("key==='roll' && mirrorMotion");
            await Expect("(()=>{frame=21;draw();return rig[10]<-.95})()");
            await Expect(@"[1,-1].every(sign=>{
                desktopInput('start',520,-315,21,0);
                for(let i=0;i<36;i++){
                    const a=sign*i*Math.PI/8;
                    desktopInput('move',520+76*Math.cos(a),-315-76*Math.sin(a))
                }
                advance(.3);draw();desktopInput('wheel',520,-315,0,50);
                return key==='dizzy'&&sign*rig[1]<0&&mirrorMotion===(sign===1)
            })");
            Input("stop");await Task.Delay(50);await Expect("!playing&&!audible");
            Input("start",p,21,0);
            await Task.Delay(60);
            await Expect("(()=>{for(let i=0;i<380;i++)advance(1/60);return key==='sleep'})()");
            await Expect("(()=>{draw();return ctx.getImageData(0,0,overlay.width,overlay.height).data.some((c,i)=>i%4===3 && c>127)})()");
            await Expect("(()=>{follow();yaw=180;draw();desktopInput('right',410,-300);advance(.22);draw();return Math.abs(wrap(yaw-180))<.001 && key==='right' && (!gl||!gl.getError())})()");
            await Expect(@"!gl || reduced.matches || (()=>{
                desktopInput('start',520,-315,21,0);yaw=0;
                const look=(x,y)=>{
                    desktopInput('move',520+x,-315-y);
                    for(let i=0;i<24;i++)advance(1/60);
                    draw();return yaw===0&&!hop&&centerX===520&&centerY===315
                };
                if(!look(0,-31)||rig[6*16+2]<.5||steering.lift<.98)return false;
                if(!look(0,31)||rig[6*16+2]>-.2||steering.lift>-.5)return false;
                if(!look(31,0)||steering.look<46)return false;
                desktopInput('move',520+watchRadius(21)*1.24,-315);
                for(let i=0;i<50;i++)advance(1/60);
                draw();return yaw>13&&yaw<15&&steering.look>46&&!hop
            })()");
            await Expect(@"!gl || reduced.matches || [13,14].every(a=>{
                desktopInput('action',0,0,a);
                for(let i=0;i<48;i++)advance(1/60);
                draw();
                return rest&&rest.side===(a===14)&&rest.t===24&&!gl.getError()
                  &&(a!==14||(rig[3*16+10]>.82&&rig[6*16+10]>.9))
            })");
            await core.ExecuteScriptAsync("follow();yaw=46;run(false);draw()");
            await Task.Delay(480);
            Log("PASS registration, both chord orders, chase, drag, dizzy, posture, sleep, suspend, click-through styles");
            var bmp=new RenderTargetBitmap(436,420,192,192,PixelFormats.Pbgra32);
            bmp.Render(this);
            var enc=new PngBitmapEncoder();enc.Frames.Add(BitmapFrame.Create(bmp));
            using(var stream=File.Create(Path.Combine(dir,"panel.png")))enc.Save(stream);
            var pixels=new byte[436*420*4];
            bmp.CopyPixels(pixels,436*4,0);
            int opaque=0;
            for(int i=3;i<pixels.Length;i+=4)if(pixels[i]>200)opaque++;
            Log("panel corner="+pixels[3]+" opaque="+opaque);
            if(pixels[3]!=0||opaque<900||opaque>90000)throw new Exception("Panel is blank or opaque");
            await CheckTargets();
            await CheckPreview();
            Input("start",p,21,0);
            await Task.Delay(220);
            await Expect("playing && frame>0");
            Log("PASS");
            Close();
        }catch(Exception ex){Fail(ex);}
    }
}
