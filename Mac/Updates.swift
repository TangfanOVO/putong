import AppKit
import CryptoKit

// The only remote input is GitHub's public latest stable release. The
// release notes are plain text. Neither URLs nor commands come from them.
struct PutongRelease: Decodable {
    struct Asset: Decodable { let name: String, size: Int, digest: String? }
    let tag_name: String, body: String?, draft: Bool, prerelease: Bool
    let assets: [Asset]
    static let filename = "Putong-macOS-arm64.zip"
    static let endpoint = URL(string:"https://github.com/TangfanOVO/putong/releases/latest/download/Putong-update.json")!
    var version: String { String(tag_name.dropFirst()) }
    var summary: String {
        let notes=(body ?? "").replacingOccurrences(of:"\r",with:"").trimmingCharacters(in:.whitespacesAndNewlines)
        let lead=notes.components(separatedBy:"\n\n").first ?? ""
        return lead.isEmpty ? "有新版本可用。" : String(lead.prefix(320))
    }
    enum Problem: Error { case invalid, readOnly, undoFailed }
    func asset() throws -> Asset {
        guard !draft,!prerelease, tag_name.range(of:#"^v[0-9]{1,6}\.[0-9]{1,6}\.[0-9]{1,6}$"#,options:.regularExpression) != nil,
              let item=assets.first(where:{$0.name==Self.filename}), (1...100_000_000).contains(item.size),
              let digest=item.digest, digest.range(of:#"^sha256:[0-9a-f]{64}$"#,options:.regularExpression) != nil
        else {throw Problem.invalid}
        return item
    }
    func newer(than current:String, ignoring:String?) -> Bool {
        tag_name != ignoring && version.compare(current,options:.numeric) == .orderedDescending
    }
    static func fetch(_ url:URL) async throws -> Data {
        var request=URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData,timeoutInterval:45)
        request.setValue("Putong-macOS",forHTTPHeaderField:"User-Agent")
        let (bytes,res)=try await URLSession.shared.data(for:request)
        guard let http=res as? HTTPURLResponse,http.statusCode==200,http.url?.scheme=="https" else {throw Problem.invalid}
        return bytes
    }
    func verify(_ bytes:Data) throws {
        let item=try asset()
        guard bytes.count==item.size,
              "sha256:"+SHA256.hash(data:bytes).map({String(format:"%02x",$0)}).joined()==item.digest
        else {throw Problem.invalid}
    }
    func stage(at folder:URL,for bundleID:String) async throws -> URL {
        let item=try asset()
        let url=URL(string:"https://github.com/TangfanOVO/putong/releases/download/\(tag_name)/\(item.name)")!
        let archive=folder.appendingPathComponent(item.name)
        let bytes=try await Self.fetch(url)
        try verify(bytes)
        try bytes.write(to:archive,options:.withoutOverwriting)
        func run(_ binary:String,_ args:[String]) throws {
            let proc=Process();proc.executableURL=URL(fileURLWithPath:binary);proc.arguments=args
            try proc.run();proc.waitUntilExit()
            guard proc.terminationStatus==0 else {throw Problem.invalid}
        }
        try run("/usr/bin/ditto",["-x","-k",archive.path,folder.path])
        let app=folder.appendingPathComponent("扑通.app")
        let info=try Data(contentsOf:app.appendingPathComponent("Contents/Info.plist"))
        guard let plist=try PropertyListSerialization.propertyList(from:info,format:nil) as? [String:Any],
              plist["CFBundleIdentifier"] as? String==bundleID,
              plist["CFBundleShortVersionString"] as? String==version,
              plist["CFBundleExecutable"] as? String=="Putong" else {throw Problem.invalid}
        try run("/usr/bin/codesign",["--verify","--strict",app.path])
        return app
    }
}

extension App {
    var currentVersion:String { Bundle.main.object(forInfoDictionaryKey:"CFBundleShortVersionString") as! String }
    var autoCheck:Bool { !defaults.bool(forKey:"updates.off") }
    func updateItems(_ menu:NSMenu) {
        let title=updateBusy ?? available.map{"有更新 · "+$0.version+"　去看看…"} ?? "检查更新…"
        let check=menu.addItem(withTitle:title,action:updateBusy==nil ? #selector(checkNow) : nil,keyEquivalent:"")
        check.target=self
        let toggle=menu.addItem(withTitle:"自动检查更新",action:#selector(toggleUpdates),keyEquivalent:"")
        toggle.target=self;toggle.state=autoCheck ? .on : .off
    }
    @objc func toggleUpdates(){
        defaults.set(autoCheck,forKey:"updates.off")
        refreshMenu()
        if autoCheck {checkRelease(false)}
    }
    @objc func checkNow(){
        if let found=available {offer(found)} else {checkRelease(true)}
    }
    func startUpdates(){
        checkRelease(false)
        Timer.scheduledTimer(withTimeInterval:86400,repeats:true){[weak self] _ in self?.checkRelease(false)}
    }
    func checkRelease(_ manual:Bool){
        guard !testing,updateBusy==nil,manual || autoCheck else {return}
        updateBusy="正在检查更新…";refreshMenu()
        Task { @MainActor in
            do {
                let data=try await PutongRelease.fetch(PutongRelease.endpoint)
                guard data.count<=16384 else {throw PutongRelease.Problem.invalid}
                let found=try JSONDecoder().decode(PutongRelease.self,from:data)
                _=try found.asset()
                let ignored=manual ? nil : defaults.string(forKey:"updates.ignored")
                available=found.newer(than:currentVersion,ignoring:ignored) ? found : nil
                updateBusy=nil;refreshMenu()
                if manual {
                    if let version=available {offer(version)}
                    else {updateNotice("扑通 "+currentVersion+" 已是最新版本。")}
                }
            } catch {
                updateBusy=nil;refreshMenu()
                if manual {updateNotice("暂时无法从 GitHub 确认新版本。请稍后重试。")}
            }
        }
    }
    func updateNotice(_ text:String){
        NSApp.activate()
        let alert=NSAlert();alert.messageText="扑通";alert.informativeText=text
        alert.runModal()
    }
    func offer(_ found:PutongRelease){
        NSApp.activate()
        let alert=NSAlert();alert.messageText="扑通 "+found.version+" 有什么新变化？"
        alert.informativeText=found.summary+"\n\n当前版本 "+currentVersion+"。更新会保留大小和音效设置。"
        alert.addButton(withTitle:"更新并重启");alert.addButton(withTitle:"稍后");alert.addButton(withTitle:"忽略此版本")
        switch alert.runModal(){
        case .alertFirstButtonReturn: install(found)
        case .alertThirdButtonReturn:
            defaults.set(found.tag_name,forKey:"updates.ignored");available=nil;refreshMenu()
        default: break
        }
    }
    func install(_ found:PutongRelease){
        guard updateBusy==nil,let ident=Bundle.main.bundleIdentifier,found.newer(than:currentVersion,ignoring:nil) else {return}
        updateBusy="正在下载并验证…";refreshMenu()
        Task { @MainActor in
            let fm=FileManager.default, current=Bundle.main.bundleURL
            let parent=current.deletingLastPathComponent()
            let scratch=parent.appendingPathComponent(".putong-"+UUID().uuidString)
            var cleanup=false
            defer {if cleanup {try? fm.removeItem(at:scratch)}}
            do {
                guard fm.isWritableFile(atPath:parent.path),!current.path.contains("/AppTranslocation/") else {throw PutongRelease.Problem.readOnly}
                try fm.createDirectory(at:scratch,withIntermediateDirectories:false,attributes:[.posixPermissions:0o700])
                cleanup=true
                let staged=try await found.stage(at:scratch,for:ident)
                // The old bundle stays intact at the other side of the
                // atomic exchange until Launch Services accepts the new one.
                guard renamex_np(staged.path,current.path,UInt32(RENAME_SWAP))==0 else {throw PutongRelease.Problem.readOnly}
                let options=NSWorkspace.OpenConfiguration()
                options.createsNewApplicationInstance=true
                options.arguments=["--relaunch",String(getpid())]
                do {
                    _=try await NSWorkspace.shared.openApplication(at:current,configuration:options)
                } catch {
                    if renamex_np(staged.path,current.path,UInt32(RENAME_SWAP)) != 0 {
                        cleanup=false;throw PutongRelease.Problem.undoFailed
                    }
                    throw error
                }
                try? fm.removeItem(at:scratch);cleanup=false
                NSApp.terminate(nil)
            } catch {
                updateBusy=nil;refreshMenu()
                if case PutongRelease.Problem.readOnly=error {
                    updateNotice("这里不能直接替换应用。请把扑通移到可写的「应用程序」文件夹，重新打开后再更新。")
                }else if case PutongRelease.Problem.undoFailed=error {
                    updateNotice("重启失败，旧版已保留在 "+scratch.path)
                }else{updateNotice("更新未完成，已保留当前版本。请检查网络和磁盘空间后重试。")}
            }
        }
    }
}
