/**
 * Admin panel for non-VoidPrison game rooms (DND, PetSpa, Casino, Dare, etc.).
 *
 * Serves two rendering modes:
 *  1. `gamePanelHtml(username, isViewer, roomId, roomName, gameType)`
 *     — single-room page (legacy, served at /game-admin/?room=<id> from adminServer).
 *  2. `addonPanelHtml(username)`
 *     — full standalone multi-room panel served by gameServer.ts at its own port.
 */

// ── HTML escape helpers ──────────────────────────────────────────────────────

function escHtml(s: string): string {
    return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function escAttr(s: string): string {
    return escHtml(s).replace(/"/g, "&quot;");
}

// ── Shared CSS ───────────────────────────────────────────────────────────────

const SHARED_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{
  --accent:#ff6600;--accent-dim:#3a2000;
  --bg-dark:#0d0d0d;--bg-surface:#181818;--bg-black:#000;
  --border-dim:#3a2000;
  --bg-input:#212121;--line-subtle:#212121;
  --text-main:#ddd8d0;--text-dim:#555;--text-muted:#777;
}
body{background:var(--bg-dark);color:var(--text-main);font-family:'Courier New',Courier,monospace;font-size:14px;min-height:100vh}

/* ── Header ── */
header{background:var(--bg-black);border-bottom:2px solid var(--accent-dim);padding:12px 24px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.hdr-brand{display:flex;align-items:center;gap:12px}
.hdr-logo{font-size:1.6em}
.hdr-room{font-size:1.15em;font-weight:900;color:var(--accent);letter-spacing:3px;line-height:1.2}
.hdr-meta{display:flex;align-items:center;gap:8px;margin-top:4px;flex-wrap:wrap}
.hdr-sub{font-size:.62em;color:var(--text-muted);letter-spacing:2px}
.badge{display:inline-block;padding:2px 8px;border:1px solid var(--accent-dim);color:var(--text-muted);font-size:.62em;letter-spacing:2px;text-transform:uppercase;vertical-align:middle}
.hdr-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.nav-btn{display:inline-block;padding:5px 14px;border:1px solid var(--accent);color:var(--accent);font-size:.72em;letter-spacing:2px;text-transform:uppercase;text-decoration:none;cursor:pointer;background:transparent;font-family:inherit;transition:background .15s,color .15s}
.nav-btn:hover{background:var(--accent);color:#000}
.nav-btn-dim{border-color:var(--accent-dim);color:var(--text-muted)}
.nav-btn-dim:hover{border-color:var(--accent);background:transparent;color:var(--accent)}

/* ── Panels ── */
.panel{border:1px solid var(--accent-dim);background:var(--bg-surface);margin-bottom:18px}
.panel-hdr{background:var(--bg-black);border-bottom:1px solid var(--accent-dim);padding:10px 18px;font-size:.75em;letter-spacing:3px;color:var(--accent);text-transform:uppercase;display:flex;align-items:center;gap:8px}
.panel-hdr-sub{font-size:.8em;color:var(--text-muted);letter-spacing:1px;text-transform:none;font-weight:normal;margin-left:auto}
.panel-body{padding:18px}

/* ── Status indicator ── */
.status-row{display:flex;align-items:center;gap:14px;margin-bottom:6px}
.dot{width:12px;height:12px;border-radius:50%;flex-shrink:0}
.dot.on{background:#22dd66;box-shadow:0 0 8px #22dd66}
.dot.off{background:#ff2222;box-shadow:0 0 8px #ff2222}
.dot.chk{background:#ffcc00;animation:pulse 1s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
.stxt{font-size:1.1rem;font-weight:900;letter-spacing:3px}
.stxt.on{color:#22dd66}.stxt.off{color:#ff2222}.stxt.chk{color:#ffcc00}
.smeta{color:var(--text-muted);font-size:.72em;margin-left:auto;letter-spacing:1px}
.uptime{color:var(--text-dim);font-size:.75em;letter-spacing:1px;margin-bottom:14px}

/* ── Controls ── */
.ctrl-btns{display:flex;gap:10px;flex-wrap:wrap}
.btn{display:inline-block;padding:7px 16px;font-family:'Courier New',monospace;font-size:.78em;letter-spacing:1px;text-transform:uppercase;border:1px solid;cursor:pointer;text-decoration:none;background:transparent;transition:background .15s,color .15s;white-space:nowrap}
.btn:disabled{opacity:.3;cursor:not-allowed}
.btn-start{color:#22dd66;border-color:#11aa44}.btn-start:hover:not(:disabled){background:#11aa44;color:#000}
.btn-stop{color:#ff2222;border-color:#cc1111}.btn-stop:hover:not(:disabled){background:#cc1111;color:#fff}
.btn-restart{color:#ffcc00;border-color:#ccaa00}.btn-restart:hover:not(:disabled){background:#ccaa00;color:#000}
.ctrl-note{font-size:.68em;color:var(--text-dim);letter-spacing:.5px;margin-top:8px}
.msg{margin-top:10px;font-size:.78em;min-height:16px;letter-spacing:.5px}
.msg.ok{color:#22dd66}.msg.err{color:#ff2222}.msg.info{color:#3399ff}

/* ── Broadcast ── */
.broadcast-row{display:flex;gap:8px;margin-top:4px}
.broadcast-row input{flex:1;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:7px 10px;font-size:.85em;font-family:inherit;outline:none}
.broadcast-row input:focus{border-color:var(--accent)}
.broadcast-row button{padding:7px 16px;background:transparent;border:1px solid var(--accent);color:var(--accent);font-family:inherit;font-size:.78em;letter-spacing:1px;text-transform:uppercase;cursor:pointer;transition:background .15s,color .15s;white-space:nowrap}
.broadcast-row button:hover:not(:disabled){background:var(--accent);color:#000}

/* ── Tables ── */
table{width:100%;border-collapse:collapse;font-size:.82em}
th{background:var(--bg-black);color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;padding:8px 12px;text-align:left;border-bottom:1px solid var(--accent-dim);font-weight:normal}
td{padding:8px 12px;border-bottom:1px solid var(--line-subtle);vertical-align:middle}
tr:last-child td{border-bottom:none}
.tag{display:inline-block;padding:2px 7px;font-size:.65em;letter-spacing:1px;text-transform:uppercase;border:1px solid}
.tag-guard{color:#ff6600;border-color:#3a2000}
.tag-inmate{color:#3399ff;border-color:#003366}
.refresh-note{font-size:.68em;color:var(--text-dim);letter-spacing:1px;margin-top:8px}
.empty{color:var(--text-dim);font-size:.8em;letter-spacing:1px;padding:12px 0}
pre{background:var(--bg-black);border:1px solid var(--accent-dim);padding:14px 16px;font-size:.78em;overflow-x:auto;color:var(--text-muted);white-space:pre-wrap;word-break:break-word;max-height:260px;overflow-y:auto}
`;

// ── Shared JS (used in both legacy single-room and standalone panels) ─────────

const SHARED_JS = `
function esc(s){return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function setMsg(id,cls,text){var el=document.getElementById(id);if(el){el.className='msg '+cls;el.textContent=text;}}
function fmtUptime(ms){
  if(ms<=0)return'';
  var s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60),d=Math.floor(h/24);
  if(d>0)return d+'d '+(h%24)+'h '+(m%60)+'m';
  if(h>0)return h+'h '+(m%60)+'m '+(s%60)+'s';
  if(m>0)return m+'m '+(s%60)+'s';return s+'s';
}
async function api(method,path,data){
  try{
    var opts={method:method,headers:{'Content-Type':'application/json'}};
    if(data)opts.body=JSON.stringify(data);
    var r=await fetch(path,opts);
    try{return await r.json();}catch{return null;}
  }catch{return null;}
}
function qs(p,roomId){return p+(p.includes('?')?'&':'?')+'room='+encodeURIComponent(roomId||'');}

function renderPlayers(chars,containerId,countId){
  var ct=document.getElementById(countId||'player-count');
  var body=document.getElementById(containerId||'players-body');
  if(!body)return;
  if(!chars||!chars.length){
    if(ct)ct.textContent='(0 players)';
    body.innerHTML='<div class="empty">No players currently in the room.</div>';
    return;
  }
  if(ct)ct.textContent='('+chars.length+' player'+(chars.length===1?'':'s')+')';
  var html='<table><thead><tr><th>Member #</th><th>Name</th><th>Role</th><th>Status</th></tr></thead><tbody>';
  for(var i=0;i<chars.length;i++){
    var c=chars[i];
    var mn=c.memberNumber||c.MemberNumber||'?';
    var name=c.Name||c.name||'#'+mn;
    var role=c.role||c.Role||'';
    var status=c.restrained?'<span style="color:#ff2222">Restrained</span>':(c.status||'');
    html+='<tr>';
    html+='<td style="color:var(--text-muted)">'+esc(mn)+'</td>';
    html+='<td>'+esc(name)+'</td>';
    html+='<td>';
    if(role==='Guard'||role==='Warden')html+='<span class="tag tag-guard">'+esc(role)+'</span>';
    else if(role)html+='<span class="tag tag-inmate">'+esc(role)+'</span>';
    html+='</td>';
    html+='<td>'+status+'</td>';
    html+='</tr>';
  }
  html+='</tbody></table>';
  body.innerHTML=html;
}

function renderGameInfo(s,panelId,titleId,bodyId){
  var panel=document.getElementById(panelId||'game-info-panel');
  var title=document.getElementById(titleId||'game-info-title');
  var body=document.getElementById(bodyId||'game-info-body');
  if(!panel)return;
  var g=s.gameStats;
  if(!g){panel.style.display='none';return;}
  var gt=s.gameType||'';
  if(gt==='combat'||gt==='dnd'){
    var sessions=g.sessions||g.combatSessions||[];
    if(!sessions.length&&!g.activeCombat){panel.style.display='none';return;}
    panel.style.display='';
    if(title)title.textContent='Active Combat Session';
    if(g.activeCombat){
      body.innerHTML='<pre>'+esc(JSON.stringify(g.activeCombat,null,2))+'</pre>';
    } else {
      var html='<table><thead><tr><th>Session ID</th><th>Players</th><th>Round</th><th>Status</th></tr></thead><tbody>';
      for(var i=0;i<sessions.length;i++){
        var sess=sessions[i];
        html+='<tr><td>'+esc(sess.id||'?')+'</td>';
        html+='<td>'+esc(sess.playerCount||(sess.players&&sess.players.length)||0)+'</td>';
        html+='<td>'+esc(sess.round||'—')+'</td>';
        html+='<td>'+esc(sess.status||'active')+'</td></tr>';
      }
      html+='</tbody></table>';
      body.innerHTML=html;
    }
    return;
  }
  if(gt==='petspa'){
    var guests=g.guests||g.currentGuests||[];
    if(!guests.length){panel.style.display='none';return;}
    panel.style.display='';
    if(title)title.textContent='Current Guests';
    var html='<table><thead><tr><th>Member #</th><th>Name</th><th>Service</th></tr></thead><tbody>';
    for(var i=0;i<guests.length;i++){
      var gu=guests[i];
      html+='<tr><td>'+esc(gu.memberNumber||gu.MemberNumber||'?')+'</td>';
      html+='<td>'+esc(gu.name||gu.Name||'?')+'</td>';
      html+='<td>'+esc(gu.service||'—')+'</td></tr>';
    }
    html+='</tbody></table>';
    body.innerHTML=html;
    return;
  }
  if(gt==='casino'){
    var stats=g.stats||{};
    if(!Object.keys(stats).length){panel.style.display='none';return;}
    panel.style.display='';
    if(title)title.textContent='Casino Stats';
    body.innerHTML='<pre>'+esc(JSON.stringify(stats,null,2))+'</pre>';
    return;
  }
  if(g&&Object.keys(g).length>1){
    panel.style.display='';
    if(title)title.textContent='Game State';
    body.innerHTML='<pre>'+esc(JSON.stringify(g,null,2))+'</pre>';
  } else {
    panel.style.display='none';
  }
}
`;

// ── Addon Games CSS theme (teal/navy — distinct from VoidPrison orange) ───────

const ADDON_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
:root{
  --accent:#00c8d4;--accent-bright:#00eaf7;--accent-dim:#003a42;
  --bg-dark:#070f1a;--bg-surface:#0c1926;--bg-black:#040b14;
  --border-dim:#0e2033;
  --bg-input:#0e1e2e;--line-subtle:#0d1f30;
  --text-main:#bcd4e4;--text-dim:#2a4455;--text-muted:#4a7088;
}
body{background:var(--bg-dark);color:var(--text-main);font-family:'Courier New',Courier,monospace;font-size:14px;min-height:100vh}

/* ── App shell ── */
.app-shell{display:flex;flex-direction:column;min-height:100vh}
.app-topbar{background:var(--bg-black);border-bottom:2px solid var(--accent-dim);padding:10px 20px;display:flex;align-items:center;gap:14px;flex-wrap:wrap}
.topbar-logo{font-size:1.5em}
.topbar-title{font-weight:900;color:var(--accent);letter-spacing:4px;text-transform:uppercase;font-size:1em}
.topbar-sub{font-size:.62em;color:var(--text-muted);letter-spacing:2px;text-transform:uppercase}
.topbar-right{display:flex;align-items:center;gap:10px;margin-left:auto}
.topbar-user{font-size:.72em;color:var(--text-muted);letter-spacing:1px}
.topbar-user strong{color:var(--accent)}
.app-body{display:flex;flex:1;overflow:hidden}

/* ── Sidebar ── */
.sidebar{width:248px;background:var(--bg-black);border-right:1px solid var(--accent-dim);display:flex;flex-direction:column;overflow-y:auto;flex-shrink:0}
.sidebar-title{font-size:.6em;letter-spacing:3px;text-transform:uppercase;color:var(--text-muted);padding:14px 16px 8px;border-bottom:1px solid var(--border-dim)}
.sidebar-item{display:flex;flex-direction:column;padding:10px 14px;border-bottom:1px solid var(--border-dim);cursor:pointer;transition:background .15s;text-decoration:none;color:inherit;border-left:3px solid transparent}
.sidebar-item:hover{background:#0b1928}
.sidebar-item.active{background:#0b1a28;border-left-color:var(--accent)}
.sidebar-item-name{font-size:.82em;font-weight:700;color:var(--text-main);letter-spacing:1px;display:flex;align-items:center;gap:6px}
.sidebar-item.active .sidebar-item-name{color:var(--accent)}
.sidebar-item-meta{font-size:.62em;color:var(--text-muted);letter-spacing:1px;margin-top:3px;display:flex;align-items:center;gap:6px}
.sidebar-dot{width:8px;height:8px;border-radius:50%;flex-shrink:0}
.sidebar-dot.on{background:#22dd66}.sidebar-dot.off{background:#ff4444}.sidebar-dot.chk{background:#ffcc00;animation:pulse 1s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
.sidebar-config-btn{display:flex;align-items:center;gap:8px;padding:10px 14px;font-size:.7em;letter-spacing:2px;text-transform:uppercase;color:var(--text-muted);cursor:pointer;border-top:1px solid var(--border-dim);transition:color .15s,background .15s;background:transparent;border-left:3px solid transparent;border-right:none;border-bottom:none;font-family:inherit;width:100%;text-align:left}
.sidebar-config-btn:hover,.sidebar-config-btn.active{color:var(--accent);background:#0b1928}
.sidebar-config-btn.active{border-left-color:var(--accent)}
.sidebar-footer{margin-top:auto;padding:12px 14px;border-top:1px solid var(--border-dim)}
.sidebar-footer a{color:var(--text-muted);font-size:.68em;letter-spacing:1px;text-decoration:none;display:block;padding:3px 0;transition:color .15s}
.sidebar-footer a:hover{color:var(--accent)}

/* ── Main content ── */
.main-content{flex:1;overflow-y:auto;padding:20px 24px;max-width:1200px;width:100%}
.room-detail{display:none}.room-detail.active{display:block}
.room-detail-title{font-size:1.05em;font-weight:900;color:var(--accent);letter-spacing:4px;text-transform:uppercase;margin-bottom:4px;display:flex;align-items:center;gap:8px}
.room-detail-sub{font-size:.68em;color:var(--text-muted);letter-spacing:2px;margin-bottom:20px}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:18px;align-items:start}
@media(max-width:800px){.grid2{grid-template-columns:1fr}.sidebar{display:none}.app-body{flex-direction:column}}

/* ── Panels ── */
.panel{border:1px solid var(--border-dim);background:var(--bg-surface);margin-bottom:18px}
.panel-hdr{background:var(--bg-black);border-bottom:1px solid var(--border-dim);padding:10px 18px;font-size:.72em;letter-spacing:3px;color:var(--accent);text-transform:uppercase;display:flex;align-items:center;gap:8px}
.panel-hdr-sub{font-size:.85em;color:var(--text-muted);letter-spacing:1px;text-transform:none;font-weight:normal;margin-left:auto}
.panel-body{padding:18px}

/* ── Status ── */
.status-row{display:flex;align-items:center;gap:14px;margin-bottom:6px}
.dot{width:12px;height:12px;border-radius:50%;flex-shrink:0}
.dot.on{background:#22dd66;box-shadow:0 0 8px #22dd66}.dot.off{background:#ff4444;box-shadow:0 0 8px #ff4444}.dot.chk{background:#ffcc00;animation:pulse 1s infinite}
.stxt{font-size:1.05em;font-weight:900;letter-spacing:3px}
.stxt.on{color:#22dd66}.stxt.off{color:#ff4444}.stxt.chk{color:#ffcc00}
.uptime{color:var(--text-dim);font-size:.75em;letter-spacing:1px;margin-bottom:14px}

/* ── Controls ── */
.ctrl-btns{display:flex;gap:10px;flex-wrap:wrap}
.btn{display:inline-block;padding:7px 16px;font-family:'Courier New',monospace;font-size:.78em;letter-spacing:1px;text-transform:uppercase;border:1px solid;cursor:pointer;background:transparent;transition:background .15s,color .15s;white-space:nowrap}
.btn:disabled{opacity:.3;cursor:not-allowed}
.btn-start{color:#22dd66;border-color:#11aa44}.btn-start:hover:not(:disabled){background:#11aa44;color:#000}
.btn-stop{color:#ff4444;border-color:#cc1111}.btn-stop:hover:not(:disabled){background:#cc1111;color:#fff}
.btn-restart{color:#ffcc00;border-color:#ccaa00}.btn-restart:hover:not(:disabled){background:#ccaa00;color:#000}
.btn-accent{color:var(--accent);border-color:var(--accent-dim)}.btn-accent:hover:not(:disabled){background:var(--accent-dim);color:var(--accent-bright)}
.ctrl-note{font-size:.68em;color:var(--text-dim);letter-spacing:.5px;margin-top:8px}
.msg{margin-top:10px;font-size:.78em;min-height:16px;letter-spacing:.5px}
.msg.ok{color:#22dd66}.msg.err{color:#ff4444}.msg.info{color:var(--accent)}

/* ── Inputs ── */
input[type=text],input[type=password],textarea,select{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);font-family:'Courier New',monospace;font-size:.88em;padding:8px 12px;width:100%;transition:border-color .15s;outline:none}
input[type=text]:focus,input[type=password]:focus,textarea:focus,select:focus{border-color:var(--accent)}
select option{background:var(--bg-black)}
textarea{resize:vertical}

/* ── Broadcast ── */
.broadcast-row{display:flex;gap:8px;margin-top:4px}
.broadcast-row input{flex:1}
.broadcast-row button{padding:7px 16px;background:transparent;border:1px solid var(--accent);color:var(--accent);font-family:inherit;font-size:.78em;letter-spacing:1px;text-transform:uppercase;cursor:pointer;transition:background .15s,color .15s;white-space:nowrap}
.broadcast-row button:hover:not(:disabled){background:var(--accent);color:#000}

/* ── Tables ── */
table{width:100%;border-collapse:collapse;font-size:.82em}
th{background:var(--bg-black);color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;padding:8px 12px;text-align:left;border-bottom:1px solid var(--border-dim);font-weight:normal}
td{padding:8px 12px;border-bottom:1px solid var(--line-subtle);vertical-align:middle}
tr:last-child td{border-bottom:none}
.badge{display:inline-block;padding:2px 8px;border:1px solid var(--accent-dim);color:var(--text-muted);font-size:.62em;letter-spacing:2px;text-transform:uppercase}
.empty{color:var(--text-dim);font-size:.8em;letter-spacing:1px;padding:12px 0}
pre{background:var(--bg-black);border:1px solid var(--border-dim);padding:14px 16px;font-size:.78em;overflow-x:auto;color:var(--text-muted);white-space:pre-wrap;word-break:break-word;max-height:260px;overflow-y:auto}
.refresh-note{font-size:.68em;color:var(--text-dim);letter-spacing:1px;margin-top:8px}

/* ── Scope bar ── */
.scope-bar{background:#071a14;border:1px solid #0a3020;padding:8px 14px;font-size:.72em;color:#44aa88;letter-spacing:1px;display:flex;align-items:center;gap:8px;margin-bottom:14px}
.scope-bar strong{color:#55cc99}

/* ── Hints ── */
.no-room-hint{color:var(--text-muted);font-size:.82em;letter-spacing:1px;padding:40px 0;text-align:center}

/* ── Nav buttons ── */
.nav-btn{display:inline-block;padding:5px 14px;border:1px solid var(--accent);color:var(--accent);font-size:.72em;letter-spacing:2px;text-transform:uppercase;text-decoration:none;cursor:pointer;background:transparent;font-family:inherit;transition:background .15s,color .15s}
.nav-btn:hover{background:var(--accent);color:#000}
.nav-btn-dim{border-color:var(--accent-dim);color:var(--text-muted)}
.nav-btn-dim:hover{border-color:var(--accent);color:var(--accent);background:transparent}

/* ── Modal ── */
.modal-overlay{position:fixed;inset:0;background:rgba(0,0,0,.8);display:none;align-items:center;justify-content:center;z-index:200}
.modal-overlay.open{display:flex}
.modal-box{background:var(--bg-surface);border:1px solid var(--accent-dim);width:100%;max-width:500px;max-height:90vh;overflow-y:auto}
.modal-hdr{background:var(--bg-black);border-bottom:1px solid var(--accent-dim);padding:14px 20px;display:flex;align-items:center;justify-content:space-between}
.modal-title{font-size:.8em;font-weight:900;color:var(--accent);letter-spacing:3px;text-transform:uppercase}
.modal-close{background:transparent;border:none;color:var(--text-muted);font-size:1.2em;cursor:pointer;line-height:1;font-family:inherit}
.modal-close:hover{color:var(--accent)}
.modal-body{padding:20px}
.form-row{display:flex;flex-direction:column;gap:4px;margin-bottom:14px}
.form-label{font-size:.65em;letter-spacing:2px;color:var(--accent);text-transform:uppercase}
.form-hint{font-size:.65em;color:var(--text-dim);letter-spacing:.5px;margin-top:2px}
.form-actions{display:flex;gap:10px;justify-content:flex-end;margin-top:18px;padding-top:14px;border-top:1px solid var(--border-dim)}
.btn-primary{background:var(--accent);color:#000;border:none;font-family:inherit;font-weight:900;font-size:.78em;letter-spacing:2px;text-transform:uppercase;padding:9px 20px;cursor:pointer;transition:background .15s}
.btn-primary:hover{background:var(--accent-bright)}
.btn-secondary{background:transparent;color:var(--text-muted);border:1px solid var(--border-dim);font-family:inherit;font-size:.78em;letter-spacing:1px;text-transform:uppercase;padding:9px 16px;cursor:pointer;transition:background .15s,color .15s}
.btn-secondary:hover{border-color:var(--accent);color:var(--accent)}

/* ── Login page ── */
.login-wrap{min-height:100vh;display:flex;align-items:center;justify-content:center;background-image:repeating-linear-gradient(0deg,transparent,transparent 39px,rgba(0,200,212,.03) 40px),repeating-linear-gradient(90deg,transparent,transparent 39px,rgba(0,200,212,.03) 40px)}
.login-box{width:100%;max-width:400px;background:var(--bg-surface);border:2px solid var(--accent-dim);padding:40px 36px}
.login-hdr{text-align:center;margin-bottom:28px;padding-bottom:24px;border-bottom:1px solid var(--accent-dim)}
.login-logo{font-size:2.6em;margin-bottom:8px}
.login-title{font-size:1.5em;font-weight:900;color:var(--accent);letter-spacing:6px;text-transform:uppercase}
.login-sub{font-size:.62em;letter-spacing:3px;color:var(--text-muted);margin-top:8px;text-transform:uppercase}
.form-group{display:flex;flex-direction:column;gap:5px;margin-bottom:18px}
label{font-size:.68em;letter-spacing:2px;color:var(--accent);text-transform:uppercase}
.btn-auth{background:var(--accent);color:#000;border:none;font-family:inherit;font-weight:900;font-size:.88em;letter-spacing:3px;text-transform:uppercase;padding:12px;cursor:pointer;width:100%;margin-top:8px;transition:background .15s}
.btn-auth:hover{background:var(--accent-bright)}
.auth-err{background:rgba(0,50,60,.3);border-left:3px solid var(--accent);color:var(--accent-bright);padding:10px 14px;font-size:.82em;letter-spacing:1px;margin-bottom:16px}
`;

// ── Standalone Addon Games panel (multi-room, for gameServer.ts) ─────────────

export function addonPanelHtml(username: string): string {
    return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Addon Games Admin</title>
<style>${ADDON_CSS}</style></head>
<body>

<div class="app-shell">
  <header class="app-topbar">
    <span class="topbar-logo">🎮</span>
    <span class="topbar-title">Addon Games</span>
    <span class="topbar-sub">Admin</span>
    <div class="topbar-right">
      <span class="topbar-user">OPERATOR: <strong>${escHtml(username)}</strong></span>
      <a class="nav-btn nav-btn-dim" style="font-size:.68em;padding:4px 12px" id="vop-back-link" href="#">⬅ VoidPrison Admin</a>
      <a class="nav-btn nav-btn-dim" style="font-size:.68em;padding:4px 12px" href="/logout">✕ Logout</a>
    </div>
  </header>

  <div class="app-body">
    <!-- Sidebar: room list -->
    <nav class="sidebar" id="app-sidebar">
      <div class="sidebar-title">Game Rooms</div>
      <div id="sidebar-rooms">
        <div style="padding:12px 16px;color:var(--text-dim);font-size:.72em">Loading…</div>
      </div>
      <button class="sidebar-config-btn" id="cfg-nav-btn" onclick="showConfig()">⚙ Room Config</button>
      <div class="sidebar-footer">
        <a href="#" id="vop-sidebar-link">⬅ VoidPrison Admin</a>
      </div>
    </nav>

    <!-- Main panel -->
    <div class="main-content">
      <div id="room-panels"></div>
      <div id="config-panel" style="display:none"></div>
      <div class="no-room-hint" id="no-room-hint">← Select a room from the sidebar to view its status and controls.</div>
    </div>
  </div>
</div>

<!-- Add / Edit room modal -->
<div class="modal-overlay" id="room-modal">
  <div class="modal-box">
    <div class="modal-hdr">
      <span id="modal-title" class="modal-title">Add Room</span>
      <button class="modal-close" onclick="closeModal()">✕</button>
    </div>
    <div class="modal-body">
      <div class="form-row">
        <label class="form-label">Room ID <span style="color:#ff4444">*</span></label>
        <input type="text" id="mf-id" placeholder="e.g. combat, casino, dnd…">
        <span class="form-hint">Unique stable identifier. Cannot be changed after creation.</span>
      </div>
      <div class="form-row">
        <label class="form-label">Room Name</label>
        <input type="text" id="mf-name" placeholder="Display name shown in the panel">
      </div>
      <div class="form-row">
        <label class="form-label">Game Type <span style="color:#ff4444">*</span></label>
        <select id="mf-game" onchange="onModalGameChange()">
          <option value="">— select —</option>
          <option value="combat">combat</option>
          <option value="casino">casino</option>
          <option value="dnd">dnd</option>
          <option value="dare">dare</option>
          <option value="petspa">petspa</option>
        </select>
      </div>
      <div class="form-row">
        <label class="form-label">BC Username <span style="color:#ff4444">*</span></label>
        <input type="text" id="mf-user" placeholder="Bondage Club account name">
      </div>
      <div class="form-row">
        <label class="form-label">Password <span id="mf-pass-req" style="color:#ff4444">*</span></label>
        <input type="password" id="mf-pass" placeholder="BC account password">
        <span class="form-hint" id="mf-pass-hint" style="display:none">Leave blank to keep the existing password.</span>
      </div>
      <div class="form-row">
        <label class="form-label">Environment</label>
        <select id="mf-env"><option value="live">live</option><option value="test">test</option></select>
      </div>
      <div class="form-row">
        <label class="form-label">Server URL</label>
        <input type="text" id="mf-server-url" placeholder="e.g. https://bcs-prod.bondageprojects.com/ (leave blank for default)">
        <span class="form-hint">Override the default BC server URL. Leave blank to use the built-in default for the selected environment.</span>
      </div>
      <div class="form-row">
        <label class="form-label">Map Code</label>
        <textarea id="mf-map" rows="2" placeholder="Optional LZ-base64 map code"></textarea>
        <span class="form-hint">Applied when the room starts. Leave blank for the default map.</span>
      </div>
      <!-- Casino-specific fields -->
      <div id="mf-casino-fields" style="display:none">
        <div style="background:#1a1200;border-left:3px solid #cc8800;padding:8px 12px;margin-bottom:10px;font-size:.72em;color:#ccaa55;letter-spacing:.5px">
          ⚠ Casino requires a MongoDB connection. Both fields below are required for the casino to start.
        </div>
        <div class="form-row">
          <label class="form-label">MongoDB URI <span style="color:#ff4444">*</span></label>
          <input type="text" id="mf-mongo-uri" placeholder="mongodb://user:pass@host:27017">
          <span class="form-hint">Connection string for the MongoDB instance.</span>
        </div>
        <div class="form-row">
          <label class="form-label">MongoDB Database <span style="color:#ff4444">*</span></label>
          <input type="text" id="mf-mongo-db" placeholder="casino">
          <span class="form-hint">Database name within the MongoDB instance.</span>
        </div>
      </div>
      <!-- Combat/DND-specific fields -->
      <div id="mf-combat-fields" style="display:none">
        <div class="form-row">
          <label class="form-label">Room Admin Member Numbers</label>
          <textarea id="mf-room-admins" rows="2" placeholder="e.g. 12345, 67890"></textarea>
          <span class="form-hint">Comma-separated BC member numbers to add as room admins when the room starts.</span>
        </div>
      </div>
      <div class="msg" id="modal-msg"></div>
      <div class="form-actions">
        <button class="btn-secondary" onclick="closeModal()">Cancel</button>
        <button class="btn-primary" onclick="submitRoomModal()">Save Room</button>
      </div>
    </div>
  </div>
</div>

<script>
${SHARED_JS}

var _rooms=[];
var _configRooms=[];
var _activeRoom=null;
var _activeView='room';
var _modalMode='add';
var _modalEditId='';

/* ── VoidPrison back link (derives host from current page, uses :8080) ── */
(function(){
  var vopUrl=window.location.protocol+'//'+window.location.hostname+':8080';
  var a1=document.getElementById('vop-back-link');
  var a2=document.getElementById('vop-sidebar-link');
  if(a1)a1.href=vopUrl;
  if(a2)a2.href=vopUrl;
})();

/* ── Game type icon ── */
function gameIcon(t){
  var icons={casino:'🎲',combat:'⚔️',dnd:'🎭',dare:'🎯',petspa:'🐾'};
  return icons[String(t).toLowerCase()]||'🎮';
}

/* ── Sidebar ── */
function sidebarDotCls(on){return on?'on':'off';}

function buildSidebar(){
  var ul=document.getElementById('sidebar-rooms');
  if(!ul)return;
  if(!_rooms.length){ul.innerHTML='<div style="padding:12px 16px;color:var(--text-dim);font-size:.72em">No addon rooms configured.</div>';return;}
  var html='';
  for(var i=0;i<_rooms.length;i++){
    var rm=_rooms[i];
    var active=_activeRoom===rm.id&&_activeView==='room';
    html+='<a class="sidebar-item'+(active?' active':'')+'" onclick="selectRoom(\\''+esc(rm.id)+'\\');return false" href="#">';
    html+='<span class="sidebar-item-name">'+gameIcon(rm.game)+' '+esc(rm.roomName||rm.id)+'</span>';
    html+='<span class="sidebar-item-meta"><span class="sidebar-dot chk" id="sdot-'+esc(rm.id)+'"></span><span id="stxt-side-'+esc(rm.id)+'">'+esc(rm.game||'?')+'</span></span>';
    html+='</a>';
  }
  ul.innerHTML=html;
  var cfgBtn=document.getElementById('cfg-nav-btn');
  if(cfgBtn)cfgBtn.className='sidebar-config-btn'+(_activeView==='config'?' active':'');
}

/* ── Room detail panel ── */
function buildRoomPanel(rm){
  var id=rm.id;
  var dn=rm.roomName||id;
  var mapCode=rm.mapCode||'';
  var gameNote='';
  if(rm.game==='casino'){
    gameNote='<div style="background:#1a1200;border-left:3px solid #cc8800;padding:10px 14px;font-size:.75em;color:#ccaa55;letter-spacing:.5px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">'+
      '<span>🎲 <strong>Casino</strong> requires MongoDB. If this room fails to start, configure the MongoDB URI and database via the edit button.</span>'+
      '<button class="btn btn-accent" style="font-size:.68em;padding:4px 12px" onclick="openEditRoomById('+JSON.stringify(id)+')">✎ Configure MongoDB</button>'+
    '</div>';
  } else if(rm.game==='petspa'){
    gameNote='<div style="background:#001a0e;border-left:3px solid #00aa55;padding:10px 14px;font-size:.75em;color:#44cc88;letter-spacing:.5px;margin-bottom:18px">'+
      '🐾 <strong>Pet Spa</strong> uses a prebuilt map managed by the bot. The Map Code field below is optional — fill it only if you want to override the built-in layout.'+
    '</div>';
  } else if(rm.game==='combat'||rm.game==='dnd'){
    gameNote='<div style="background:#00101a;border-left:3px solid #0066cc;padding:10px 14px;font-size:.75em;color:#4499dd;letter-spacing:.5px;margin-bottom:18px;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px">'+
      '<span>⚔️ <strong>Combat/DND</strong> — Room admin member numbers are set via <em>Room Admin Member Numbers</em> in the room config.</span>'+
      '<button class="btn btn-accent" style="font-size:.68em;padding:4px 12px" onclick="openEditRoomById('+JSON.stringify(id)+')">✎ Edit Room Admins</button>'+
    '</div>';
  }
  return '<div class="room-detail" id="rpanel-'+esc(id)+'">'+
    '<div class="room-detail-title">'+gameIcon(rm.game)+' '+esc(dn)+'</div>'+
    '<div class="room-detail-sub">'+esc(rm.game||'unknown')+' · id: '+esc(id)+'</div>'+
    '<div class="scope-bar">⚠ Controls affect <strong>'+esc(dn)+'</strong> only — other rooms are not affected.</div>'+
    gameNote+
    '<div class="grid2">'+
      '<div class="panel">'+
        '<div class="panel-hdr">Room Status<span class="panel-hdr-sub" id="smeta-'+esc(id)+'"></span></div>'+
        '<div class="panel-body">'+
          '<div class="status-row"><div class="dot chk" id="dot-'+esc(id)+'"></div><div class="stxt chk" id="st-'+esc(id)+'">CHECKING…</div></div>'+
          '<div class="uptime" id="uptime-'+esc(id)+'"></div>'+
          '<div style="background:#1a0000;border-left:3px solid #cc1111;padding:8px 12px;font-size:.75em;color:#ff6666;letter-spacing:.5px;margin-bottom:10px;display:none" id="errmsg-'+esc(id)+'"></div>'+
          '<div class="ctrl-btns">'+
            '<button class="btn btn-start" id="bs-'+esc(id)+'" onclick="ctl(\\''+esc(id)+'\\',\\'start\\')" disabled>▶ Start</button>'+
            '<button class="btn btn-stop" id="bq-'+esc(id)+'" onclick="ctl(\\''+esc(id)+'\\',\\'stop\\')" disabled>■ Stop</button>'+
            '<button class="btn btn-restart" id="br-'+esc(id)+'" onclick="ctl(\\''+esc(id)+'\\',\\'restart\\')" disabled>↺ Restart</button>'+
          '</div>'+
          '<div class="ctrl-note">These controls affect <strong>'+esc(dn)+'</strong> only.</div>'+
          '<div class="msg" id="cmsg-'+esc(id)+'"></div>'+
        '</div>'+
      '</div>'+
      '<div class="panel">'+
        '<div class="panel-hdr">Send Broadcast</div>'+
        '<div class="panel-body">'+
          '<div style="font-size:.75em;color:var(--text-muted);letter-spacing:1px;margin-bottom:8px">Sends a chat message to all players in <strong style="color:var(--text-main)">'+esc(dn)+'</strong></div>'+
          '<div class="broadcast-row">'+
            '<input type="text" id="bc-'+esc(id)+'" placeholder="Broadcast message…" onkeydown="if(event.key===\\'Enter\\')sendBroadcast(\\''+esc(id)+'\\')">'+
            '<button onclick="sendBroadcast(\\''+esc(id)+'\\')">Send</button>'+
          '</div>'+
          '<div class="msg" id="bc-msg-'+esc(id)+'"></div>'+
        '</div>'+
      '</div>'+
    '</div>'+
    '<div class="panel">'+
      '<div class="panel-hdr">Players Currently in Room<span class="panel-hdr-sub" id="pcount-'+esc(id)+'"></span></div>'+
      '<div class="panel-body" id="pbody-'+esc(id)+'"><div class="empty">Loading…</div></div>'+
    '</div>'+
    '<div class="panel" id="gip-'+esc(id)+'" style="display:none">'+
      '<div class="panel-hdr" id="git-'+esc(id)+'">Game Info</div>'+
      '<div class="panel-body" id="gib-'+esc(id)+'"></div>'+
    '</div>'+
    '<div class="panel">'+
      '<div class="panel-hdr">Map Code</div>'+
      '<div class="panel-body">'+
        '<div style="font-size:.72em;color:var(--text-muted);letter-spacing:1px;margin-bottom:8px">LZ-base64 map code applied when the room starts. Leave blank to use the default map.</div>'+
        '<textarea id="mc-'+esc(id)+'" rows="3" style="font-size:.72em;letter-spacing:.5px;margin-bottom:8px" placeholder="Paste map code here…">'+esc(mapCode)+'</textarea>'+
        '<div style="display:flex;gap:8px;align-items:center">'+
          '<button class="btn btn-accent" style="font-size:.72em;padding:5px 14px" onclick="saveMapCode('+JSON.stringify(id)+')">Save Map Code</button>'+
          '<div class="msg" id="mc-msg-'+esc(id)+'"></div>'+
        '</div>'+
      '</div>'+
    '</div>'+
    '<div class="panel">'+
      '<div class="panel-hdr">Recent Log — '+esc(dn)+'</div>'+
      '<div class="panel-body">'+
        '<pre id="log-'+esc(id)+'">Loading…</pre>'+
        '<div class="refresh-note">Auto-refreshes every 10 s · <a href="#" onclick="loadRoomData('+JSON.stringify(id)+');return false" style="color:var(--accent)">Refresh now</a></div>'+
      '</div>'+
    '</div>'+
  '</div>';
}

/* ── Config panel ── */
function buildConfigPanel(){
  var cp=document.getElementById('config-panel');
  if(!cp)return;
  cp.innerHTML=
    '<div class="room-detail-title">⚙ Room Config</div>'+
    '<div class="room-detail-sub" style="margin-bottom:20px">Manage addon game rooms. Config changes take effect after the next bot restart; Start/Stop work immediately when <code style="color:var(--accent)">health_port</code> is set.</div>'+
    '<div class="panel">'+
      '<div class="panel-hdr">Configured Rooms'+
        '<button class="btn btn-start" style="margin-left:auto;font-size:.68em;padding:4px 12px" onclick="openAddRoom()">+ Add Room</button>'+
      '</div>'+
      '<div class="panel-body">'+
        '<table>'+
          '<thead><tr>'+
            '<th>ID</th><th>Room Name</th><th>Game</th><th>User</th><th>Env</th><th>Status</th><th style="text-align:center">Actions</th>'+
          '</tr></thead>'+
          '<tbody id="cfg-rooms-body"><tr><td colspan="7" style="color:#555;padding:10px 8px">Loading…</td></tr></tbody>'+
        '</table>'+
        '<div class="msg" id="cfg-msg" style="margin-top:10px"></div>'+
      '</div>'+
    '</div>';
}

/* ── Navigation ── */
function selectRoom(roomId){
  _activeRoom=roomId;_activeView='room';
  document.getElementById('config-panel').style.display='none';
  document.getElementById('no-room-hint').style.display='none';
  document.querySelectorAll('.room-detail').forEach(function(p){p.classList.remove('active');});
  var p=document.getElementById('rpanel-'+roomId);if(p)p.classList.add('active');
  buildSidebar();loadRoomData(roomId);
}

function showConfig(){
  _activeView='config';
  document.getElementById('no-room-hint').style.display='none';
  document.querySelectorAll('.room-detail').forEach(function(p){p.classList.remove('active');});
  document.getElementById('config-panel').style.display='';
  buildSidebar();loadConfigRooms();
}

/* ── Status ── */
async function loadRoomStatus(roomId){
  var s=await api('GET','/api/status?room='+encodeURIComponent(roomId));
  var dot=document.getElementById('dot-'+roomId);
  var stxt=document.getElementById('st-'+roomId);
  var sdot=document.getElementById('sdot-'+roomId);
  var stxtSide=document.getElementById('stxt-side-'+roomId);
  if(!s){
    if(dot){dot.className='dot off';stxt.className='stxt off';stxt.textContent='ERROR';}
    if(sdot)sdot.className='sidebar-dot off';
    return;
  }
  var on=s.active||false;
  var isErr=s.serviceStatus==='error';
  if(dot){dot.className='dot '+(on?'on':isErr?'off':'off');stxt.className='stxt '+(on?'on':'off');stxt.textContent=on?'ONLINE':isErr?'ERROR':'OFFLINE';}
  if(sdot)sdot.className='sidebar-dot '+sidebarDotCls(on);
  if(stxtSide)stxtSide.textContent=s.serviceStatus||(_rooms.find(function(r){return r.id===roomId;})||{}).game||'?';
  var smeta=document.getElementById('smeta-'+roomId);if(smeta)smeta.textContent=s.serviceStatus||'';
  var bstart=document.getElementById('bs-'+roomId);var bstop=document.getElementById('bq-'+roomId);var brestart=document.getElementById('br-'+roomId);
  if(bstart)bstart.disabled=on||s.serviceStatus==='starting';
  if(bstop)bstop.disabled=!on&&s.serviceStatus!=='starting';
  if(brestart)brestart.disabled=!on&&s.serviceStatus!=='starting';
  var errBox=document.getElementById('errmsg-'+roomId);
  if(errBox){
    if(isErr&&s.lastError){errBox.style.display='';errBox.textContent='⚠ Start error: '+s.lastError;}
    else{errBox.style.display='none';errBox.textContent='';}
  }
  var g=s.gameStats;
  var uptime=document.getElementById('uptime-'+roomId);
  if(uptime)uptime.textContent=(g&&g.startedAt)?'Uptime: '+fmtUptime(Date.now()-g.startedAt):'';
  renderPlayers((g&&g.characters)||[],'pbody-'+roomId,'pcount-'+roomId);
  renderGameInfo(s,'gip-'+roomId,'git-'+roomId,'gib-'+roomId);
}

async function loadRoomLog(roomId){
  var s=await api('GET','/api/logs?room='+encodeURIComponent(roomId));
  var box=document.getElementById('log-'+roomId);
  if(box&&s&&s.logs){box.textContent=s.logs.join('\\n');box.scrollTop=box.scrollHeight;}
}

function loadRoomData(roomId){loadRoomStatus(roomId);loadRoomLog(roomId);}

async function loadSidebarDot(roomId){
  var s=await api('GET','/api/status?room='+encodeURIComponent(roomId));
  var sdot=document.getElementById('sdot-'+roomId);
  if(sdot)sdot.className='sidebar-dot '+sidebarDotCls(s&&s.active);
}

function pollAllRooms(){
  _rooms.forEach(function(rm){
    loadSidebarDot(rm.id);
    if(_activeRoom===rm.id&&_activeView==='room')loadRoomData(rm.id);
  });
}

/* ── Controls ── */
async function ctl(roomId,action){
  var msg=document.getElementById('cmsg-'+roomId);
  if(msg){msg.className='msg info';msg.textContent=action+' '+roomId+'…';}
  var r;
  if(action==='restart'){
    if(msg)msg.textContent='Stopping '+roomId+'…';
    var r1=await api('POST','/api/rooms/'+encodeURIComponent(roomId)+'/stop');
    if(!r1||!r1.ok){if(msg){msg.className='msg err';msg.textContent='Stop failed: '+((r1&&r1.error)||'Unknown error');}return;}
    if(msg)msg.textContent='Stopped. Starting '+roomId+'…';
    await new Promise(function(res){setTimeout(res,1500);});
    r=await api('POST','/api/rooms/'+encodeURIComponent(roomId)+'/start');
  } else {
    r=await api('POST','/api/rooms/'+encodeURIComponent(roomId)+'/'+action);
  }
  if(r&&r.ok){
    if(msg){msg.className='msg ok';msg.textContent=action==='start'||action==='restart'?roomId+' is starting — status will update automatically…':action.charAt(0).toUpperCase()+action.slice(1)+' complete for '+roomId;}
    setTimeout(function(){loadRoomData(roomId);},2000);
  } else {
    if(msg){
      msg.className='msg err';
      var errText=(r&&r.error)||(r&&!r.ok?'Room not found or already in a terminal state.':null)||'Could not reach the control server — check that the bot process is running.';
      msg.textContent=errText;
    }
  }
}

/* ── Broadcast ── */
async function sendBroadcast(roomId){
  var inp=document.getElementById('bc-'+roomId);
  var text=inp?inp.value.trim():'';
  if(!text){setMsg('bc-msg-'+roomId,'err','Enter a message first.');return;}
  var r=await api('POST','/api/bot/broadcast?room='+encodeURIComponent(roomId),{text:text});
  if(r&&r.ok){setMsg('bc-msg-'+roomId,'ok','Broadcast sent.');if(inp)inp.value='';}
  else setMsg('bc-msg-'+roomId,'err',(r&&r.error)||'Failed to send broadcast.');
}

/* ── Map code ── */
async function saveMapCode(roomId){
  var ta=document.getElementById('mc-'+roomId);
  if(!ta)return;
  var r=await api('PUT','/api/config/rooms/'+encodeURIComponent(roomId),{map_code:ta.value.trim()});
  setMsg('mc-msg-'+roomId,r&&r.ok?'ok':'err',r&&r.ok?'Saved. Restart room to apply.':(r&&r.error)||'Failed to save.');
}

/* ── Config: rooms table ── */
async function loadConfigRooms(){
  var r=await api('GET','/api/config/rooms');
  var tbody=document.getElementById('cfg-rooms-body');
  if(!tbody)return;
  if(!r||!r.rooms||!r.rooms.length){
    tbody.innerHTML='<tr><td colspan="7" style="color:#555;padding:10px 8px">No rooms configured.</td></tr>';
    _configRooms=[];return;
  }
  _configRooms=r.rooms;
  var statusMap={};
  var sd=await api('GET','/api/rooms/status');
  if(sd&&sd.status)statusMap=sd.status;
  var html='';
  for(var i=0;i<r.rooms.length;i++){
    var rm=r.rooms[i];
    var rtStatus=statusMap[rm.id]||'unknown';
    var sc=rtStatus==='running'?'#22dd66':rtStatus==='error'?'#ff4444':'#555';
    html+='<tr>'+
      '<td style="color:var(--accent);font-weight:700">'+gameIcon(rm.game)+' '+esc(rm.id)+'</td>'+
      '<td>'+esc(rm.roomName||'—')+'</td>'+
      '<td><span class="badge">'+esc(rm.game||'—')+'</span></td>'+
      '<td style="color:var(--text-muted)">'+esc(rm.user||'—')+'</td>'+
      '<td style="color:var(--text-muted)">'+esc(rm.env||'—')+'</td>'+
      '<td style="color:'+sc+'">'+esc(rtStatus)+'</td>'+
      '<td style="text-align:center;white-space:nowrap">'+
        '<button class="btn btn-start" style="font-size:.6em;padding:3px 8px;margin:0 2px" onclick="cfgStart(\\''+esc(rm.id)+'\\')">▶</button>'+
        '<button class="btn btn-stop" style="font-size:.6em;padding:3px 8px;margin:0 2px" onclick="cfgStop(\\''+esc(rm.id)+'\\')">■</button>'+
        '<button class="btn btn-accent" style="font-size:.6em;padding:3px 8px;margin:0 2px" onclick="openEditRoomById(\\''+esc(rm.id)+'\\')">✎</button>'+
        '<button class="btn" style="font-size:.6em;padding:3px 8px;margin:0 2px;color:#555;border-color:#333" onclick="cfgDelete(\\''+esc(rm.id)+'\\')">✕</button>'+
      '</td>'+
    '</tr>';
  }
  tbody.innerHTML=html;
}

async function cfgStart(id){var r=await api('POST','/api/rooms/'+encodeURIComponent(id)+'/start');setMsg('cfg-msg',r&&r.ok?'ok':'err',r&&r.ok?id+' starting…':(r&&r.error)||'Failed');setTimeout(loadConfigRooms,1500);}
async function cfgStop(id){var r=await api('POST','/api/rooms/'+encodeURIComponent(id)+'/stop');setMsg('cfg-msg',r&&r.ok?'ok':'err',r&&r.ok?id+' stopped.':(r&&r.error)||'Failed');setTimeout(loadConfigRooms,800);}
async function cfgDelete(id){
  if(!confirm('Remove room "'+id+'" from config? The bot must be restarted for this to take effect.'))return;
  var r=await api('DELETE','/api/config/rooms/'+encodeURIComponent(id));
  setMsg('cfg-msg',r&&r.ok?'ok':'err',r&&r.ok?'Room "'+id+'" removed.':(r&&r.error)||'Failed');
  await loadRooms();await loadConfigRooms();
}

/* ── Add / Edit room modal ── */
function onModalGameChange(){
  var g=document.getElementById('mf-game').value;
  var casino=document.getElementById('mf-casino-fields');
  var combat=document.getElementById('mf-combat-fields');
  if(casino)casino.style.display=(g==='casino')?'':'none';
  if(combat)combat.style.display=(g==='combat'||g==='dnd')?'':'none';
}

function _resetModalGameFields(){
  document.getElementById('mf-mongo-uri').value='';
  document.getElementById('mf-mongo-db').value='';
  document.getElementById('mf-room-admins').value='';
  onModalGameChange();
}

function openAddRoom(){
  _modalMode='add';_modalEditId='';
  document.getElementById('modal-title').textContent='Add Room';
  document.getElementById('mf-id').disabled=false;document.getElementById('mf-id').value='';
  document.getElementById('mf-name').value='';document.getElementById('mf-game').value='';
  document.getElementById('mf-user').value='';document.getElementById('mf-pass').value='';
  document.getElementById('mf-env').value='live';document.getElementById('mf-server-url').value='';
  document.getElementById('mf-map').value='';
  document.getElementById('mf-pass-req').style.display='';
  document.getElementById('mf-pass-hint').style.display='none';
  document.getElementById('modal-msg').className='msg';document.getElementById('modal-msg').textContent='';
  _resetModalGameFields();
  document.getElementById('room-modal').classList.add('open');
}

function openEditRoomById(id){
  var rm=(_configRooms||[]).find(function(r){return r.id===id;});
  if(!rm){alert('Room not found in config — try refreshing.');return;}
  _modalMode='edit';_modalEditId=id;
  document.getElementById('modal-title').textContent='Edit Room: '+id;
  document.getElementById('mf-id').disabled=true;document.getElementById('mf-id').value=id;
  document.getElementById('mf-name').value=rm.roomName||'';
  document.getElementById('mf-game').value=rm.game||'';
  document.getElementById('mf-user').value=rm.user||'';
  document.getElementById('mf-pass').value='';
  document.getElementById('mf-env').value=rm.env||'live';
  document.getElementById('mf-server-url').value=rm.serverUrl||'';
  document.getElementById('mf-map').value=rm.mapCode||'';
  document.getElementById('mf-mongo-uri').value=rm.mongoUri||'';
  document.getElementById('mf-mongo-db').value=rm.mongoDb||'';
  document.getElementById('mf-room-admins').value=rm.roomAdmins||'';
  document.getElementById('mf-pass-req').style.display='none';
  document.getElementById('mf-pass-hint').style.display='';
  document.getElementById('modal-msg').className='msg';document.getElementById('modal-msg').textContent='';
  onModalGameChange();
  document.getElementById('room-modal').classList.add('open');
}

function closeModal(){document.getElementById('room-modal').classList.remove('open');}

async function submitRoomModal(){
  var id=document.getElementById('mf-id').value.trim();
  var roomName=document.getElementById('mf-name').value.trim();
  var game=document.getElementById('mf-game').value.trim();
  var user=document.getElementById('mf-user').value.trim();
  var pass=document.getElementById('mf-pass').value.trim();
  var env=document.getElementById('mf-env').value;
  var serverUrl=document.getElementById('mf-server-url').value.trim();
  var mapCode=document.getElementById('mf-map').value.trim();
  var mongoUri=document.getElementById('mf-mongo-uri').value.trim();
  var mongoDb=document.getElementById('mf-mongo-db').value.trim();
  var roomAdmins=document.getElementById('mf-room-admins').value.trim();
  var msgEl=document.getElementById('modal-msg');
  msgEl.className='msg';msgEl.textContent='';
  if(game==='casino'&&_modalMode==='add'&&(!mongoUri||!mongoDb)){msgEl.className='msg err';msgEl.textContent='Casino requires MongoDB URI and Database name.';return;}
  if(_modalMode==='add'){
    if(!id||!game||!user||!pass){msgEl.className='msg err';msgEl.textContent='Room ID, Game, Username and Password are required.';return;}
    var r=await api('POST','/api/config/rooms',{id,roomName:roomName||id,game,user,password:pass,env,server_url:serverUrl,map_code:mapCode,mongo_uri:mongoUri,mongo_db:mongoDb,room_admins:roomAdmins});
    if(r&&r.ok){closeModal();await loadRooms();await loadConfigRooms();setMsg('cfg-msg','ok','Room "'+id+'" added. Restart the bot to activate it.');}
    else{msgEl.className='msg err';msgEl.textContent=(r&&r.error)||'Failed to add room.';}
  } else {
    var body={roomName:roomName,game:game,user:user,env:env,server_url:serverUrl,map_code:mapCode,mongo_uri:mongoUri,mongo_db:mongoDb,room_admins:roomAdmins};
    if(pass)body.password=pass;
    var r=await api('PUT','/api/config/rooms/'+encodeURIComponent(_modalEditId),body);
    if(r&&r.ok){closeModal();await loadRooms();await loadConfigRooms();setMsg('cfg-msg','ok','Room "'+_modalEditId+'" updated.');}
    else{msgEl.className='msg err';msgEl.textContent=(r&&r.error)||'Failed to update room.';}
  }
}

// Close modal on overlay click
document.getElementById('room-modal').addEventListener('click',function(e){if(e.target===this)closeModal();});

/* ── Init ── */
async function loadRooms(){
  var r=await api('GET','/api/rooms');
  if(!r||!Array.isArray(r.rooms))return;
  _rooms=r.rooms.filter(function(rm){return rm.game&&rm.game!=='voidprison';});
  buildSidebar();
  var container=document.getElementById('room-panels');
  if(container)container.innerHTML=_rooms.map(buildRoomPanel).join('');
  buildConfigPanel();
  if(_rooms.length&&!_activeRoom){selectRoom(_rooms[0].id);}
  else if(_activeRoom){selectRoom(_activeRoom);}
}

loadRooms();
setInterval(pollAllRooms,10000);
</script>
</body></html>`;
}

// ── Addon Games login page ──────────────────────────────────────────────────

export const ADDON_LOGIN_HTML = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Addon Games — Login</title>
<style>${ADDON_CSS}</style></head>
<body class="login-wrap">
<div class="login-box">
  <div class="login-hdr">
    <div class="login-logo">🎮</div>
    <div class="login-title">Addon Games</div>
    <div class="login-sub">Admin Portal</div>
  </div>
  {{ERROR}}
  <form method="POST" action="/login" autocomplete="off">
    <div class="form-group"><label>Password</label><input type="password" name="password" required autofocus placeholder="&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;"></div>
    <button type="submit" class="btn-auth">Log In</button>
  </form>
</div>
</body></html>`;

// ── Legacy single-room panel (unchanged, served at /game-admin/?room=<id>) ──

export function gamePanelHtml(
    username: string,
    isViewer: boolean,
    roomId: string,
    roomName: string,
    gameType: string,
): string {
    const isViewerJs = isViewer ? "true" : "false";
    const displayName = roomName || roomId;
    return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escAttr(displayName)} — Room Admin</title>
<style>
${SHARED_CSS}
/* ── Layout ── */
.scope-bar{background:#111800;border-bottom:1px solid #2a3000;padding:8px 24px;font-size:.72em;color:#88aa44;letter-spacing:1px;display:flex;align-items:center;gap:8px}
.scope-bar strong{color:#aad044}
.wrap{padding:20px 24px;max-width:1200px;margin:0 auto}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:18px;align-items:start}
@media(max-width:800px){.grid2{grid-template-columns:1fr}}
</style>
</head>
<body>

<!-- ── Header ── -->
<header>
  <div class="hdr-brand">
    <div class="hdr-logo">🎮</div>
    <div>
      <div class="hdr-room">${escHtml(displayName)}</div>
      <div class="hdr-meta">
        <span class="badge">${escHtml(gameType)}</span>
        <span class="hdr-sub">room id: ${escHtml(roomId)}</span>
        <span class="hdr-sub">· signed in as ${escHtml(username)}</span>
      </div>
    </div>
  </div>
  <div class="hdr-nav">
    <a class="nav-btn nav-btn-dim" href="/">⬅ VoidPrison Admin</a>
    <a class="nav-btn nav-btn-dim" href="/logout">Logout</a>
  </div>
</header>

<!-- ── Scope reminder ── -->
<div class="scope-bar">
  ⚠ This page controls only the <strong>${escHtml(displayName)}</strong> room.
  Start / Stop / Restart affect <strong>this room's bot only</strong> — the VoidPrison bot is not affected.
</div>

<div class="wrap">

  <div class="grid2">

    <!-- Status + Controls -->
    <div class="panel">
      <div class="panel-hdr">
        Room Status
        <span class="panel-hdr-sub" id="smeta"></span>
      </div>
      <div class="panel-body">
        <div class="status-row">
          <div class="dot chk" id="dot"></div>
          <div class="stxt chk" id="stxt">CHECKING…</div>
        </div>
        <div class="uptime" id="uptime"></div>
        ${!isViewer ? `
        <div class="ctrl-btns">
          <button class="btn btn-start" id="b-start" onclick="ctl('start')" disabled>▶ Start room</button>
          <button class="btn btn-stop"  id="b-stop"  onclick="ctl('stop')"  disabled>■ Stop room</button>
          <button class="btn btn-restart" id="b-restart" onclick="ctl('restart')" disabled>↺ Restart room</button>
        </div>
        <div class="ctrl-note">These controls affect <strong>${escHtml(displayName)}</strong> only.</div>
        <div class="msg" id="cmsg"></div>
        ` : `<div class="msg info" style="margin-top:10px">Read-only access — controls disabled.</div>`}
      </div>
    </div>

    <!-- Broadcast -->
    <div class="panel">
      <div class="panel-hdr">Send Broadcast</div>
      <div class="panel-body">
        <div style="font-size:.75em;color:var(--text-muted);letter-spacing:1px;margin-bottom:8px">
          Sends a chat message to everyone currently in <strong style="color:var(--text-main)">${escHtml(displayName)}</strong>
        </div>
        <div class="broadcast-row">
          <input type="text" id="bc-input" placeholder="Enter broadcast message…"
            onkeydown="if(event.key==='Enter')sendBroadcast()" ${isViewer ? "disabled" : ""}>
          <button onclick="sendBroadcast()" ${isViewer ? "disabled" : ""}>Send</button>
        </div>
        <div class="msg" id="bc-msg"></div>
      </div>
    </div>
  </div>

  <!-- Players in room -->
  <div class="panel">
    <div class="panel-hdr">
      Players Currently in Room
      <span class="panel-hdr-sub" id="player-count"></span>
    </div>
    <div class="panel-body" id="players-body">
      <div class="empty">Loading…</div>
    </div>
  </div>

  <!-- Game-specific info -->
  <div class="panel" id="game-info-panel" style="display:none">
    <div class="panel-hdr" id="game-info-title">Game Info</div>
    <div class="panel-body" id="game-info-body"></div>
  </div>

  <!-- Log -->
  <div class="panel">
    <div class="panel-hdr">Recent Log — ${escHtml(displayName)}</div>
    <div class="panel-body">
      <pre id="log-box">Loading…</pre>
      <div class="refresh-note">
        Auto-refreshes every 10 s ·
        <a href="#" onclick="loadAll();return false" style="color:var(--accent)">Refresh now</a>
      </div>
    </div>
  </div>

</div><!-- /wrap -->

<script>
${SHARED_JS}
var ROOM_ID=${JSON.stringify(roomId)};
var IS_VIEWER=${isViewerJs};

async function loadStatus(){
  var s=await api('GET',qs('/api/status',ROOM_ID));
  var dot=document.getElementById('dot');
  var stxt=document.getElementById('stxt');
  if(!s){
    dot.className='dot off';stxt.className='stxt off';stxt.textContent='ERROR';return;
  }
  var on=s.active||false;
  dot.className='dot '+(on?'on':'off');
  stxt.className='stxt '+(on?'on':'off');
  stxt.textContent=on?'ONLINE':'OFFLINE';
  var smeta=document.getElementById('smeta');
  if(smeta)smeta.textContent=s.serviceStatus||'';
  var bstart=document.getElementById('b-start');
  var bstop=document.getElementById('b-stop');
  var brestart=document.getElementById('b-restart');
  if(bstart)bstart.disabled=on;
  if(bstop)bstop.disabled=!on;
  if(brestart)brestart.disabled=!on;
  var g=s.gameStats;
  var uptime=document.getElementById('uptime');
  if(uptime)uptime.textContent=(g&&g.startedAt)?'Uptime: '+fmtUptime(Date.now()-g.startedAt):'';
  renderPlayers((g&&g.characters)||[]);
  renderGameInfo(s);
}

async function loadLog(){
  var s=await api('GET',qs('/api/logs',ROOM_ID));
  var box=document.getElementById('log-box');
  if(s&&s.logs){box.textContent=s.logs.join('\\n');box.scrollTop=box.scrollHeight;}
}

async function ctl(action){
  var msg=document.getElementById('cmsg');
  msg.className='msg info';
  msg.textContent=action+' '+${JSON.stringify(displayName)}+'…';
  var r;
  if(action==='restart'){
    msg.textContent='Stopping '+${JSON.stringify(displayName)}+'…';
    var r1=await api('POST','/api/rooms/'+encodeURIComponent(ROOM_ID)+'/stop');
    if(!r1||!r1.ok){
      msg.className='msg err';
      msg.textContent='Stop failed: '+((r1&&r1.error)||'Unknown error');
      return;
    }
    msg.textContent='Stopped. Starting '+${JSON.stringify(displayName)}+'…';
    await new Promise(function(res){setTimeout(res,1500);});
    r=await api('POST','/api/rooms/'+encodeURIComponent(ROOM_ID)+'/start');
  } else {
    r=await api('POST','/api/rooms/'+encodeURIComponent(ROOM_ID)+'/'+action);
  }
  if(r&&r.ok){
    msg.className='msg ok';
    if(action==='start'||action==='restart'){
      msg.textContent=${JSON.stringify(displayName)}+' is starting — status will update automatically…';
    } else {
      msg.textContent=action.charAt(0).toUpperCase()+action.slice(1)+' complete for '+${JSON.stringify(displayName)};
    }
    setTimeout(loadAll,2000);
  } else {
    msg.className='msg err';
    var errText=r&&r.error;
    if(!errText&&r&&!r.ok) errText='Room not found or already in a terminal state — check room ID in config.';
    if(!errText) errText='Could not reach the control server — check that the bot process is running.';
    msg.textContent=errText;
  }
}

async function sendBroadcast(){
  var inp=document.getElementById('bc-input');
  var text=inp.value.trim();
  if(!text){setMsg('bc-msg','err','Enter a message first.');return;}
  var r=await api('POST',qs('/api/bot/broadcast',ROOM_ID),{text});
  if(r&&r.ok){setMsg('bc-msg','ok','Broadcast sent to '+${JSON.stringify(displayName)}+'.');inp.value='';}
  else setMsg('bc-msg','err',(r&&r.error)||'Failed to send broadcast.');
}

function loadAll(){loadStatus();loadLog();}
loadAll();
setInterval(loadAll,10000);
</script>
</body></html>`;
}

