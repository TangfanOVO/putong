import AppKit
import WebKit

// The overlay never becomes the active window. It has no keyboard monitor,
// event tap, accessibility API, screen capture or background service.
final class SealPanel: NSPanel {
    override var canBecomeKey: Bool { false }
    override var canBecomeMain: Bool { false }
}
final class App: NSObject, NSApplicationDelegate, WKScriptMessageHandler, WKNavigationDelegate {
    let testing = CommandLine.arguments.contains("--self-test")
    let defaults = UserDefaults.standard
    var panel: SealPanel!
    var web: WKWebView!
    var status: NSStatusItem!
    var available:PutongRelease?, updateBusy:String?
    var monitors: [Any] = []
    var motion: Timer?
    private var leftDown=false
    private var lastHold:TimeInterval=0
    var last = CGPoint.zero
    var initialized = false, paused = false, menuOpen = false
    private var previewing=false,linkStarted=false
    private lazy var previewLink=PreviewLink { [weak self] inside in
        guard let app=self else{return}
        app.previewing=inside
        if inside {app.stopInput();app.panel.orderOut(nil)}
        else if !app.paused {app.startInput()}
    }
    var pet = 0
    let petNames = ["斑海豹","竖琴海豹 · 雪团"]
    var size = 21.0, volume = 0.42
    let sizes = [15.0, 21.0, 28.0]
    let volumes = [0.0, 0.2, 0.42, 0.72]
    var folder: URL { Bundle.main.resourceURL! }
    var page: URL { folder.appendingPathComponent("扑通.html") }
    func applicationDidFinishLaunching(_ note: Notification) {
        if !testing {
            let args=CommandLine.arguments
            if args.count==3,args[1]=="--relaunch",let pid=Int32(args[2]),let old=NSRunningApplication(processIdentifier:pid),
               old.bundleIdentifier==Bundle.main.bundleIdentifier {
                for _ in 0..<100 where !old.isTerminated {Thread.sleep(forTimeInterval:0.05)}
            }
            if let ident = Bundle.main.bundleIdentifier,
               NSRunningApplication.runningApplications(withBundleIdentifier: ident).contains(where: { $0.processIdentifier != getpid() }) {
                NSApp.terminate(nil); return
            }
            if let s = defaults.object(forKey:"seal.size") as? Double, sizes.contains(s) { size=s }
            if let v = defaults.object(forKey:"seal.volume") as? Double, volumes.contains(v) { volume=v }
            pet = defaults.integer(forKey:"seal.pet") == 1 ? 1 : 0
            status = NSStatusBar.system.statusItem(withLength:NSStatusItem.variableLength)
            status.button?.image = sealSymbol()
            refreshMenu()
            startUpdates()
        }
        let rect = NSRect(x:0,y:0,width:218,height:210)
        panel = SealPanel(contentRect:rect,styleMask:[.borderless,.nonactivatingPanel],backing:.buffered,defer:false)
        panel.backgroundColor = .clear; panel.isOpaque = false; panel.hasShadow = false
        panel.isReleasedWhenClosed = false; panel.ignoresMouseEvents = true
        panel.hidesOnDeactivate = false; panel.isMovable = false
        panel.level = .floating
        panel.collectionBehavior = [.canJoinAllSpaces,.fullScreenAuxiliary,.stationary,.ignoresCycle]
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.mediaTypesRequiringUserActionForPlayback = []
        let content = config.userContentController
        content.add(self,name:"putong")
        content.addUserScript(WKUserScript(source:"document.documentElement.classList.add('desktop')",injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web = WKWebView(frame:rect,configuration:config)
        web.navigationDelegate = self
        web.setValue(false,forKey:"drawsBackground")
        web.underPageBackgroundColor = .clear
        panel.contentView = web
        panel.center()
        if testing { panel.setFrameOrigin(NSPoint(x:-4800,y:-4800)) }
        panel.orderFrontRegardless()
        web.loadFileURL(page,allowingReadAccessTo:page)
        DispatchQueue.main.asyncAfter(deadline:.now()+17){ [weak self] in
            guard let app=self, !app.initialized || app.testing else { return }
            app.failure("载入超时")
        }
    }
    func webView(_ webView:WKWebView, decidePolicyFor action:WKNavigationAction,decisionHandler:@escaping (WKNavigationActionPolicy)->Void) {
        decisionHandler(action.request.url?.path == page.path && action.request.url?.isFileURL == true ? .allow : .cancel)
    }
    func webView(_ webView:WKWebView,didFailProvisionalNavigation navigation:WKNavigation!,withError error:Error) {
        failure(error.localizedDescription)
    }
    func webViewWebContentProcessDidTerminate(_ webView:WKWebView) {
        if testing { failure("WebKit terminated");return }
        stopInput();initialized=false;web.reload()
    }
    func failure(_ why:String) {
        if testing { fputs("FAILED: "+why+"\n",stderr);exit(1) }
        stopInput();panel.orderOut(nil)
        let alert=NSAlert();alert.messageText="扑通未能启动";alert.informativeText=why
        alert.runModal();NSApp.terminate(nil)
    }
    func userContentController(_ controller:WKUserContentController,didReceive message:WKScriptMessage) {
        guard message.frameInfo.isMainFrame,let body=message.body as? [String:Any] else {return}
        if let problem=body["error"] as? String {failure(problem);return}
        if body["ready"] != nil {
            initialized=true
            if testing { test(body["gpu"] as? Bool ?? false) }
            else {
                if !linkStarted {
                    do {try previewLink.start();linkStarted=true}
                    catch {NSLog("Preview link failed: %@",error.localizedDescription)}
                }
                if !paused {startInput()}
            }
        } else if !testing && !paused && !previewing,let x=body["x"] as? Double,let y=body["y"] as? Double {
            position(CGPoint(x:x,y:y))
        }
    }
    // The cursor hotspot stays at the native arrow. Keep the seal beside it
    // even on a display to the left of, or above, the main one.
    func position(_ p:CGPoint){
        guard let screen=NSScreen.screens.first(where:{$0.frame.contains(p)}) ?? NSScreen.main else {return}
        let b=screen.frame, w=panel.frame.width,h=panel.frame.height
        let midX=min(max(p.x+1.35*size+5,b.minX+2.24*size),b.maxX-2.24*size)
        var ground=p.y-2.24*size-6
        if ground < b.minY+size*0.75 {ground=p.y+size+7}
        let o=CGPoint(x:round(midX-w*0.5),y:round(ground-h*0.345))
        if panel.frame.origin != o {panel.setFrameOrigin(o)}
    }
    func input(_ name:String,_ p:CGPoint = .zero,_ a:Double=0,_ b:Double=0) {
        guard initialized else {return}
        web.evaluateJavaScript("desktopInput('\(name)',\(p.x),\(p.y),\(a),\(b))",completionHandler:nil)
    }
    func startInput(){
        guard initialized, motion==nil, !paused, !previewing else {return}
        last=NSEvent.mouseLocation;position(last);panel.orderFrontRegardless()
        input("pet",.zero,Double(pet))
        input("start",last,size,volume)
        let timer=Timer(timeInterval:1.0/60,repeats:true){ [weak self] _ in
            guard let app=self,!app.menuOpen else {return}
            let p=NSEvent.mouseLocation
            if app.leftDown {
                let now=ProcessInfo.processInfo.systemUptime
                if NSEvent.pressedMouseButtons & 1 == 0 {
                    app.leftDown=false
                    app.input("cancel")
                } else if now-app.lastHold>=0.18 {
                    app.lastHold=now
                    app.input("held")
                }
            }
            if p != app.last {app.last=p;app.input("move",p)}
        }
        timer.tolerance=0.003
        motion=timer;RunLoop.main.add(timer,forMode:.common)
        let mask:NSEvent.EventTypeMask=[.leftMouseDown,.leftMouseUp,.rightMouseDown,.otherMouseDown,.scrollWheel]
        if let monitor=NSEvent.addGlobalMonitorForEvents(matching:mask,handler:{[weak self] e in
            guard let app=self,!app.menuOpen,!app.paused,!app.previewing else{return}
            let p=NSEvent.mouseLocation
            switch e.type {
            case .leftMouseDown:
                app.leftDown=true
                if NSEvent.pressedMouseButtons & 3 == 3 {app.input("both",p)}
                else if e.modifierFlags.contains(.control){app.input("right",p)}
                else {app.input(e.clickCount==2 ? "double":"left",p)}
            case .leftMouseUp: app.leftDown=false;app.input("up",p)
            case .rightMouseDown: app.input(NSEvent.pressedMouseButtons & 3 == 3 ? "both":"right",p)
            case .otherMouseDown: if e.buttonNumber==2 { app.input("both",p) }
            case .scrollWheel:
                if !e.momentumPhase.isEmpty {return}
                let scale:Double=e.hasPreciseScrollingDeltas ? 1 : 52
                app.input("wheel",p,-e.scrollingDeltaX*scale,-e.scrollingDeltaY*scale)
            default: break
            }
        }){monitors.append(monitor)}
    }
    func stopInput(){
        leftDown=false
        motion?.invalidate();motion=nil
        for m in monitors {NSEvent.removeMonitor(m)}
        monitors.removeAll()
        input("stop")
    }
    func applicationWillTerminate(_ n:Notification){ stopInput() }
    func sealSymbol()->NSImage {
        let image=NSImage(size:NSSize(width:25,height:20),flipped:true){ _ in
            let p=NSBezierPath()
            p.move(to:NSPoint(x:1.6,y:14))
            p.curve(to:NSPoint(x:8,y:8.2),controlPoint1:NSPoint(x:2.1,y:11.1),controlPoint2:NSPoint(x:5.1,y:11))
            p.curve(to:NSPoint(x:22.6,y:12),controlPoint1:NSPoint(x:12,y:-1.1),controlPoint2:NSPoint(x:23.8,y:2.7))
            p.curve(to:NSPoint(x:7,y:16),controlPoint1:NSPoint(x:22,y:17),controlPoint2:NSPoint(x:13,y:18.7))
            p.curve(to:NSPoint(x:1.6,y:14),controlPoint1:NSPoint(x:3.4,y:18),controlPoint2:NSPoint(x:0.1,y:16.3))
            p.close();NSColor.black.setStroke();p.lineWidth=1.55;p.stroke()
            NSColor.black.setFill()
            for (x,y,r) in [(13.3,8.5,1.2),(19.1,8.5,1.2),(16.2,11.3,0.95),(7.1,13.3,0.8),(10.0,11.4,0.8)]{
                NSBezierPath(ovalIn:NSRect(x:x-r,y:y-r,width:2*r,height:2*r)).fill()
            }
            return true
        }
        image.isTemplate=true;return image
    }
    func refreshMenu(){
        let menu=NSMenu();menu.delegate=self
        @discardableResult func item(_ title:String,_ action:Selector?,_ target:NSMenu?=nil)->NSMenuItem {
            let it=NSMenuItem(title:title,action:action,keyEquivalent:"");it.target=self;(target ?? menu).addItem(it);return it
        }
        let title="扑通 · "+petNames[pet]
        status.button?.toolTip = title
        item(title,nil)
        let species=NSMenu()
        item("品种",nil).submenu=species
        for (i,name) in petNames.enumerated(){
            let it=item(name,#selector(selectPet(_:)),species);it.tag=i
            if pet==i {it.state = .on}
        }
        item(paused ? "继续跟随":"暂停并隐藏",#selector(toggle))
        let scaleMenu=NSMenu(),volMenu=NSMenu()
        item("大小",nil).submenu=scaleMenu
        for (i,title) in ["小","中","大"].enumerated(){
            let it=item(title,#selector(resize(_:)),scaleMenu);it.tag=i
            if sizes[i]==size {it.state = .on}
        }
        item("音效",nil).submenu=volMenu
        for (i,title) in ["静音","轻声","标准","响亮"].enumerated(){
            let it=item(title,#selector(sound(_:)),volMenu);it.tag=i
            if volumes[i]==volume {it.state = .on}
        }
        let actions=NSMenu()
        item("做个动作",nil).submenu=actions
        for (i,name) in ["拍左鳍 · 左键","拍右鳍 · 右键","双鳍连拍 · 中键、左右键同按或双击","顶球 · 拖动","思考","打滚 · 滚轮","转晕","伸懒腰","叫一声","坐起","睡觉","睡醒","蹭蹭转圈","挺胸拍肚皮","侧躺拍肚皮"].enumerated() {
            item(name,#selector(action(_:)),actions).tag=i
        }
        menu.addItem(.separator())
        item("打开试玩和动作表…",#selector(preview))
        updateItems(menu)
        menu.addItem(.separator())
        item("退出扑通",#selector(quit)).keyEquivalent="q"
        status.menu=menu
    }
    @objc func selectPet(_ it:NSMenuItem){
        pet=it.tag
        defaults.set(pet,forKey:"seal.pet")
        input("pet",.zero,Double(pet));refreshMenu()
    }
    @objc func resize(_ it:NSMenuItem){
        size=sizes[it.tag];defaults.set(size,forKey:"seal.size")
        input("size",.zero,size);refreshMenu()
    }
    @objc func sound(_ it:NSMenuItem){
        volume=volumes[it.tag];defaults.set(volume,forKey:"seal.volume")
        input("volume",.zero,volume);refreshMenu()
    }
    @objc func action(_ it:NSMenuItem){
        guard !previewing else{return}
        if paused {toggle()}
        input("action",NSEvent.mouseLocation,Double(it.tag))
    }
    @objc func preview(){
        var url=URLComponents(url:page,resolvingAgainstBaseURL:false)
        url?.queryItems=[URLQueryItem(name:"pet",value:pet==1 ? "harp":"spotted")]
        url?.fragment="play"
        NSWorkspace.shared.open(url?.url ?? page)
    }
    @objc func toggle(){
        paused.toggle()
        if paused {stopInput();panel.orderOut(nil)} else { startInput() }
        refreshMenu()
    }
    @objc func quit(){NSApp.terminate(nil)}
}
extension App:NSMenuDelegate {
    func menuWillOpen(_ menu:NSMenu){menuOpen=true;leftDown=false;input("cancel")}
    func menuDidClose(_ menu:NSMenu){menuOpen=false}
}
extension App {
    // Simulated events only. Exercise the actual bundled WKWebView without
    // registering global monitors, changing defaults, or moving the mouse.
    func test(_ gpu:Bool){
        guard panel.ignoresMouseEvents,!panel.canBecomeKey,!panel.isOpaque,web.window===panel else {
            failure("Unexpected overlay state");return
        }
        let check="""
        (()=>{
          desktopInput('start',120,-450,21,0);
          const assert=(v,msg)=>{if(!v)throw Error(msg)};
          assert(W===218 && H===210 && document.documentElement.classList.contains('desktop'),'stage');
          assert(getComputedStyle(document.body).backgroundColor==='rgba(0, 0, 0, 0)','alpha');
          desktopInput('move',410,-300);
          for(let n=0;n<22;n++)advance(1/60);
          assert(Math.hypot(centerX-410,centerY-300)<3,'chase');
          desktopInput('double',410,-300);
          assert(key==='both','double click');
          desktopInput('up',410,-300);
          desktopInput('right',410,-300);
          assert(key==='right','secondary click');
          if(gl){
            desktopInput('pet',0,0,1);draw();
            assert(harp && key==='right' && !gl.getError(),'harp switch');
            desktopInput('pet',0,0,0);draw();
            assert(!harp && key==='right' && !gl.getError(),'spotted switch');
          }
          desktopInput('wheel',410,-300,0,15);
          assert(key==='roll','two finger scroll');
          follow();for(let n=0;n<370;n++)advance(1/60);
          assert(key==='sleep','auto sleep');
          draw();
          assert(ctx.getImageData(0,0,overlay.width,overlay.height).data.some((c,i)=>i%4===3&&c>127),'sleep letters');
          desktopInput('left',410,-300);
          desktopInput('move',520,-315);
          assert(ballFollow&&key==='ball','drag');
          desktopInput('up',520,-315);advance(1.01);
          assert(!ballFollow,'release');
          for(let delta of [100,-100,100])desktopInput('wheel',520,-315,0,delta);
          assert(key==='roll','wheel stays a roll');
          advance(.46);draw();assert(Math.abs(rig[10]+1)<.05,'belly up');
          advance(.6);assert(key==='idle','finish roll');
          for(let sign of [1,-1]){
            desktopInput('start',520,-315,21,0);
            for(let i=0;i<36;i++){
              const a=sign*i*Math.PI/8;
              desktopInput('move',520+76*Math.cos(a),-315-76*Math.sin(a))
            }
            assert(key==='dizzy'&&mirrorMotion===(sign===1),'orbit '+sign);
            advance(.3);draw();assert(sign*rig[1]<0,'spin direction '+sign);
            desktopInput('wheel',520,-315,0,50);
            assert(key==='dizzy','finish spin')
          }
          for(let n=0;n<185;n++)advance(1/60);
          assert(key!=='dizzy','recovery');
          for(let angle of [0,90,180,-90]){
             for(let k of ['right','both','left']){
               follow();yaw=angle;draw();desktopInput(k,520,-315);advance(.22);draw();
               assert(key===k&&Math.abs(wrap(yaw-angle))<.001,'pat '+[angle,k,yaw])
             }
          }
          if(gl&&!reduced.matches){
            desktopInput('start',520,-315,21,0);yaw=0;
            desktopInput('move',520,-284);
            for(let n=0;n<24;n++)advance(1/60);
            draw();assert(yaw===0&&!hop&&Math.abs(steering.look)<.1&&steering.lift>.98,'look up');
            assert(rig[4*16+2]>.08&&rig[5*16+2]>rig[4*16+2]&&rig[6*16+2]>rig[5*16+2]&&rig[6*16+2]>.5,'neck pitch');
            desktopInput('move',520,-346);
            for(let n=0;n<24;n++)advance(1/60);
            draw();assert(yaw===0&&!hop&&steering.lift<-.5&&rig[6*16+2]<-.2,'look down');
            desktopInput('move',551,-315);
            for(let n=0;n<24;n++)advance(1/60);
            draw();assert(yaw===0&&!hop&&steering.look>46&&centerX===520&&centerY===315,'look right in place');
            desktopInput('start',520,-315,21,0);yaw=0;
            desktopInput('move',520+watchRadius(21)*1.24,-315);
            for(let n=0;n<50;n++)advance(1/60);
            draw();assert(yaw>13&&yaw<15&&steering.look>46&&!hop,'partial side turn');
            for(let a of [13,14]){
              desktopInput('action',0,0,a);
              for(let n=0;n<48;n++)advance(1/60);
              draw();assert(rest&&rest.side===(a===14)&&rest.t===24,'belly pat '+a);
              if(a===14)assert(rig[3*16+10]>.82&&rig[6*16+10]>.9,'small side lean');
              desktopInput('move',540,-315);
              for(let n=0;n<11;n++)advance(1/60);
              assert(!rest,'interrupt rest')
            }
          }
          desktopInput('stop');
          assert(!playing&&!audible,'suspend');
          desktopInput('start',520,-315,21,0);
          assert(playing&&audible&&key==='idle'&&!petPress,'resume');
          follow();yaw=180;draw();desktopInput('left',520,-315);advance(.22);run(false);draw();
          assert(!gl||gl.getError()===0,'GPU');
          return JSON.stringify([W,H,yaw,key,frame,!!renderGPU,document.documentElement.className])
        })()
        """
        web.evaluateJavaScript(check){ res,error in
            if let error=error {self.failure((error as NSError).userInfo.description);return}
            print("Mac checks passed. WebGL",gpu,"click-through",self.panel.ignoresMouseEvents,"back",res ?? "-")
            self.web.takeSnapshot(with:nil){ image,error in
                guard let data=image?.tiffRepresentation,let rep=NSBitmapImageRep(data:data),
                      let corner=rep.colorAt(x:2,y:2),corner.alphaComponent==0 else {
                    self.failure("Overlay not transparent");return
                }
                if CommandLine.arguments.count>2,let png=rep.representation(using:.png,properties:[:]){
                    try? png.write(to:URL(fileURLWithPath:CommandLine.arguments[2]),options:.withoutOverwriting)
                }
                print("Panel alpha",corner.alphaComponent,"size",rep.pixelsWide,rep.pixelsHigh)
                NSApp.terminate(nil)
            }
        }
    }
}
let app=NSApplication.shared
let delegate=App()
app.delegate=delegate
app.setActivationPolicy(.accessory)
app.run()
