// PvP の通信。PeerJS の公開仲介サーバーで相手を見つけ、あとはブラウザ同士で直接つなぐ
const PREFIX = 'zrng-pvp-v1-';
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newRoomCode = () => Array.from({ length: 4 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');

export class PvpLink {
  constructor({ onStatus, onMessage, onOpen, onClose }) {
    this.onStatus = onStatus; this.onMessage = onMessage; this.onOpen = onOpen; this.onClose = onClose;
    this.peer = null; this.conn = null; this.role = null; this.code = null; this.closed = false;
  }
  available() { return typeof window.Peer === 'function'; }

  host(code = newRoomCode(), tries = 0) {
    if (!this.available()) throw new Error('通信ライブラリを読み込めませんでした');
    this.role = 'host'; this.code = code;
    this.onStatus?.('部屋を作っています…');
    const peer = this.peer = new window.Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => this.onStatus?.(`部屋コード「${code}」で相手を待っています`, code));
    peer.on('connection', (conn) => {
      if (this.conn && this.conn.open) { conn.on('open', () => { conn.send({ type: 'full' }); setTimeout(() => conn.close(), 300); }); return; }
      this.attach(conn);
    });
    peer.on('error', (e) => {
      if (e && e.type === 'unavailable-id' && tries < 4) { peer.destroy(); this.host(newRoomCode(), tries + 1); return; }
      this.onStatus?.('通信エラー：' + this.errText(e));
    });
    peer.on('disconnected', () => { if (!this.closed && !this.conn) this.onStatus?.('仲介サーバーとの接続が切れました'); });
  }

  join(code) {
    if (!this.available()) throw new Error('通信ライブラリを読み込めませんでした');
    this.role = 'guest'; this.code = code = code.toUpperCase().trim();
    this.onStatus?.(`部屋「${code}」に接続しています…`);
    const peer = this.peer = new window.Peer({ debug: 0 });
    peer.on('open', () => this.attach(peer.connect(PREFIX + code, { reliable: true })));
    peer.on('error', (e) => this.onStatus?.(e && e.type === 'peer-unavailable' ? `部屋「${code}」が見つかりません` : '通信エラー：' + this.errText(e)));
  }

  attach(conn) {
    this.conn = conn;
    conn.on('open', () => { this.onStatus?.('つながりました！'); this.onOpen?.(); });
    conn.on('data', (d) => { if (d && d.type === 'full') { this.onStatus?.('その部屋はもう対戦中です'); return; } this.onMessage?.(d); });
    conn.on('close', () => { if (!this.closed) this.onClose?.(); });
    conn.on('error', () => { if (!this.closed) this.onClose?.(); });
  }

  send(obj) { try { if (this.conn && this.conn.open) this.conn.send(obj); } catch { /* 切断済み */ } }

  close() {
    this.closed = true;
    try { this.conn && this.conn.close(); } catch { /* */ }
    try { this.peer && this.peer.destroy(); } catch { /* */ }
  }

  errText(e) {
    const t = e && e.type;
    return t === 'network' ? 'ネットワークに接続できません' : t === 'server-error' ? '仲介サーバーが応答しません' : t === 'browser-incompatible' ? 'このブラウザは非対応です' : (e && e.message) || '不明なエラー';
  }
}
