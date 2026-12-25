import Foundation
import Network

// The browser can only claim or release the preview. Never send pointer
// coordinates or inspect the foreground window to decide who should draw.
final class PreviewLink {
    private var listener: NWListener?
    private var peers = [ObjectIdentifier:NWConnection]()
    private var active = [ObjectIdentifier:TimeInterval]()
    private var expiry: Timer?
    private let changed:(Bool)->Void
    init(changed:@escaping (Bool)->Void){ self.changed=changed }
    func start() throws {
        let ws = NWProtocolWebSocket.Options()
        ws.maximumMessageSize = 32
        ws.autoReplyPing = true
        ws.setClientRequestHandler(.main) { protocols,headers in
            let origin = headers.first { $0.name.lowercased()=="origin" }?.value.lowercased() ?? ""
            let allowed = ["http://127.0.0.1:8756","http://localhost:8756","https://tangfanovo.github.io","null","file://"].contains(origin)
            let ok = allowed && protocols.contains("putong-preview-v1")
            return .init(status:ok ? .accept:.reject,subprotocol:ok ? "putong-preview-v1":nil)
        }
        let params=NWParameters.tcp
        params.requiredLocalEndpoint = .hostPort(host:.ipv4(.loopback),port:48756)
        params.requiredInterfaceType = .loopback
        params.allowLocalEndpointReuse=true
        params.defaultProtocolStack.applicationProtocols.insert(ws,at:0)
        let server=try NWListener(using:params)
        server.newConnectionHandler={ [weak self] peer in self?.connect(peer) }
        server.stateUpdateHandler={ state in
            if case .failed(let error) = state {NSLog("Preview link unavailable: %@",error.localizedDescription)}
        }
        listener=server
        server.start(queue:.main)
    }
    private func connect(_ peer:NWConnection){
        guard peers.count<12 else {peer.cancel();return}
        let id=ObjectIdentifier(peer)
        peers[id]=peer
        peer.stateUpdateHandler={ [weak self,weak peer] state in
            guard let self=self,let peer=peer else{return}
            switch state {
            case .ready:self.read(peer)
            case .failed,.cancelled:self.remove(peer)
            default:break
            }
        }
        peer.start(queue:.main)
        DispatchQueue.main.asyncAfter(deadline:.now()+4) { [weak self,weak peer] in
            if let peer=peer,peer.state != .ready {self?.remove(peer)}
        }
    }
    private func read(_ peer:NWConnection){
        peer.receiveMessage { [weak self,weak peer] data,context,_,error in
            guard let self=self,let peer=peer,self.peers[ObjectIdentifier(peer)] != nil else{return}
            guard error==nil,let data=data,let text=String(data:data,encoding:.utf8),
                  let ws=context?.protocolMetadata(definition:NWProtocolWebSocket.definition) as? NWProtocolWebSocket.Metadata,
                  ws.opcode == .text,(text=="in" || text=="out") else {
                self.remove(peer);return
            }
            self.set(peer,inside:text=="in")
            self.read(peer)
        }
    }
    private func set(_ peer:NWConnection,inside:Bool){
        let id=ObjectIdentifier(peer),wasActive = !active.isEmpty
        if inside {active[id]=ProcessInfo.processInfo.systemUptime+2.0}
        else {active[id]=nil}
        if wasActive == (!active.isEmpty) {return}
        if active.isEmpty {
            expiry?.invalidate();expiry=nil
        } else {
            let timer=Timer(timeInterval:0.35,repeats:true){ [weak self] _ in
                guard let self=self else{return}
                let now=ProcessInfo.processInfo.systemUptime
                for (key,deadline) in self.active where deadline<now {
                    if let peer=self.peers[key] {self.remove(peer)}
                }
            }
            RunLoop.main.add(timer,forMode:.common);expiry=timer
        }
        changed(!active.isEmpty)
    }
    private func remove(_ peer:NWConnection){
        guard peers.removeValue(forKey:ObjectIdentifier(peer)) != nil else{return}
        peer.stateUpdateHandler=nil
        peer.cancel()
        set(peer,inside:false)
    }
}
