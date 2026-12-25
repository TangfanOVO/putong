using System;
using System.Runtime.InteropServices;
using System.Windows.Interop;
using System.Windows.Threading;
using Point = System.Drawing.Point;
using Forms = System.Windows.Forms;

partial class Seal {
    [DllImport("user32.dll")] static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int index,int val);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int w,int height,uint flags);
    [DllImport("user32.dll")] static extern uint GetDpiForWindow(IntPtr h);
    [DllImport("user32.dll")] static extern bool GetCursorPos(out Point p);
    [DllImport("user32.dll")] static extern uint GetMessageTime();
    [DllImport("user32.dll",SetLastError=true)] static extern bool RegisterRawInputDevices(Device[] devices,uint count,uint size);
    [DllImport("user32.dll")] static extern uint GetRawInputData(IntPtr id,uint cmd,out Mouse mouse,ref uint bytes,uint header);
    [StructLayout(LayoutKind.Sequential)]
    struct Device {public ushort page,usage;public uint flags;public IntPtr target;}
    // x64 RAWINPUTHEADER followed by RAWMOUSE. No keyboard registration.
    [StructLayout(LayoutKind.Explicit,Size=48)]
    struct Mouse {
        [FieldOffset(0)] public uint type;
        [FieldOffset(28)] public ushort buttons;
        [FieldOffset(30)] public short wheel;
    }
    const int ExStyle=-20, ClickThrough=0x20, Tool=0x80, NoActivate=0x08000000;
    const uint InputSink=0x100, Remove=1, ReadInput=0x10000003;
    IntPtr hwnd;
    readonly DispatcherTimer tick=new DispatcherTimer {Interval=TimeSpan.FromMilliseconds(16)};
    bool listening,menuOpen;
    uint lastClick;
    int held;
    Point last,down;
    double scale=1;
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
            Point p;
            if(!menuOpen && GetCursorPos(out p) && last!=p){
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
        lastClick=0;held=0;
        if(on)tick.Start();else tick.Stop();
    }
    IntPtr HandleMouse(IntPtr h,int msg,IntPtr w,IntPtr l,ref bool handled) {
        if(msg==0x84){handled=true;return new IntPtr(-1);} // HTTRANSPARENT
        if(msg==0x21){handled=true;return new IntPtr(3);}  // MA_NOACTIVATE
        if(msg==0x7e && renderer.IsVisible)ParkRenderer();
        if(msg!=0xff || !listening || menuOpen)return IntPtr.Zero;
        Mouse raw;
        uint bytes=48;
        if(GetRawInputData(l,ReadInput,out raw,ref bytes,24)==48 && raw.type==0 && raw.buttons!=0) {
            Point p;
            if(GetCursorPos(out p)) Buttons(raw.buttons,raw.wheel,p,GetMessageTime());
        }
        return IntPtr.Zero; // Leave normal handling and cleanup to DefWindowProc.
    }
    void Buttons(int flags,int delta,Point p,uint now) {
        held=(held&~(flags>>1 & 5)) | (flags&5);
        if((flags&5)!=0 && held==5){
            lastClick=0;
            Input("both",p);
            return;
        }
        if((flags&1)!=0){
            var box=Forms.SystemInformation.DoubleClickSize;
            bool twice=lastClick!=0 && now-lastClick<=Forms.SystemInformation.DoubleClickTime &&
                2*Math.Abs(p.X-down.X)<=box.Width && 2*Math.Abs(p.Y-down.Y)<=box.Height;
            lastClick=twice?0:now; down=p;
            Input(twice?"double":"left",p);
        }
        if((flags&2)!=0)Input("up",p);
        if((flags&4)!=0)Input("right",p);
        if((flags&16)!=0)Input("both",p);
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
