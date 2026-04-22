/*
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *       http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

import * as http from "http";
import * as crypto from "crypto";
import { readFile, writeFile } from "fs/promises";
import { readFileSync } from "fs";
import { VoidPrison, appendEvent } from "./voidprison";
import { ConfigFile, BanEntry } from "../config";
import initSqlJs from "sql.js";
import { compare as bcryptCompare } from "bcryptjs";

interface Session {
    wardenId: number;
    username: string;
    expires: number;
}

const COOKIE_NAME = "vp_session";
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;

function sendJson(res: http.ServerResponse, status: number, data: unknown): void {
    const body = JSON.stringify(data);
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(body);
}

function readBody(req: http.IncomingMessage): Promise<string> {
    return new Promise((resolve, reject) => {
        let data = "";
        req.on("data", (chunk) => (data += chunk));
        req.on("end", () => resolve(data));
        req.on("error", reject);
    });
}

function escapeHtml(str: string): string {
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

const LOGIN_HTML = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Void Prison Admin \u2014 Login</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0d0010; color: #e0c8ff; font-family: 'Segoe UI', sans-serif; min-height: 100vh; display: flex; align-items: center; justify-content: center; }
  .login-box { background: #1a0028; border: 1px solid #3b1a5a; border-radius: 12px; padding: 40px; width: 360px; max-width: 95vw; }
  .logo { text-align: center; font-size: 2.5rem; margin-bottom: 8px; }
  h1 { color: #c084fc; font-size: 1.3rem; text-align: center; margin-bottom: 4px; }
  .subtitle { color: #9d7dba; font-size: 0.8rem; text-align: center; margin-bottom: 28px; letter-spacing: 1px; }
  label { display: block; font-size: 0.8rem; color: #b09dcc; margin-bottom: 4px; margin-top: 14px; letter-spacing: 0.5px; }
  input { width: 100%; background: #280040; border: 1px solid #5b2d8a; border-radius: 6px; color: #e0c8ff; padding: 10px 14px; font-size: 0.95rem; outline: none; }
  input:focus { border-color: #a855f7; }
  button { width: 100%; background: #7c3aed; color: #fff; border: none; border-radius: 6px; padding: 11px; cursor: pointer; font-size: 0.95rem; letter-spacing: 0.5px; margin-top: 22px; }
  button:hover { background: #6d28d9; }
  .error { background: #3b0a0a; border: 1px solid #7f1d1d; color: #fca5a5; padding: 10px 14px; border-radius: 6px; font-size: 0.85rem; margin-top: 16px; }
</style>
</head>
<body>
<div class="login-box">
  <div class="logo">&#x26D3;</div>
  <h1>Void Prison Admin</h1>
  <div class="subtitle">WARDEN ACCESS PORTAL</div>
  <form method="POST" action="/login">
    <label>WARDEN ID</label>
    <input type="text" name="username" required autofocus placeholder="Enter warden designation">
    <label>ACCESS CODE</label>
    <input type="password" name="password" required placeholder="&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;">
    {{ERROR}}
    <button type="submit">AUTHENTICATE</button>
  </form>
</div>
</body>
</html>`;

function buildHtml(username: string): string {
    return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Void Prison Admin</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: #0d0010; color: #e0c8ff; font-family: 'Segoe UI', sans-serif; }
  .top-bar { background: #1a0028; border-bottom: 1px solid #3b1a5a; padding: 10px 24px; display: flex; align-items: center; justify-content: space-between; }
  .top-bar-title { color: #c084fc; font-size: 1.1rem; font-weight: bold; }
  .top-bar-right { display: flex; align-items: center; gap: 16px; font-size: 0.85rem; }
  .warden-label { color: #9d7dba; }
  .logout-btn { background: #3b1a5a; color: #e0c8ff; border: 1px solid #5b2d8a; border-radius: 5px; padding: 5px 12px; cursor: pointer; font-size: 0.8rem; text-decoration: none; }
  .logout-btn:hover { background: #5b2d8a; }
  .content { padding: 24px; }
  h2 { color: #a855f7; font-size: 1.1rem; margin: 24px 0 10px; border-bottom: 1px solid #3b1a5a; padding-bottom: 6px; }
  .card { background: #1a0028; border: 1px solid #3b1a5a; border-radius: 10px; padding: 18px; margin-bottom: 16px; }
  .stats { display: flex; gap: 16px; flex-wrap: wrap; }
  .stat { background: #280040; border: 1px solid #5b2d8a; border-radius: 8px; padding: 12px 20px; text-align: center; min-width: 120px; }
  .stat-val { font-size: 1.8rem; font-weight: bold; color: #c084fc; }
  .stat-label { font-size: 0.75rem; color: #9d7dba; margin-top: 2px; }
  label { display: block; font-size: 0.85rem; color: #b09dcc; margin-bottom: 4px; margin-top: 12px; }
  input[type=number], input[type=text] { width: 100%; background: #280040; border: 1px solid #5b2d8a; border-radius: 6px; color: #e0c8ff; padding: 8px 12px; font-size: 0.95rem; outline: none; }
  input:focus { border-color: #a855f7; }
  select { width: 100%; background: #280040; border: 1px solid #5b2d8a; border-radius: 6px; color: #e0c8ff; padding: 8px 12px; font-size: 0.95rem; outline: none; appearance: none; cursor: pointer; }
  select:focus { border-color: #a855f7; }
  select option { background: #1a0028; color: #e0c8ff; }
  .row { display: flex; gap: 12px; flex-wrap: wrap; }
  .row > div { flex: 1; min-width: 140px; }
  button { background: #7c3aed; color: #fff; border: none; border-radius: 6px; padding: 9px 20px; cursor: pointer; font-size: 0.9rem; margin-top: 14px; }
  button:hover { background: #6d28d9; }
  button.danger { background: #7f1d1d; }
  button.danger:hover { background: #991b1b; }
  button.warn { background: #78350f; }
  button.warn:hover { background: #92400e; }
  .msg { margin-top: 10px; font-size: 0.85rem; min-height: 18px; color: #86efac; }
  .msg.error { color: #fca5a5; }
  table { width: 100%; border-collapse: collapse; font-size: 0.88rem; }
  th { text-align: left; color: #9d7dba; font-weight: 600; padding: 6px 8px; border-bottom: 1px solid #3b1a5a; }
  td { padding: 7px 8px; border-bottom: 1px solid #1f0035; }
  .no-data { color: #6b4d8a; font-style: italic; padding: 10px 0; font-size: 0.88rem; }
  .allowlist-input { display: flex; gap: 8px; align-items: flex-end; }
  .allowlist-input > div { flex: 1; }
  .allowlist-input button { margin-top: 0; }
  .restart-section { display: flex; gap: 12px; flex-wrap: wrap; }
</style>
</head>
<body>
<div class="top-bar">
  <div class="top-bar-title">&#x26D3; Void Prison Admin</div>
  <div class="top-bar-right">
    <span class="warden-label">WARDEN: <strong>${escapeHtml(username)}</strong></span>
    <a href="/logout" class="logout-btn">LOGOUT</a>
  </div>
</div>
<div class="content">

<div class="card">
  <h2>Status</h2>
  <div class="stats">
    <div class="stat"><div class="stat-val" id="stat-players">-</div><div class="stat-label">Players in Room</div></div>
    <div class="stat"><div class="stat-val" id="stat-enforced">-</div><div class="stat-label">Under Enforcement</div></div>
    <div class="stat"><div class="stat-val" id="stat-allowlist">-</div><div class="stat-label">Allowlisted</div></div>
    <div class="stat"><div class="stat-val" id="stat-escaped">-</div><div class="stat-label">Escaped Inmates</div></div>
  </div>
</div>

<div class="card">
  <h2>Settings</h2>
  <div class="row">
    <div><label>Kick after (minutes)</label><input type="number" id="cfg-kick" min="1" step="1"></div>
    <div><label>Warn after (minutes)</label><input type="number" id="cfg-warn" min="1" step="1"></div>
    <div><label>Join delay (seconds)</label><input type="number" id="cfg-delay" min="0" step="1"></div>
  </div>
  <button onclick="saveConfig()">Save Settings</button>
  <div class="msg" id="cfg-msg"></div>
  <label style="margin-top:18px;">Guard Outfit Code</label>
  <textarea id="cfg-guard-outfit" rows="3" style="width:100%;background:#280040;border:1px solid #5b2d8a;border-radius:6px;color:#e0c8ff;padding:8px 12px;font-size:0.8rem;resize:vertical;outline:none;" placeholder="Paste LZ-base64 outfit bundle here (from BC wardrobe Export)"></textarea>
  <label>Inmate Outfit Code</label>
  <textarea id="cfg-inmate-outfit" rows="3" style="width:100%;background:#280040;border:1px solid #5b2d8a;border-radius:6px;color:#e0c8ff;padding:8px 12px;font-size:0.8rem;resize:vertical;outline:none;" placeholder="Paste LZ-base64 outfit bundle here (from BC wardrobe Export)"></textarea>
  <label>Restrain Outfit Code</label>
  <textarea id="cfg-restrain-outfit" rows="3" style="width:100%;background:#280040;border:1px solid #5b2d8a;border-radius:6px;color:#e0c8ff;padding:8px 12px;font-size:0.8rem;resize:vertical;outline:none;" placeholder="Paste LZ-base64 outfit bundle here — applied when tying up non-latex players"></textarea>
  <label style="margin-top:14px;">Enforcement Mode</label>
  <select id="cfg-restrain-mode">
    <option value="kick">Kick — remove non-latex players from the room</option>
    <option value="restrain">Tie Up — apply the Restrain Outfit to non-latex players</option>
  </select>
  <button onclick="saveOutfits()">Save Outfits &amp; Mode</button>
  <div class="msg" id="outfit-msg"></div>
</div>

<div class="card">
  <h2>Approved Keywords</h2>
  <label>Additional clothing keywords beyond "latex" (comma-separated, e.g. rubber, pvc, vinyl)</label>
  <input type="text" id="cfg-keywords" placeholder="e.g. rubber, pvc, vinyl" style="margin-top:6px;">
  <button onclick="saveKeywords()" style="margin-top:10px;">Save Keywords</button>
  <div class="msg" id="kw-msg"></div>
</div>

<div class="card">
  <h2>Room Join Announcement</h2>
  <label><input type="checkbox" id="cfg-announce-enabled" style="margin-right:6px;">Enable announcement (posted to room chat on bot start and first player entry)</label>
  <label style="margin-top:10px;">Announcement text</label>
  <textarea id="cfg-announce-text" rows="3" style="width:100%;background:#280040;border:1px solid #5b2d8a;border-radius:6px;color:#e0c8ff;padding:8px 12px;font-size:0.85rem;resize:vertical;outline:none;" placeholder="Welcome to Void Prison! This room enforces a latex dress code."></textarea>
  <button onclick="saveAnnouncement()" style="margin-top:10px;">Save Announcement</button>
  <div class="msg" id="ann-msg"></div>
</div>

<div class="card">
  <h2>Allowlist</h2>
  <div class="allowlist-input">
    <div><label>Member Number</label><input type="text" id="al-input" placeholder="e.g. 123456"></div>
    <button onclick="addAllowlist()">Add</button>
    <button class="danger" onclick="removeAllowlist()">Remove</button>
  </div>
  <div class="msg" id="al-msg"></div>
  <div id="al-list" style="margin-top:12px;"></div>
</div>

<div class="card">
  <h2>Ban List</h2>
  <div class="allowlist-input">
    <div><label>Member Number</label><input type="text" id="bl-input" placeholder="e.g. 123456"></div>
    <div><label>Reason (optional)</label><input type="text" id="bl-reason" placeholder="e.g. Repeated violations"></div>
    <div><label>Expiry (hours, blank = permanent)</label><input type="number" id="bl-expires" min="0.1" step="0.1" placeholder="e.g. 24"></div>
    <button onclick="addBanList()">Ban</button>
    <button class="danger" onclick="removeBanList()">Unban</button>
  </div>
  <div class="msg" id="bl-msg"></div>
  <div id="bl-list" style="margin-top:12px;"></div>
</div>

<div class="card">
  <h2>Active Enforcements</h2>
  <div id="enf-list"><span class="no-data">Loading...</span></div>
</div>

<div class="card">
  <h2>Wooden Sign Log</h2>
  <div id="sign-list"><span class="no-data">Loading...</span></div>
</div>

<div class="card">
  <h2>Recent Events</h2>
  <div id="evt-list"><span class="no-data">Loading...</span></div>
</div>

<div class="card">
  <h2>Room Map Code</h2>
  <label>Paste a new LZ-base64 map code here and click Save to apply it live (exported from the BC map editor)</label>
  <textarea id="map-code" rows="4" style="width:100%;background:#280040;border:1px solid #5b2d8a;border-radius:6px;color:#e0c8ff;padding:8px 12px;font-size:0.75rem;resize:vertical;outline:none;font-family:monospace;" placeholder="Paste map code here…"></textarea>
  <div style="display:flex;gap:8px;margin-top:8px;">
    <button onclick="saveMapCode()">&#x1F4BE; Save Map Code</button>
    <button onclick="copyMapCode()" style="background:#3b1a5a;">&#x2398; Copy</button>
  </div>
  <div class="msg" id="map-code-msg"></div>
</div>

<div class="card">
  <h2>Offences</h2>
  <div class="allowlist-input">
    <div><label>Member Number (leave blank to clear all)</label><input type="text" id="off-input" placeholder="e.g. 123456 or leave blank"></div>
    <button class="danger" onclick="clearOffenses()">Clear Offences</button>
  </div>
  <div class="msg" id="off-msg"></div>
</div>

<div class="card">
  <h2>Bot Control</h2>
  <div class="restart-section">
    <button class="warn" onclick="restartBot()">&#x21BA; Restart Bot</button>
    <button class="danger" onclick="stopBot()">&#x25A0; Stop Bot</button>
  </div>
  <div class="msg" id="bot-msg"></div>
</div>

<div class="card" id="vop-stats-card" style="display:none">
  <h2>VOP Status</h2>
  <div class="stats" id="vop-stats-inner"><span class="no-data">Loading...</span></div>
</div>

<div class="card" id="vop-wardens-card" style="display:none">
  <h2>Active Wardens (VOP)</h2>
  <div id="vop-wardens-list"><span class="no-data">Loading...</span></div>
</div>

<div class="card">
  <h2>Room Broadcast</h2>
  <label>Message to post in the BC room</label>
  <input type="text" id="broadcast-msg" placeholder="Enter message to broadcast to the room..." style="margin-top:6px;">
  <button onclick="sendBroadcast()" style="margin-top:10px;">&#x1F4E2; Send Broadcast</button>
  <div class="msg" id="broadcast-result"></div>
</div>

</div>
<script>
function escHtml(s) { return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;'); }
async function api(method, path, body) {
  const opts = { method, headers: { 'Content-Type': 'application/json' } };
  if (body) opts.body = JSON.stringify(body);
  const r = await fetch(path, opts);
  if (r.status === 401) { window.location.href = '/login'; return null; }
  return r.json();
}
async function loadStatus() {
  try {
    const s = await api('GET', '/api/status');
    if (!s) return;
    document.getElementById('stat-players').textContent = s.players;
    document.getElementById('stat-enforced').textContent = s.enforcements.length;
    document.getElementById('stat-allowlist').textContent = s.config.allowlist.length;
    document.getElementById('stat-escaped').textContent = s.config.escaped_inmates ?? 0;
    if (document.activeElement.id !== 'cfg-kick') document.getElementById('cfg-kick').value = s.config.kick_minutes;
    if (document.activeElement.id !== 'cfg-warn') document.getElementById('cfg-warn').value = s.config.warn_minutes;
    if (document.activeElement.id !== 'cfg-delay') document.getElementById('cfg-delay').value = s.config.join_delay_seconds;
    if (document.activeElement.id !== 'cfg-guard-outfit') document.getElementById('cfg-guard-outfit').value = s.config.guard_outfit || '';
    if (document.activeElement.id !== 'cfg-inmate-outfit') document.getElementById('cfg-inmate-outfit').value = s.config.inmate_outfit || '';
    if (document.activeElement.id !== 'cfg-restrain-outfit') document.getElementById('cfg-restrain-outfit').value = s.config.restrain_outfit || '';
    if (document.activeElement.id !== 'cfg-restrain-mode') document.getElementById('cfg-restrain-mode').value = s.config.restrain_mode ? 'restrain' : 'kick';
    if (document.activeElement.id !== 'cfg-keywords') document.getElementById('cfg-keywords').value = (s.config.approved_keywords || []).join(', ');
    if (document.activeElement.id !== 'cfg-announce-text') document.getElementById('cfg-announce-text').value = s.config.join_announcement || '';
    document.getElementById('cfg-announce-enabled').checked = !!s.config.join_announcement_enabled;
    if (s.config.map_code) {
      const mc = document.getElementById('map-code');
      if (mc.value !== s.config.map_code) mc.value = s.config.map_code;
    }
    const al = document.getElementById('al-list');
    if (s.config.allowlist.length === 0) {
      al.innerHTML = '<span class="no-data">No allowlisted members</span>';
    } else {
      al.innerHTML = '<table><tr><th>Member Number</th></tr>' + s.config.allowlist.map(n => '<tr><td>' + n + '</td></tr>').join('') + '</table>';
    }
    const bl = document.getElementById('bl-list');
    if (!s.config.ban_list || s.config.ban_list.length === 0) {
      bl.innerHTML = '<span class="no-data">No banned members</span>';
    } else {
      const now = Date.now();
      bl.innerHTML = '<table><tr><th>Member Number</th><th>Reason</th><th>Expires</th></tr>' + s.config.ban_list.map(e => {
        let expiresCell = '<span style="color:#6b4d8a">Never</span>';
        if (e.expires_at) {
          if (e.expires_at <= now) expiresCell = '<span style="color:#fca5a5">Expired (pending sweep)</span>';
          else expiresCell = '<span style="color:#fcd34d">' + new Date(e.expires_at).toLocaleString() + '</span>';
        }
        return '<tr><td>' + e.memberNumber + '</td><td>' + (e.reason ? e.reason.replace(/</g,'&lt;') : '') + '</td><td>' + expiresCell + '</td></tr>';
      }).join('') + '</table>';
    }
    const now = Date.now();
    const enf = document.getElementById('enf-list');
    if (s.enforcements.length === 0) {
      enf.innerHTML = '<span class="no-data">No active enforcements</span>';
    } else {
      enf.innerHTML = '<table><tr><th>Name</th><th>Member #</th><th>Kick In</th></tr>' +
        s.enforcements.map(e => {
          const secsLeft = Math.max(0, Math.round((e.kickAt - now) / 1000));
          return '<tr><td>' + e.name + '</td><td>' + e.memberNumber + '</td><td>' + Math.floor(secsLeft/60) + 'm ' + (secsLeft%60) + 's</td></tr>';
        }).join('') + '</table>';
    }
    const signEvents = (s.events || []).filter(e => e.action === 'sign_placed');
    const signEl = document.getElementById('sign-list');
    if (signEvents.length === 0) {
      signEl.innerHTML = '<span class="no-data">No wooden sign placements recorded</span>';
    } else {
      const signRe = /^Sign text: "(.*?)" \u2014 placed on (.+) \(#(\d+)\)$/;
      signEl.innerHTML = '<table><tr><th>Time</th><th>Placer Name</th><th>Member ID</th><th>Sign Text</th><th>Placed On</th></tr>' +
        signEvents.slice().reverse().map(e => {
          const d = new Date(e.timestamp);
          const ts = d.toLocaleTimeString();
          const m = signRe.exec(e.reason || '');
          const signText   = m ? m[1] : (e.reason || '').replace(/</g, '&lt;');
          const targetName = m ? escHtml(m[2]) : '';
          const targetId   = m ? m[3] : '';
          return '<tr><td>' + ts + '</td><td>' + escHtml(e.playerName||'') + '</td><td>' + e.memberNumber + '</td><td>' + escHtml(signText) + '</td><td>' + targetName + (targetId ? ' (#'+targetId+')' : '') + '</td></tr>';
        }).join('') + '</table>';
    }
    const evt = document.getElementById('evt-list');
    if (!s.events || s.events.length === 0) {
      evt.innerHTML = '<span class="no-data">No recent events</span>';
    } else {
      evt.innerHTML = '<table><tr><th>Time</th><th>Player</th><th>Member #</th><th>Action</th><th>Warden</th></tr>' +
        s.events.slice().reverse().map(e => {
          const d = new Date(e.timestamp);
          const ts = d.toLocaleTimeString();
          return '<tr><td>' + ts + '</td><td>' + (e.playerName||'').replace(/</g,'&lt;') + '</td><td>' + e.memberNumber + '</td><td>' + e.action + (e.reason ? ' ('+e.reason.replace(/</g,'&lt;')+')' : '') + '</td><td>' + (e.warden||'').replace(/</g,'&lt;') + '</td></tr>';
        }).join('') + '</table>';
    }
  } catch(e) { console.error(e); }
}
async function saveConfig() {
  const msg = document.getElementById('cfg-msg');
  msg.className = 'msg';
  const data = { kick_minutes: parseFloat(document.getElementById('cfg-kick').value), warn_minutes: parseFloat(document.getElementById('cfg-warn').value), join_delay_seconds: parseFloat(document.getElementById('cfg-delay').value) };
  try {
    const r = await api('POST', '/api/config', data);
    if (!r) return;
    msg.textContent = r.ok ? 'Settings saved!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function addAllowlist() {
  const msg = document.getElementById('al-msg');
  const mn = parseInt(document.getElementById('al-input').value);
  if (!mn) { msg.textContent = 'Enter a valid member number'; msg.className = 'msg error'; return; }
  try {
    const r = await api('POST', '/api/allowlist/add', { memberNumber: mn });
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Added #' + mn : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
    await loadStatus();
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function removeAllowlist() {
  const msg = document.getElementById('al-msg');
  const mn = parseInt(document.getElementById('al-input').value);
  if (!mn) { msg.textContent = 'Enter a valid member number'; msg.className = 'msg error'; return; }
  try {
    const r = await api('POST', '/api/allowlist/remove', { memberNumber: mn });
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Removed #' + mn : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
    await loadStatus();
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function saveOutfits() {
  const msg = document.getElementById('outfit-msg');
  msg.className = 'msg';
  const data = { guard_outfit: document.getElementById('cfg-guard-outfit').value.trim(), inmate_outfit: document.getElementById('cfg-inmate-outfit').value.trim(), restrain_outfit: document.getElementById('cfg-restrain-outfit').value.trim(), restrain_mode: document.getElementById('cfg-restrain-mode').value === 'restrain' };
  try {
    const r = await api('POST', '/api/config/outfits', data);
    if (!r) return;
    msg.textContent = r.ok ? 'Outfit codes saved!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function saveKeywords() {
  const msg = document.getElementById('kw-msg');
  msg.className = 'msg';
  const raw = document.getElementById('cfg-keywords').value;
  const keywords = raw.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
  try {
    const r = await api('POST', '/api/config/keywords', { approved_keywords: keywords });
    if (!r) return;
    msg.textContent = r.ok ? 'Keywords saved!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function saveAnnouncement() {
  const msg = document.getElementById('ann-msg');
  msg.className = 'msg';
  const data = { join_announcement: document.getElementById('cfg-announce-text').value.trim(), join_announcement_enabled: document.getElementById('cfg-announce-enabled').checked };
  try {
    const r = await api('POST', '/api/config/announcement', data);
    if (!r) return;
    msg.textContent = r.ok ? 'Announcement saved!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function addBanList() {
  const msg = document.getElementById('bl-msg');
  const mn = parseInt(document.getElementById('bl-input').value);
  const reason = document.getElementById('bl-reason').value.trim();
  const expiresHours = parseFloat(document.getElementById('bl-expires').value);
  if (!mn) { msg.textContent = 'Enter a valid member number'; msg.className = 'msg error'; return; }
  const body = { memberNumber: mn, reason: reason || undefined, expires_at: (!isNaN(expiresHours) && expiresHours > 0) ? Date.now() + expiresHours * 3600000 : undefined };
  try {
    const r = await api('POST', '/api/banlist/add', body);
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Banned #' + mn : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
    await loadStatus();
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function removeBanList() {
  const msg = document.getElementById('bl-msg');
  const mn = parseInt(document.getElementById('bl-input').value);
  if (!mn) { msg.textContent = 'Enter a valid member number'; msg.className = 'msg error'; return; }
  try {
    const r = await api('POST', '/api/banlist/remove', { memberNumber: mn });
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Unbanned #' + mn : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
    await loadStatus();
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function saveMapCode() {
  const msg = document.getElementById('map-code-msg');
  msg.className = 'msg';
  const code = document.getElementById('map-code').value.trim();
  if (!code) { msg.textContent = 'Paste a map code first'; msg.className = 'msg error'; return; }
  try {
    const r = await api('POST', '/api/config/mapcode', { map_code: code });
    if (!r) return;
    msg.textContent = r.ok ? 'Map code saved and applied!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
function copyMapCode() {
  const el = document.getElementById('map-code');
  navigator.clipboard.writeText(el.value).then(() => {
    const msg = document.getElementById('map-code-msg');
    msg.className = 'msg';
    msg.textContent = 'Copied!';
  });
}
async function clearOffenses() {
  const msg = document.getElementById('off-msg');
  msg.className = 'msg';
  const raw = document.getElementById('off-input').value.trim();
  const mn = raw ? parseInt(raw) : undefined;
  if (raw && (!mn || isNaN(mn))) { msg.textContent = 'Enter a valid member number or leave blank to clear all'; msg.className = 'msg error'; return; }
  const label = mn ? '#' + mn : 'all members';
  if (!confirm('Clear offences for ' + label + '?')) return;
  try {
    const r = await api('POST', '/api/offenses/clear', mn ? { memberNumber: mn } : {});
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Offences cleared for ' + label + '.' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function restartBot() {
  if (!confirm('Restart the bot process?')) return;
  const msg = document.getElementById('bot-msg');
  try {
    const r = await api('POST', '/api/restart', {});
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Restarting...' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
async function stopBot() {
  if (!confirm('Stop the bot process?')) return;
  const msg = document.getElementById('bot-msg');
  try {
    const r = await api('POST', '/api/stop', {});
    if (!r) return;
    msg.className = 'msg';
    msg.textContent = r.ok ? 'Stopping...' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
loadStatus();
setInterval(loadStatus, 3000);
async function loadVopStats() {
  try {
    const s = await api('GET', '/api/vop-stats');
    if (!s || s.error) return;
    const card = document.getElementById('vop-stats-card');
    card.style.display = '';
    const inner = document.getElementById('vop-stats-inner');
    const byStatus = s.by_status || {};
    inner.innerHTML = '<div class="stat"><div class="stat-val">' + (s.total_inmates||0) + '</div><div class="stat-label">Total Inmates</div></div>' +
      '<div class="stat"><div class="stat-val">' + (byStatus.incarcerated||0) + '</div><div class="stat-label">Incarcerated</div></div>' +
      '<div class="stat"><div class="stat-val" style="color:#f87171">' + (byStatus.escaped||0) + '</div><div class="stat-label">Escaped</div></div>' +
      '<div class="stat"><div class="stat-val">' + (s.recent_activity_24h||0) + '</div><div class="stat-label">Events (24h)</div></div>';
  } catch(e) { /* VOP unavailable */ }
}
async function loadVopWardens() {
  try {
    const s = await api('GET', '/api/wardens');
    if (!s || !s.wardens) return;
    const card = document.getElementById('vop-wardens-card');
    if (s.wardens.length === 0) return;
    card.style.display = '';
    const list = document.getElementById('vop-wardens-list');
    list.innerHTML = '<table><tr><th>Username</th><th>Rank</th><th>BC#</th></tr>' +
      s.wardens.map(w => '<tr><td>' + escHtml(w.username) + '</td><td>' + escHtml(w.rank + (w.sub_rank ? ' ('+w.sub_rank+')' : '')) + '</td><td>' + (w.bc_number||'—') + '</td></tr>').join('') + '</table>';
  } catch(e) { /* ignore */ }
}
async function sendBroadcast() {
  const msg = document.getElementById('broadcast-result');
  msg.className = 'msg';
  const text = document.getElementById('broadcast-msg').value.trim();
  if (!text) { msg.textContent = 'Enter a message first'; msg.className = 'msg error'; return; }
  try {
    const r = await api('POST', '/api/broadcast', { message: text });
    if (!r) return;
    msg.textContent = r.ok ? 'Broadcast sent!' : ('Error: ' + (r.error || 'unknown'));
    if (!r.ok) msg.className = 'msg error';
    else document.getElementById('broadcast-msg').value = '';
  } catch(e) { msg.textContent = 'Request failed'; msg.className = 'msg error'; }
}
loadVopStats();
loadVopWardens();
setInterval(loadVopStats, 30000);
setInterval(loadVopWardens, 60000);
</script>
</body>
</html>`;
}

export class VoidPrisonAdmin {
    private server: http.Server;
    private sessions: Map<string, Session> = new Map();
    private vopDbPath: string | null;
    private fallbackPassword: string | null;

    constructor(
        private game: VoidPrison,
        private cfgFile: string,
        port: number,
        password?: string,
        vopDbPath?: string,
    ) {
        this.fallbackPassword = password ?? null;
        this.vopDbPath = vopDbPath ?? null;

        this.server = http.createServer(async (req, res) => {
            try {
                await this.handleRequest(req, res);
            } catch (e) {
                console.error("Admin panel error:", e);
                res.writeHead(500, { "Content-Type": "text/plain" });
                res.end("Internal Server Error");
            }
        });

        this.server.listen(port, () => {
            console.log(`Void Prison admin panel running on port ${port}`);
            if (vopDbPath) {
                console.log(`Admin auth: VOP warden credentials (${vopDbPath})`);
            } else if (password) {
                console.log(`Admin auth: password fallback`);
            } else {
                console.warn(`Admin panel WARNING: no authentication configured!`);
            }
        });

        // Purge expired sessions hourly
        setInterval(() => this.purgeExpiredSessions(), 60 * 60 * 1000);
    }

    private parseCookies(req: http.IncomingMessage): Record<string, string> {
        const cookies: Record<string, string> = {};
        const header = req.headers.cookie;
        if (!header) return cookies;
        for (const part of header.split(";")) {
            const eqIdx = part.indexOf("=");
            if (eqIdx < 0) continue;
            const k = part.slice(0, eqIdx).trim();
            const v = part.slice(eqIdx + 1).trim();
            if (k) cookies[k] = v;
        }
        return cookies;
    }

    private getSession(req: http.IncomingMessage): Session | null {
        const token = this.parseCookies(req)[COOKIE_NAME];
        if (!token) return null;
        const session = this.sessions.get(token);
        if (!session) return null;
        if (Date.now() > session.expires) {
            this.sessions.delete(token);
            return null;
        }
        return session;
    }

    private createSession(wardenId: number, username: string): string {
        const token = crypto.randomBytes(32).toString("hex");
        this.sessions.set(token, {
            wardenId,
            username,
            expires: Date.now() + SESSION_TTL_MS,
        });
        return token;
    }

    private purgeExpiredSessions(): void {
        const now = Date.now();
        for (const [token, session] of this.sessions) {
            if (now > session.expires) this.sessions.delete(token);
        }
    }

    private async verifyVopCredentials(
        username: string,
        password: string,
    ): Promise<{ id: number; username: string } | null> {
        if (!this.vopDbPath) return null;
        try {
            const fileBuffer = readFileSync(this.vopDbPath);
            const SQL = await initSqlJs();
            const db = new SQL.Database(fileBuffer);
            const result = db.exec(
                "SELECT id, username, password_hash FROM wardens " +
                "WHERE username = ? AND (is_retired = 0 OR is_retired IS NULL) LIMIT 1",
                [username],
            );
            db.close();
            if (!result.length || !result[0].values.length) return null;
            const [id, uname, hash] = result[0].values[0] as [number, string, string];
            const valid = await bcryptCompare(password, String(hash));
            if (!valid) return null;
            return { id: Number(id), username: String(uname) };
        } catch (e) {
            console.warn("VOP auth error:", e);
            return null;
        }
    }

    private sendLoginPage(res: http.ServerResponse, error?: string): void {
        const errorHtml = error
            ? `<div class="error">${escapeHtml(error)}</div>`
            : "";
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        res.end(LOGIN_HTML.replace("{{ERROR}}", errorHtml));
    }

    private async handleRequest(
        req: http.IncomingMessage,
        res: http.ServerResponse,
    ): Promise<void> {
        const url = req.url ?? "/";
        const method = req.method ?? "GET";

        // Login
        if (url === "/login") {
            if (method === "GET") { this.sendLoginPage(res); return; }
            if (method === "POST") { await this.handleLoginPost(req, res); return; }
        }

        // Logout
        if (url === "/logout") {
            const token = this.parseCookies(req)[COOKIE_NAME];
            if (token) this.sessions.delete(token);
            res.writeHead(302, {
                "Set-Cookie": `${COOKIE_NAME}=; Path=/; HttpOnly; Max-Age=0`,
                "Location": "/login",
            });
            res.end();
            return;
        }

        // Auth gate
        const session = this.getSession(req);
        if (!session) {
            if (url.startsWith("/api/")) {
                sendJson(res, 401, { ok: false, error: "Unauthorized" });
            } else {
                res.writeHead(302, { Location: "/login" });
                res.end();
            }
            return;
        }

        // Main panel
        if (method === "GET" && url === "/") {
            res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
            res.end(buildHtml(session.username));
            return;
        }

        if (method === "GET" && url === "/api/status") {
            sendJson(res, 200, {
                players:        this.game.getCharacterCount(),
                enforcements:   this.game.getActiveEnforcements(),
                escapedInmates: this.game.getEscapedInmateCount(),
                config:         this.game.getConfig(),
                events:         this.game.getRecentEvents().slice(-50),
            });
            return;
        }

        if (method === "POST" && url === "/api/config") {
            try {
                const body = JSON.parse(await readBody(req));
                this.game.updateConfig(body);
                await this.saveConfig(body);
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "settings_save", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/config/outfits") {
            try {
                const body = JSON.parse(await readBody(req)) as { guard_outfit?: string; inmate_outfit?: string; restrain_outfit?: string; restrain_mode?: boolean };
                this.game.updateConfig(body);
                await this.saveOutfits(body.guard_outfit, body.inmate_outfit, body.restrain_outfit, body.restrain_mode);
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "outfit_save", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/config/keywords") {
            try {
                const body = JSON.parse(await readBody(req)) as { approved_keywords?: string[] };
                this.game.updateConfig({ approved_keywords: body.approved_keywords ?? [] });
                await this.saveKeywords(body.approved_keywords ?? []);
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "keywords_save", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/config/mapcode") {
            try {
                const body = JSON.parse(await readBody(req)) as { map_code?: string };
                if (!body.map_code || !body.map_code.trim()) throw new Error("map_code is required");
                this.game.updateConfig({ map_code: body.map_code.trim() });
                await this.saveMapCode(body.map_code.trim());
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "map_code_save", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/config/announcement") {
            try {
                const body = JSON.parse(await readBody(req)) as { join_announcement?: string; join_announcement_enabled?: boolean };
                this.game.updateConfig(body);
                await this.saveAnnouncement(body.join_announcement, body.join_announcement_enabled);
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "announcement_save", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/allowlist/add") {
            try {
                const body = JSON.parse(await readBody(req));
                const mn = Number(body.memberNumber);
                if (!mn || isNaN(mn)) throw new Error("Invalid memberNumber");
                this.game.addToAllowlist(mn);
                await this.saveAllowlist();
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: mn, action: "allowlist_add", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/allowlist/remove") {
            try {
                const body = JSON.parse(await readBody(req));
                const mn = Number(body.memberNumber);
                if (!mn || isNaN(mn)) throw new Error("Invalid memberNumber");
                this.game.removeFromAllowlist(mn);
                await this.saveAllowlist();
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: mn, action: "allowlist_remove", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/banlist/add") {
            try {
                const body = JSON.parse(await readBody(req));
                const mn = Number(body.memberNumber);
                const reason = typeof body.reason === "string" ? body.reason : undefined;
                const expiresAt = typeof body.expires_at === "number" && body.expires_at > 0 ? body.expires_at : undefined;
                if (!mn || isNaN(mn)) throw new Error("Invalid memberNumber");
                this.game.addToBanList(mn, reason, expiresAt);
                await this.saveBanList();
                const expiryNote = expiresAt ? ` (expires ${new Date(expiresAt).toISOString()})` : "";
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: mn, action: "ban_add", warden: session.username, reason: (reason ?? "") + expiryNote });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/banlist/remove") {
            try {
                const body = JSON.parse(await readBody(req));
                const mn = Number(body.memberNumber);
                if (!mn || isNaN(mn)) throw new Error("Invalid memberNumber");
                this.game.removeFromBanList(mn);
                await this.saveBanList();
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: mn, action: "ban_remove", warden: session.username });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/offenses/clear") {
            try {
                const body = JSON.parse(await readBody(req));
                const mn = body.memberNumber ? Number(body.memberNumber) : undefined;
                if (mn !== undefined && (isNaN(mn) || mn <= 0)) throw new Error("Invalid memberNumber");
                this.game.clearOffenses(mn);
                appendEvent({
                    timestamp: Date.now(),
                    playerName: mn ? String(mn) : "",
                    memberNumber: mn ?? 0,
                    action: "offenses_clear",
                    warden: session.username,
                    reason: mn ? `Cleared offences for #${mn}` : "Cleared all offences",
                });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        if (method === "POST" && url === "/api/stop") {
            sendJson(res, 200, { ok: true });
            setTimeout(() => process.exit(0), 200);
            return;
        }

        if (method === "POST" && url === "/api/restart") {
            sendJson(res, 200, { ok: true });
            setTimeout(() => process.exit(1), 200);
            return;
        }

        // ── VOP Stats proxy ────────────────────────────────────────────────────
        if (method === "GET" && url === "/api/vop-stats") {
            try {
                const raw = await readFile(this.cfgFile, "utf-8");
                const cfg = JSON.parse(raw) as ConfigFile;
                const vopUrl = cfg.voidprison?.vop_api_url;
                if (!vopUrl) { sendJson(res, 200, { error: "vop_api_url not configured" }); return; }
                const r = await fetch(`${vopUrl}/api.php?action=stats`, { signal: AbortSignal.timeout(8000) });
                if (!r.ok) { sendJson(res, 502, { error: `VOP responded ${r.status}` }); return; }
                sendJson(res, 200, await r.json());
            } catch (e: any) {
                sendJson(res, 500, { error: String(e?.message ?? e) });
            }
            return;
        }

        // ── Active wardens from VOP SQLite ─────────────────────────────────────
        if (method === "GET" && url === "/api/wardens") {
            try {
                if (!this.vopDbPath) { sendJson(res, 200, { wardens: [] }); return; }
                const fileBuffer = readFileSync(this.vopDbPath);
                const SQL = await initSqlJs();
                const db = new SQL.Database(fileBuffer);
                const result = db.exec(
                    "SELECT id, username, rank, sub_rank, bc_number FROM wardens " +
                    "WHERE (is_retired = 0 OR is_retired IS NULL) ORDER BY rank, username"
                );
                db.close();
                const wardens: Array<{ id: number; username: string; rank: string; sub_rank: string; bc_number: number | null }> = [];
                if (result.length && result[0].values.length) {
                    for (const row of result[0].values as [number, string, string, string, number | null][]) {
                        wardens.push({ id: row[0], username: row[1], rank: row[2] ?? "", sub_rank: row[3] ?? "", bc_number: row[4] });
                    }
                }
                sendJson(res, 200, { wardens });
            } catch (e: any) {
                sendJson(res, 500, { error: String(e?.message ?? e) });
            }
            return;
        }

        // ── Room broadcast ──────────────────────────────────────────────────────
        if (method === "OPTIONS" && url === "/api/broadcast") {
            res.writeHead(204, {
                "Access-Control-Allow-Origin": "*",
                "Access-Control-Allow-Methods": "POST, OPTIONS",
                "Access-Control-Allow-Headers": "Content-Type",
            });
            res.end();
            return;
        }

        if (method === "POST" && url === "/api/broadcast") {
            res.setHeader("Access-Control-Allow-Origin", "*");
            try {
                const body = JSON.parse(await readBody(req));
                // Accept either session auth (already gated above) or key field
                const raw = await readFile(this.cfgFile, "utf-8");
                const cfg = JSON.parse(raw) as ConfigFile;
                const keyOk = body.key && body.key === cfg.voidprison?.admin_password;
                if (!keyOk && !session) { sendJson(res, 403, { ok: false, error: "Unauthorized" }); return; }
                const text = typeof body.message === "string" ? body.message.trim() : "";
                if (!text) { sendJson(res, 400, { ok: false, error: "message is required" }); return; }
                this.game.broadcastToRoom(text);
                appendEvent({ timestamp: Date.now(), playerName: "", memberNumber: 0, action: "broadcast", warden: session?.username ?? "VOP", reason: text.slice(0, 100) });
                sendJson(res, 200, { ok: true });
            } catch (e: any) {
                sendJson(res, 400, { ok: false, error: String(e?.message ?? e) });
            }
            return;
        }

        res.writeHead(404, { "Content-Type": "text/plain" });
        res.end("Not found");
    }

    private async handleLoginPost(
        req: http.IncomingMessage,
        res: http.ServerResponse,
    ): Promise<void> {
        const params = new URLSearchParams(await readBody(req));
        const username = params.get("username")?.trim() ?? "";
        const password = params.get("password") ?? "";

        if (!username || !password) {
            this.sendLoginPage(res, "Warden ID and access code are required.");
            return;
        }

        // Try VOP database credentials first
        if (this.vopDbPath) {
            const warden = await this.verifyVopCredentials(username, password);
            if (warden) {
                const token = this.createSession(warden.id, warden.username);
                res.writeHead(302, {
                    "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
                    "Location": "/",
                });
                res.end();
                return;
            }
        }

        // Fallback: admin_password from config
        if (this.fallbackPassword && password === this.fallbackPassword) {
            const token = this.createSession(0, username || "admin");
            res.writeHead(302, {
                "Set-Cookie": `${COOKIE_NAME}=${token}; Path=/; HttpOnly; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}`,
                "Location": "/",
            });
            res.end();
            return;
        }

        this.sendLoginPage(res, "Invalid warden ID or access code.");
    }

    private async saveConfig(updates: {
        kick_minutes?: number;
        warn_minutes?: number;
        join_delay_seconds?: number;
    }): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        if (updates.kick_minutes !== undefined) cfg.voidprison.kick_minutes = updates.kick_minutes;
        if (updates.warn_minutes !== undefined) cfg.voidprison.warn_minutes = updates.warn_minutes;
        if (updates.join_delay_seconds !== undefined) cfg.voidprison.join_delay_seconds = updates.join_delay_seconds;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveAllowlist(): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        const currentConfig = this.game.getConfig() as { allowlist: number[] };
        cfg.voidprison.allowlist = currentConfig.allowlist;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveBanList(): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        const currentConfig = this.game.getConfig() as { ban_list: BanEntry[] };
        cfg.voidprison.ban_list = currentConfig.ban_list;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveOutfits(guard_outfit?: string, inmate_outfit?: string, restrain_outfit?: string, restrain_mode?: boolean): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        if (guard_outfit !== undefined) cfg.voidprison.guard_outfit = guard_outfit || undefined;
        if (inmate_outfit !== undefined) cfg.voidprison.inmate_outfit = inmate_outfit || undefined;
        if (restrain_outfit !== undefined) cfg.voidprison.restrain_outfit = restrain_outfit || undefined;
        if (restrain_mode !== undefined) cfg.voidprison.restrain_mode = restrain_mode;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveKeywords(keywords: string[]): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        cfg.voidprison.approved_keywords = keywords.length > 0 ? keywords : undefined;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveAnnouncement(text?: string, enabled?: boolean): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        if (text !== undefined) cfg.voidprison.join_announcement = text || undefined;
        if (enabled !== undefined) cfg.voidprison.join_announcement_enabled = enabled;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }

    private async saveMapCode(mapCode: string): Promise<void> {
        const raw = await readFile(this.cfgFile, "utf-8");
        const cfg = JSON.parse(raw) as ConfigFile;
        cfg.voidprison = cfg.voidprison ?? {};
        cfg.voidprison.map_code = mapCode;
        await writeFile(this.cfgFile, JSON.stringify(cfg, null, 4));
    }
}
