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
    [StructLayout(LayoutKind.Sequential)] struct BoundsPx {public int x,y,right,bottom;}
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
    async Task Expect(string expression) {
        var ok=await core.ExecuteScriptAsync("!!("+expression+")");
        if(ok!="true")throw new Exception("Check failed: "+expression+" ("+ok+")");
    }
    async Task Check(bool gpu) {
        try{
            Log("ready GPU="+gpu+" DPI="+GetDpiForWindow(hwnd));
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
            Input("start",p,21,0);
            await Task.Delay(220);
            await Expect("playing && frame>0");
            Log("PASS");
            Close();
        }catch(Exception ex){Fail(ex);}
    }
}
