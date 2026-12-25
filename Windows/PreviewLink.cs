// Loopback only. Accept the same tiny preview protocol as the Mac client.
// A lost browser connection expires without ever sending desktop input.
using System;
using System.IO;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Text;
using System.Security.Cryptography;
using System.Threading;
using System.Windows.Threading;

sealed class PreviewLink : IDisposable {
    readonly TcpListener listener=new TcpListener(IPAddress.Loopback,48756);
    readonly DispatcherTimer expiry=new DispatcherTimer{Interval=TimeSpan.FromMilliseconds(150)};
    readonly Action<bool> changed;
    readonly Dictionary<TcpClient,long> inside=new Dictionary<TcpClient,long>();
    const string Protocol="putong-preview-v1";
    int clients;
    bool hidden,stopped;
    public PreviewLink(Action<bool> notify){changed=notify;expiry.Tick+=delegate{Check();};}
    public void Start(){
        try{listener.Start(8);}catch(SocketException){return;}
        expiry.Start();
        Accept();
    }
    async void Accept(){
        while(!stopped){
            try{
                var c=await listener.AcceptTcpClientAsync();
                if(clients>=10){c.Close();continue;}
                Interlocked.Increment(ref clients);
                ThreadPool.QueueUserWorkItem(_=>Read(c));
            }catch(ObjectDisposedException){break;}
             catch(SocketException){break;}
        }
    }
    void Check(){
        if(stopped)return;
        long now=System.Diagnostics.Stopwatch.GetTimestamp();
        bool any=false;
        foreach(var t in inside.Values)if(t>now){any=true;break;}
        if(hidden!=any){hidden=any;changed(any);}
    }
    void Set(TcpClient c,bool value){
        expiry.Dispatcher.BeginInvoke(new Action(delegate{
            if(stopped)return;
            if(value)inside[c]=System.Diagnostics.Stopwatch.GetTimestamp()+2*System.Diagnostics.Stopwatch.Frequency;
            else inside.Remove(c);
            Check();
        }));
    }
    static bool Open(NetworkStream stream){
        var buf=new byte[4096];int n=0;
        do{
            int b=stream.ReadByte();if(b<0 || n==buf.Length)return false;
            buf[n++]=(byte)b;
        }while(n<4 || buf[n-4]!=13 || buf[n-3]!=10 || buf[n-2]!=13 || buf[n-1]!=10);
        var lines=Encoding.ASCII.GetString(buf,0,n).Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
        if(lines.Length<2 || lines[0]!="GET /preview HTTP/1.1")return false;
        var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        foreach(var s in lines){
            int i=s.IndexOf(':');
            if(i>0)headers[s.Substring(0,i)]=s.Substring(i+1).Trim();
        }
        string origin,key,protocol,host;
        if(!headers.TryGetValue("Origin",out origin) ||
           (origin!="null" && origin!="file://" && origin!="http://127.0.0.1:8756" && origin!="http://localhost:8756" && origin!="https://tangfanovo.github.io") ||
           !headers.TryGetValue("Host",out host) || host!="127.0.0.1:48756" ||
           !headers.TryGetValue("Sec-WebSocket-Protocol",out protocol) || protocol!=Protocol ||
           !headers.TryGetValue("Sec-WebSocket-Key",out key) || key.Length!=24)return false;
        string accept;
        using(var sha=SHA1.Create()){
            accept=Convert.ToBase64String(sha.ComputeHash(Encoding.ASCII.GetBytes(key+"258EAFA5-E914-47DA-95CA-C5AB0DC85B11")));
        }
        var reply=Encoding.ASCII.GetBytes("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Protocol: "+Protocol+"\r\nSec-WebSocket-Accept: "+accept+"\r\n\r\n");
        stream.Write(reply,0,reply.Length);
        return true;
    }
    void Read(TcpClient c){
        try{
            using(c)using(var s=c.GetStream()){
                c.ReceiveTimeout=4000;c.SendTimeout=2000;
                if(!Open(s))return;
                var buf=new byte[7];
                while(s.ReadByte()==0x81){
                    int size=s.ReadByte()-128; // masked, complete, two or three bytes
                    if(size!=2 && size!=3)return;
                    for(int n=0;n<size+4;){
                        int got=s.Read(buf,n,size+4-n);
                        if(got<=0)return;
                        n+=got;
                    }
                    for(int i=0;i<size;i++)buf[i]^=buf[i+4];
                    string msg=Encoding.ASCII.GetString(buf,0,size);
                    if(msg!="in" && msg!="out")return;
                    Set(c,msg=="in");
                }
            }
        }catch(IOException){}catch(SocketException){}catch(ObjectDisposedException){}
        finally{Set(c,false);Interlocked.Decrement(ref clients);}
    }
    public void Dispose(){stopped=true;expiry.Stop();listener.Stop();}
}
