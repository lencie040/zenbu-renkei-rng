// マップごとのマルチプレイ部屋（PeerJS の公開仲介サーバーで見つけ、あとはブラウザ同士で直接つなぐ）
// その部屋に最初に入った人がホスト。ほかの人はホストにつなぎ、ホストが全員にメッセージを中継する。
// ホストが抜けたら、残った人のだれかが新しいホストになる。
// 手元（localhost など）で試すときは、公開サイトの人と混ざらないよう別の部屋にする
const PREFIX = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? 'zrng-field-dev-' : 'zrng-field-v2-';
const MAX_PEERS = 8;

export class FieldNet {
  // o: { room, cid, onMsg(m, from), onRole(isHost), onPeers(cids), onStatus(text) }
  constructor(o) {
    Object.assign(this, o);
    this.peer = null; this.conns = new Map(); this.hostConn = null; this.isHost = false; this.closed = false; this.retry = 0;
  }
  available() { return typeof window.Peer === 'function'; }
  start() { if (!this.available()) { this.onStatus?.('オフライン（通信ライブラリなし）'); return; } this.tryHost(); }

  tryHost() {
    if (this.closed) return;
    this.cleanup();
    const peer = this.peer = new window.Peer(PREFIX + this.room, { debug: 0 });
    peer.on('open', () => {
      if (this.closed || peer !== this.peer) return;
      this.isHost = true; this.retry = 0;
      this.onRole?.(true); this.onStatus?.('online'); this.onPeers?.([]);
    });
    peer.on('connection', (conn) => this.accept(conn));
    peer.on('error', (e) => {
      if (peer !== this.peer || this.closed) return;
      if (e && e.type === 'unavailable-id') { this.join(); return; }
      this.fail(e);
    });
    peer.on('disconnected', () => { if (peer === this.peer && !this.closed && this.isHost) try { peer.reconnect(); } catch { /* */ } });
  }

  // ホスト側：新しい人を受け入れる
  accept(conn) {
    const cid = String(conn.metadata?.cid || '').slice(0, 24);
    if (!cid || this.conns.size >= MAX_PEERS - 1) { conn.on('open', () => setTimeout(() => conn.close(), 200)); return; }
    conn.on('open', () => {
      const old = this.conns.get(cid); if (old && old !== conn) try { old.close(); } catch { /* */ }
      this.conns.set(cid, conn);
      this.onPeers?.([...this.conns.keys()]);
    });
    conn.on('data', (d) => {
      if (!d || typeof d !== 'object' || this.conns.get(cid) !== conn) return;
      const m = { ...d, f: cid };
      for (const [c, cn] of this.conns) if (c !== cid && cn.open) try { cn.send(m); } catch { /* */ }
      this.onMsg?.(d, cid);
    });
    const gone = () => {
      if (this.conns.get(cid) !== conn) return;
      this.conns.delete(cid);
      this.onPeers?.([...this.conns.keys()]);
      const bye = { t: 'bye', f: cid };
      for (const cn of this.conns.values()) if (cn.open) try { cn.send(bye); } catch { /* */ }
      this.onMsg?.({ t: 'bye' }, cid);
    };
    conn.on('close', gone); conn.on('error', gone);
  }

  // ゲスト側：ホストにつなぐ
  join() {
    if (this.closed) return;
    this.cleanup();
    const peer = this.peer = new window.Peer({ debug: 0 });
    peer.on('open', () => {
      if (this.closed || peer !== this.peer) return;
      const conn = this.hostConn = peer.connect(PREFIX + this.room, { reliable: true, metadata: { cid: this.cid } });
      conn.on('open', () => { this.isHost = false; this.retry = 0; this.onRole?.(false); this.onStatus?.('online'); });
      conn.on('data', (d) => { if (d && typeof d === 'object' && conn === this.hostConn) this.onMsg?.(d, typeof d.f === 'string' ? d.f : 'host'); });
      const lost = () => {
        if (conn !== this.hostConn || this.closed) return;
        this.hostConn = null;
        this.onMsg?.({ t: 'hostgone' }, null);
        // 少し待ってから、自分がホストになれるか試す（同時に試した人とはぶつからない）
        setTimeout(() => this.tryHost(), 300 + Math.random() * 900);
      };
      conn.on('close', lost); conn.on('error', lost);
    });
    peer.on('error', (e) => {
      if (peer !== this.peer || this.closed) return;
      if (e && e.type === 'peer-unavailable') { setTimeout(() => this.tryHost(), 200 + Math.random() * 600); return; }
      this.fail(e);
    });
  }

  fail(e) {
    const t = e && e.type;
    this.onStatus?.(t === 'network' || t === 'server-error' || t === 'socket-error' ? 'オフライン（再接続します）' : 'オフライン');
    this.isHost = true; this.onRole?.(true); // つながらない間は一人で遊ぶ
    this.retry = Math.min(this.retry + 1, 6);
    clearTimeout(this.retryT);
    this.retryT = setTimeout(() => this.tryHost(), 4000 * this.retry);
  }

  send(m) {
    if (this.closed) return;
    if (this.isHost) {
      const out = { ...m, f: this.cid };
      for (const cn of this.conns.values()) if (cn.open) try { cn.send(out); } catch { /* */ }
    } else if (this.hostConn && this.hostConn.open) {
      try { this.hostConn.send(m); } catch { /* */ }
    }
  }
  get count() { return this.isHost ? this.conns.size : this.hostConn ? 1 : 0; }

  cleanup() {
    for (const cn of this.conns.values()) try { cn.close(); } catch { /* */ }
    this.conns.clear();
    try { this.hostConn && this.hostConn.close(); } catch { /* */ }
    this.hostConn = null;
    try { this.peer && this.peer.destroy(); } catch { /* */ }
    this.peer = null;
  }
  close() { this.closed = true; clearTimeout(this.retryT); this.cleanup(); }
}
