using System;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using System.Windows.Threading;
using Point = System.Drawing.Point;
using Rectangle = System.Drawing.Rectangle;
using Forms = System.Windows.Forms;

partial class Seal {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int index,int val);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetShellWindow();
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr window,System.Text.StringBuilder name,int size);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr window,out BoundsPx rect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr window,ref Point pt);
    [DllImport("user32.dll")] static extern bool GetClipCursor(out BoundsPx rect);
    [DllImport("user32.dll")] static extern bool GetCursorInfo(ref CursorState info);
    [StructLayout(LayoutKind.Sequential)]
    struct CursorState {public int size,flags;public IntPtr cursor;public Point position;}
    [StructLayout(LayoutKind.Sequential)] struct BoundsPx {public int x,y,right,bottom;}
    [DllImport("user32.dll")] static extern uint GetMessageTime();
    [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterRawInputDevices(Device[] devices,uint count,uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr id,uint cmd,out Mouse mouse,ref uint bytes,uint header);
    [StructLayout(LayoutKind.Sequential)]
    struct Device {public ushort page,usage;public uint flags;public IntPtr target;}
    // x64 RAWINPUTHEADER followed by RAWMOUSE. No keyboard registration.
    [StructLayout(LayoutKind.Explicit,Size=48)]
    struct Mouse {
        [FieldOffset(0)] public uint type;
        [FieldOffset(24)] public ushort motion;
        [FieldOffset(28)] public ushort buttons;
        [FieldOffset(30)] public short wheel;
        [FieldOffset(36)] public int dx;
        [FieldOffset(40)] public int dy;
    }
    const int ExStyle=-20, ClickThrough=0x20, Tool=0x80, NoActivate=0x08000000;
    const uint InputSink=0x100, Remove=1, ReadInput=0x10000003;
    IntPtr hwnd;
    readonly DispatcherTimer tick=new DispatcherTimer {Interval=TimeSpan.FromMilliseconds(16)};
    bool listening,menuOpen;
    uint lastClick;
    int held,ignored,polled;
    uint lastHold;
    enum GameMode { Auto, Always, Off }
    GameMode gameMode;
    bool game,fullScreen;
    IntPtr foreground;
    int screenCheck;
    Point last,down;
    // The game can keep teleporting the Windows pointer to the crosshair.
    // Only the seal gets a virtual position. Never move or clip the OS cursor.
    bool relative;
    Rectangle cameraBounds;
    long motionX,motionY;
    void ClearMotion(){
        relative=false;
        motionX=motionY=0;
    }
    void Accumulate(Mouse m){
        // Absolute devices report coordinates, not deltas. Keep button
        // processing independent of the movement in the same packet.
        const int MoveAbsolute=1;
        if((m.motion&MoveAbsolute)!=0 || gameMode==GameMode.Off)return;
        if(!game && held==0 && (m.buttons&5)==0)return;
        motionX+=m.dx;motionY+=m.dy;
    }
    Point SamplePosition(Point cursor){
        // One sample per animation tick even for high polling rate mice.
        // Clamping here discards overshoot so reversing works at either edge.
        if(relative){
            cursor.X=(int)Math.Max(cameraBounds.Left,Math.Min(cameraBounds.Right-1,last.X+motionX));
            cursor.Y=(int)Math.Max(cameraBounds.Top,Math.Min(cameraBounds.Bottom-1,last.Y+motionY));
        }
        motionX=motionY=0;
        return cursor;
    }
    double scale=1;
    // Use only the current physical button bits. WM_INPUT still handles
    // quick taps that begin and end between two samples.
    static int MouseState(){
        return (GetAsyncKeyState(1)<0?1:0) | (GetAsyncKeyState(2)<0?4:0);
    }
    void ReleaseMissing(int state){
        int lost=held & ~state;
        if(lost==0)return;
        held&=state;polled&=state;lastClick=0;
        if(!game && (lost&1)!=0)Input("cancel");
    }
    void SampleButtons(int state,Point p,uint now){
        ignored&=state;
        ReleaseMissing(state);
        int pressed=state & ~held & ~ignored;
        if(pressed!=0){
            Buttons(pressed,0,p,now);
            // A delayed raw packet must not turn a single press into a double.
            polled|=pressed;
        }
        if(!game && (held&1)!=0 && unchecked(now-lastHold)>=180){
            lastHold=now;
            Input("held");
        }
    }
    void ResetButtons(){
        held=polled=0;lastClick=0;
        // A button already down on resume belongs to the previous context.
        ignored=MouseState();
        ClearMotion();
        Input("cancel");
    }
    static bool CoversMonitor(IntPtr window){
        if(window==IntPtr.Zero || window==GetShellWindow())return false;
        BoundsPx r;
        var origin=new Point();
        if(!GetClientRect(window,out r)||!ClientToScreen(window,ref origin))return false;
        var screen=Forms.Screen.FromHandle(window).Bounds;
        if(origin.X>screen.Left || origin.Y>screen.Top ||
            origin.X+r.right<screen.Right || origin.Y+r.bottom<screen.Bottom)return false;
        // Explorer can host the desktop icons in a full-size WorkerW.
        var name=new System.Text.StringBuilder(32);
        GetClassName(window,name,name.Capacity);
        return name.ToString()!="WorkerW" && name.ToString()!="Progman";
    }
    static bool CapturedPointer(){
        BoundsPx clip;
        if(GetClipCursor(out clip) && clip.right-clip.x<=4 && clip.bottom-clip.y<=4)return true;
        var cursor=new CursorState{size=Marshal.SizeOf(typeof(CursorState))};
        return GetCursorInfo(ref cursor) &&
            (cursor.flags==0 || (cursor.flags==1 && cursor.cursor==IntPtr.Zero));
    }
    void SetGame(bool on){
        if(game==on)return;
        game=on;lastClick=0;
        Input("game",last,game?1:0);
    }
    void ApplyContext(bool fullscreen,bool captured){
        // A game may show its cursor again just before the button-up packet.
        bool protect=fullscreen || captured || (game && held!=0);
        SetGame(gameMode==GameMode.Always || (gameMode==GameMode.Auto && protect));
        // Button protection can outlast capture. Position must switch back
        // immediately, even when a button is still held over an inventory.
        if(!game || !captured){
            if(relative)ClearMotion();
        }else if(!relative){
            cameraBounds=Forms.Screen.FromHandle(foreground).Bounds;
            relative=true;
        }
    }
    void CheckContext(bool pressing){
        var window=GetForegroundWindow();
        bool changed=foreground!=window;
        if(changed){
            foreground=window;
            ResetButtons();
        }
        int now=Environment.TickCount;
        if(gameMode==GameMode.Auto && (changed || pressing || unchecked(now-screenCheck)>=250)){
            fullScreen=CoversMonitor(window);
            screenCheck=now;
        }
        bool probe=gameMode!=GameMode.Off && window!=IntPtr.Zero &&
            (gameMode==GameMode.Always || fullScreen || relative || held!=0 || pressing);
        ApplyContext(fullScreen,probe && CapturedPointer());
    }
    void ParkRenderer(){
        // Physical coordinates avoid WPF's per-monitor DPI conversion.
        var desktop=Forms.SystemInformation.VirtualScreen;
        SetWindowPos(new WindowInteropHelper(renderer).Handle,IntPtr.Zero,
            desktop.Left-2048,desktop.Top-2048,0,0,0x15);
    }
    void SetupInput() {
        hwnd=new WindowInteropHelper(this).Handle;
        SetWindowLong(hwnd,ExStyle,GetWindowLong(hwnd,ExStyle)|ClickThrough|Tool|NoActivate);
        HwndSource.FromHwnd(hwnd).AddHook(HandleMouse);
        tick.Tick+=delegate {
            if(menuOpen || !listening)return;
            int state=MouseState();
            CheckContext((state & ~held & ~ignored)!=0);
            Point cursor=last;
            if(!relative && !GetCursorPos(out cursor))cursor=last;
            var p=SamplePosition(cursor);
            SampleButtons(state,p,unchecked((uint)Environment.TickCount));
            if(last!=p){
                last=p;
                Input("move",p);
            }
        };
    }
    void Listen(bool on) {
        if(listening==on)return;
        Device d=new Device{page=1,usage=2,flags=on?InputSink:Remove,target=on?hwnd:IntPtr.Zero};
        if(!RegisterRawInputDevices(new[]{d},1,(uint)Marshal.SizeOf(d)) && on)
            throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
        listening=on;
        ClearMotion();
        lastClick=0;held=polled=0;ignored=on?MouseState():0;
        game=false;foreground=IntPtr.Zero;fullScreen=false;
        if(on)tick.Start();else tick.Stop();
    }
    IntPtr HandleMouse(IntPtr h,int msg,IntPtr w,IntPtr l,ref bool handled) {
        if(msg==0x84){handled=true;return new IntPtr(-1);} // HTTRANSPARENT
        if(msg==0x21){handled=true;return new IntPtr(3);}  // MA_NOACTIVATE
        if(msg==0x7e && renderer.IsVisible)ParkRenderer();
        if(msg!=0xff || !listening || menuOpen)return IntPtr.Zero;
        Mouse raw;
        uint bytes=48;
        if(GetRawInputData(l,ReadInput,out raw,ref bytes,24)==48 && raw.type==0) {
            if(raw.buttons!=0){
                bool pressing=(raw.buttons&5)!=0;
                if(pressing && held!=0)ReleaseMissing(MouseState() | (raw.buttons&5));
                CheckContext(pressing);
                Point p;
                if(relative || !GetCursorPos(out p))p=last;
                Buttons(raw.buttons,raw.wheel,p,GetMessageTime());
            }
            Accumulate(raw);
        }
        return IntPtr.Zero; // Leave normal handling and cleanup to DefWindowProc.
    }
    void Buttons(int flags,int delta,Point p,uint now) {
        int press=flags&5 & ~polled,release=(flags>>1)&5;
        ignored&=~(press|release);
        polled&=~release;
        held=(held|press)&~release;
        if((press!=0 && (press==5 || (!game && held==5))) || (flags&16)!=0){
            lastClick=0;Input("both",p);
        }else if(press==4){
            lastClick=0;Input("right",p);
        }else if(press==1 && game){
            lastClick=0;Input("left",p);
        }else if(press==1){
            var box=Forms.SystemInformation.DoubleClickSize;
            bool twice=lastClick!=0 && now-lastClick<=Forms.SystemInformation.DoubleClickTime &&
                2*Math.Abs(p.X-down.X)<=box.Width && 2*Math.Abs(p.Y-down.Y)<=box.Height;
            lastClick=twice?0:now; down=p;
            Input(twice?"double":"left",p);
        }
        if((release&1)!=0)Input("up",p);
        if((flags&0x400)!=0)Input("wheel",p,0,-delta*52.0/120);
        if((flags&0x800)!=0)Input("wheel",p,delta*52.0/120,0);
    }
    void Position(double x,double y) {
        // The player follows one continuous coordinate plane, even across
        // screens to the left of the primary or using a different DPI.
        var p=new Point((int)Math.Round(x*scale),(int)Math.Round(-y*scale));
        var b=Forms.Screen.FromPoint(p).Bounds;
        double dpi=GetDpiForWindow(hwnd)/96.0, m=sizes[size]*dpi;
        double cx=Math.Max(b.Left+2.24*m,Math.Min(b.Right-2.24*m,p.X+1.35*m+5*dpi));
        double ground=p.Y+2.24*m+6*dpi;
        if(ground>b.Bottom-.75*m)ground=p.Y-m-7*dpi;
        SetWindowPos(hwnd,IntPtr.Zero,(int)Math.Round(cx-Width*dpi*.5),
            (int)Math.Round(ground-Height*dpi*.655),0,0,0x15); // no resize, activation or Z-order change
    }
}
