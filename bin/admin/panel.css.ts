export function panelCss(): string {
    return `*{box-sizing:border-box;margin:0;padding:0}
:root{
  --accent:#ff6600;--accent-dim:#3a2000;
  --bg-dark:#0d0d0d;--bg-surface:#181818;--bg-black:#000;
  --border-main:#ff6600;--border-dim:#3a2000;
  --bg-input:#212121;--line-subtle:#212121;
  --text-main:#ddd8d0;--text-dim:#555;--text-muted:#777;
  --hover-soft:rgba(255,102,0,.03);
  --overlay-strong:rgba(0,0,0,.75);--overlay-soft:rgba(0,0,0,.65);
  --status-ok:#22dd66;--status-danger:#ff2222;--status-warn:#ffcc00;
}
body{background:var(--bg-dark);color:var(--text-main);font-family:'Courier New',Courier,monospace;font-size:14px}

/* Sticky wrapper: header + stats bar + tab nav stay locked at top */
.sticky-header-group{position:sticky;top:0;z-index:100}

/* Header */
.site-header{background:var(--bg-black);border-bottom:2px solid var(--accent-dim);padding:10px 20px;display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.header-brand{display:flex;align-items:center;gap:14px}
.header-logo{font-size:1.8em;filter:sepia(1) hue-rotate(10deg) saturate(3)}
.header-title{font-size:1.2em;font-weight:900;color:var(--accent);letter-spacing:4px;line-height:1}
.header-sub{font-size:.62em;color:var(--text-muted);letter-spacing:2px;margin-top:2px}
.header-nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.header-warden{font-size:.75em;color:var(--text-muted);letter-spacing:1px;margin-right:6px}
.header-search{display:flex;align-items:center;gap:6px;min-width:260px;flex:1}
.header-search input{width:100%;max-width:420px;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:7px 10px;font-size:.8em;outline:none;font-family:inherit}
.header-search input:focus{border-color:var(--accent)}
.status-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid var(--accent-dim);font-size:.68em;letter-spacing:1px;text-transform:uppercase;color:var(--text-muted)}
.status-pill-dot{width:8px;height:8px;border-radius:50%;background:#ffcc00;box-shadow:0 0 6px #ffcc00}
.status-pill.online .status-pill-dot{background:#22dd66;box-shadow:0 0 6px #22dd66}
.status-pill.offline .status-pill-dot{background:#ff2222;box-shadow:0 0 6px #ff2222}
.alert-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border:1px solid #cc1111;color:#ff6666;font-size:.68em;letter-spacing:1px;text-transform:uppercase}
.nav-btn{display:inline-block;padding:5px 14px;border:1px solid var(--accent);color:var(--accent);font-size:.75em;letter-spacing:2px;text-transform:uppercase;text-decoration:none;transition:background .15s,color .15s;font-family:inherit}
.nav-btn:hover{background:var(--accent);color:#000}
.nav-btn-dim{border-color:var(--accent-dim);color:var(--text-muted)}
.nav-btn-dim:hover{background:var(--bg-input);color:var(--text-main);border-color:var(--accent-dim)}

/* Layout */
.wrap{padding:20px 24px;max-width:1400px;margin:0 auto}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:18px;margin-bottom:18px;align-items:start}
@media(max-width:900px){.grid2{grid-template-columns:1fr}}

/* Sections */
.admin-section{border:1px solid var(--accent-dim);background:var(--bg-surface);margin-bottom:18px}
.section-title{background:var(--bg-black);border-bottom:1px solid var(--accent-dim);padding:10px 18px;font-size:.78em;letter-spacing:3px;color:var(--accent);text-transform:uppercase;display:flex;align-items:center;justify-content:space-between;cursor:pointer;user-select:none}
.section-title-btn{background:transparent;color:var(--text-muted);border:1px solid var(--accent-dim);padding:3px 10px;cursor:pointer;font-size:.7em;letter-spacing:1px;font-family:inherit;text-transform:uppercase;transition:border-color .15s,color .15s}
.section-title-btn:hover{border-color:var(--accent);color:var(--accent)}
.section-body{padding:18px}
.collapse-arrow{color:var(--text-dim);font-size:.75em;margin-right:8px;flex-shrink:0;transition:transform .15s}
.admin-section.collapsed .collapse-arrow{transform:rotate(-90deg)}
.admin-section.collapsed > *:not(.section-title){display:none!important}

/* Status */
.status-row{display:flex;align-items:center;gap:14px}
.dot{width:12px;height:12px;border-radius:50%;flex-shrink:0}
.dot.on{background:#22dd66;box-shadow:0 0 8px #22dd66}
.dot.off{background:#ff2222;box-shadow:0 0 8px #ff2222}
.dot.chk{background:#ffcc00;animation:pulse 1s infinite}
@keyframes pulse{0%,100%{opacity:1}50%{opacity:.4}}
.stxt{font-size:1.2rem;font-weight:900;letter-spacing:3px}
.stxt.on{color:#22dd66}.stxt.off{color:#ff2222}.stxt.chk{color:#ffcc00}
.smeta{color:var(--text-muted);font-size:.72em;margin-left:auto;letter-spacing:1px}
.uptime{color:var(--text-dim);font-size:.75em;margin-top:8px;letter-spacing:1px}

/* Stats */
.metrics-wrap{background:var(--bg-black);border-bottom:1px solid var(--accent-dim)}
.metrics-toggle{width:100%;text-align:left;background:transparent;border:none;color:var(--text-muted);padding:6px 20px;font-family:inherit;font-size:.68em;letter-spacing:2px;text-transform:uppercase;cursor:pointer}
.metrics-toggle:hover{color:var(--accent)}
.stats-bar{display:none;background:var(--bg-black);border-top:1px solid var(--line-subtle);overflow-x:auto}
.stats-bar.open{display:flex}
.stat-block{flex:1;padding:14px 20px;text-align:center;border-right:1px solid var(--accent-dim);min-width:100px}
.stat-block:last-child{border-right:none}
.stat-num{font-size:2em;font-weight:900;color:var(--text-main);line-height:1}
.stat-label{font-size:.62em;color:var(--text-muted);letter-spacing:2px;margin-top:4px;text-transform:uppercase}
.stat-orange .stat-num{color:var(--accent)}
.stat-green  .stat-num{color:#22dd66}
.stat-red    .stat-num{color:#ff2222}
.stat-yellow .stat-num{color:#ffcc00}

/* Buttons */
.btn{display:inline-block;padding:6px 14px;font-family:'Courier New',monospace;font-size:.78em;letter-spacing:1px;text-transform:uppercase;border:1px solid;cursor:pointer;text-decoration:none;text-align:center;transition:background .15s,color .15s;white-space:nowrap;background:transparent}
.btn:disabled{opacity:.3;cursor:not-allowed}
.btn-sm{padding:4px 10px;font-size:.72em}
.btn-primary{color:var(--accent);border-color:var(--accent)}.btn-primary:hover:not(:disabled){background:var(--accent);color:#000}
.btn-start{color:#22dd66;border-color:#11aa44}.btn-start:hover:not(:disabled){background:#11aa44;color:#000}
.btn-stop{color:#ff2222;border-color:#cc1111}.btn-stop:hover:not(:disabled){background:#cc1111;color:#fff}
.btn-restart{color:#ffcc00;border-color:#ccaa00}.btn-restart:hover:not(:disabled){background:#ccaa00;color:#000}
.btn-danger{color:#ff2222;border-color:#cc1111}.btn-danger:hover:not(:disabled){background:#cc1111;color:#fff}
.ctrl-btns{display:flex;gap:10px;flex-wrap:wrap}

/* Messages */
.msg{margin-top:10px;font-size:.78em;min-height:16px;letter-spacing:.5px}
.msg.ok{color:#22dd66}.msg.err{color:#ff2222}.msg.info{color:#3399ff}

/* Tables */
table{width:100%;border-collapse:collapse;font-size:.82em}
th{background:var(--bg-black);color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;padding:10px 14px;text-align:left;border-bottom:1px solid var(--accent-dim);font-weight:normal}
td{padding:10px 14px;border-bottom:1px solid var(--line-subtle);vertical-align:middle}
tr:last-child td{border-bottom:none}
tr:hover td{background:var(--hover-soft)}
.td-code{color:var(--accent);letter-spacing:1px;font-size:.88em;white-space:nowrap}
/* Responsive table wrapper — prevents tables overflowing on small screens */
.table-scroll{overflow-x:auto;-webkit-overflow-scrolling:touch;width:100%}
.table-scroll table{min-width:520px}

/* Table search */
.tbl-search{width:100%;background:var(--bg-surface);border:none;border-bottom:1px solid var(--accent-dim);color:var(--text-main);padding:8px 14px;font-size:.8em;outline:none;font-family:inherit;transition:background .15s}
.tbl-search:focus{background:var(--bg-input);border-bottom-color:var(--accent)}

/* Badges */
.badge{display:inline-block;padding:2px 9px;font-size:.68em;letter-spacing:2px;border:1px solid;text-transform:uppercase}
.badge-ok{color:#22dd66;border-color:#11aa44}
.badge-warn{color:#ffcc00;border-color:#ccaa00}
.badge-danger{color:#ff2222;border-color:#cc1111}
.badge-neutral{color:var(--text-muted);border-color:var(--accent-dim)}
.badge-bronze{color:#cd7f32;border-color:#8b5a1f}
.badge-silver{color:#c0c0c0;border-color:#888}
.badge-gold{color:#ffd700;border-color:#b8960c}

/* Countdown */
.countdown{font-weight:900;font-variant-numeric:tabular-nums;letter-spacing:1px}
.countdown.red{color:#ff2222}.countdown.yellow{color:#ffcc00}.countdown.green{color:#22dd66}

/* Allowlist input */
.al-input-row{display:flex;gap:8px;margin-bottom:14px}
.al-input-row input{flex:1;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:8px 12px;font-size:.88em;outline:none;font-family:inherit;transition:border-color .15s}
.al-input-row input:focus{border-color:var(--accent)}
.al-table{max-height:240px;overflow-y:auto}

/* Settings */
.srow2{display:flex;align-items:center;gap:12px;margin-bottom:10px}
.srow2 label{color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;flex:1;min-width:160px}
.srow2 input{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:6px 10px;font-size:.9em;outline:none;font-family:inherit;width:80px;text-align:right;transition:border-color .15s}
.srow2 input:focus{border-color:var(--accent)}
.unit{color:var(--text-dim);font-size:.72em;width:50px}

/* Outfit textarea */
.outfit-label{color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:5px;margin-top:14px}
.outfit-input{width:100%;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:8px 10px;font-size:.72em;outline:none;font-family:'Courier New',monospace;resize:vertical;min-height:52px;transition:border-color .15s;word-break:break-all}
.outfit-input:focus{border-color:var(--accent)}

/* Log box */
.logbox{background:var(--bg-black);border:1px solid var(--accent-dim);padding:12px;font-family:'Courier New',monospace;font-size:.72em;color:var(--text-muted);max-height:380px;overflow-y:auto;white-space:pre-wrap;word-break:break-all;line-height:1.5}

/* Empty state */
.empty{color:var(--text-dim);text-align:center;padding:20px;font-size:.75em;letter-spacing:2px;text-transform:uppercase}

/* Scrollbar */
::-webkit-scrollbar{width:6px;height:6px}
::-webkit-scrollbar-track{background:var(--bg-dark)}
::-webkit-scrollbar-thumb{background:var(--accent-dim);border-radius:0}
::-webkit-scrollbar-thumb:hover{background:var(--accent)}

/* Player profile modal */
.modal-overlay{position:fixed;inset:0;background:var(--overlay-strong);z-index:200;display:none}
.modal-overlay.open{display:flex;align-items:stretch;justify-content:flex-end}
.modal-panel{background:var(--bg-surface);border-left:3px solid var(--accent);width:min(520px,100vw);overflow-y:auto;padding:24px;display:flex;flex-direction:column;gap:12px}
.modal-close{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:4px 14px;cursor:pointer;font-family:inherit;font-size:.78em;letter-spacing:1px;align-self:flex-end;transition:border-color .15s,color .15s}
.modal-close:hover{border-color:var(--accent);color:var(--accent)}
.profile-row{display:flex;gap:10px;align-items:baseline;font-size:.82em;border-bottom:1px solid var(--line-subtle);padding-bottom:6px}
.profile-label{color:var(--text-muted);letter-spacing:1px;font-size:.68em;text-transform:uppercase;min-width:130px;flex-shrink:0}

/* Tier editor */
.tier-row{display:flex;gap:8px;align-items:center;margin-bottom:6px}
.tier-row input[type=number]{width:70px;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:5px 8px;font-family:inherit;font-size:.88em;outline:none;text-align:right}
.tier-row select{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:5px 8px;font-family:inherit;font-size:.88em;outline:none;cursor:pointer;appearance:none;min-width:90px}

/* Announcement / filter editor */
.editor-row{display:flex;gap:6px;align-items:flex-start;margin-bottom:8px;padding:8px;border:1px solid var(--accent-dim);background:var(--bg-dark)}
.editor-row textarea,.editor-row input[type=text]{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:5px 8px;font-family:'Courier New',monospace;font-size:.78em;outline:none;flex:1;resize:vertical}
.editor-row input[type=number]{width:64px;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:5px 8px;font-family:inherit;font-size:.78em;outline:none;text-align:right}
.editor-row select{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--accent);padding:5px 8px;font-family:inherit;font-size:.78em;outline:none;cursor:pointer;appearance:none;min-width:80px}

/* Global search */
.global-search-bar{background:var(--bg-black);border-bottom:2px solid var(--accent-dim);padding:8px 24px;display:flex;align-items:center;gap:10px}
.global-search-bar input{flex:1;max-width:520px;background:var(--bg-surface);border:1px solid var(--accent-dim);color:var(--text-main);padding:7px 14px;font-size:.82em;outline:none;font-family:inherit;transition:border-color .15s}
.global-search-bar input:focus{border-color:var(--accent)}
.global-search-bar label{color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;white-space:nowrap}
.global-search-bar .gs-clear{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:4px 10px;font-family:inherit;font-size:.72em;cursor:pointer;letter-spacing:1px;transition:border-color .15s,color .15s}
.global-search-bar .gs-clear:hover{border-color:var(--accent);color:var(--accent)}

/* Batch checkboxes */
input[type=checkbox]{accent-color:var(--accent);width:14px;height:14px;cursor:pointer;vertical-align:middle}

/* Bulk action toolbar */
.bulk-toolbar{display:none;padding:8px 14px;background:var(--bg-black);border-top:1px solid var(--accent-dim);align-items:center;gap:8px;flex-wrap:wrap}
.bulk-toolbar.visible{display:flex}
.bulk-toolbar-label{color:var(--text-muted);font-size:.68em;letter-spacing:1px;text-transform:uppercase;margin-right:4px}

/* Event log advanced filters */
.evt-filters{display:flex;gap:8px;padding:8px 14px;background:var(--bg-dark);border-bottom:1px solid var(--accent-dim);flex-wrap:wrap;align-items:center}
.evt-filters select,.evt-filters input{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:5px 10px;font-size:.78em;outline:none;font-family:inherit;transition:border-color .15s}
.evt-filters select:focus,.evt-filters input:focus{border-color:var(--accent)}
.evt-filters input[type=number]{width:110px}
.evt-filters input[type=datetime-local]{color:var(--text-main)}
.evt-filters label{color:var(--text-muted);font-size:.65em;letter-spacing:1px;text-transform:uppercase;white-space:nowrap}

/* ── Tab navigation ── */
.admin-tabs{background:var(--bg-black);border-top:1px solid var(--line-subtle);border-bottom:2px solid var(--accent-dim);display:flex;align-items:stretch;overflow-x:auto}
.tab-btn{background:transparent;border:none;border-right:1px solid var(--accent-dim);color:var(--text-muted);font-family:'Courier New',Courier,monospace;font-size:.72em;letter-spacing:2px;text-transform:uppercase;padding:12px 20px;cursor:pointer;white-space:nowrap;transition:background .15s,color .15s;border-bottom:3px solid transparent;position:relative;top:2px;flex-shrink:0}
.tab-btn:hover{color:var(--accent);background:rgba(255,102,0,.06)}
.tab-btn.active{color:var(--accent);border-bottom-color:var(--accent);background:rgba(255,102,0,.08)}
.tab-hamburger{display:none;background:transparent;border:none;color:var(--accent);font-size:1.4em;padding:10px 18px;cursor:pointer;flex-shrink:0}
.tab-dropdown{display:none;background:var(--bg-surface);border-top:1px solid var(--accent-dim);position:relative;z-index:200}
.mobile-switchers{display:none;padding:8px 16px;background:var(--bg-surface);border-top:1px solid var(--accent-dim);gap:8px}
.mobile-switchers select{flex:1;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:8px 10px;font-family:inherit;font-size:.78em}

/* Tab panes */
.tab-pane{display:none}
.tab-pane.active{display:block}

/* ── Sub-tabs (pill switcher) ── */
.subtab-nav{display:flex;gap:4px;margin-bottom:18px;flex-wrap:wrap}
.subtab-btn{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);font-family:'Courier New',Courier,monospace;font-size:.68em;letter-spacing:2px;text-transform:uppercase;padding:6px 18px;cursor:pointer;transition:background .15s,color .15s,border-color .15s}
.subtab-btn:hover{border-color:var(--accent);color:var(--accent)}
.subtab-btn.active{background:rgba(255,102,0,.15);border-color:var(--accent);color:var(--accent)}
.subtab-btn.dirty{border-color:#ffcc00;color:#ffcc00}
.subtab-btn.dirty::after{content:' •';color:#ffcc00}
.subtab-pane{display:none}
.subtab-pane.active{display:block}
.section-savebar{position:sticky;bottom:0;z-index:15;padding:8px 18px;background:var(--bg-surface);border-top:1px solid var(--accent-dim);display:flex;justify-content:flex-end;gap:8px}
.subtab-intro{margin-bottom:18px;padding:14px 16px;border:1px solid var(--accent-dim);background:var(--bg-black)}
.subtab-intro-title{color:var(--accent);font-size:.76em;letter-spacing:2px;text-transform:uppercase;margin-bottom:6px}
.subtab-intro-copy{color:var(--text-muted);font-size:.78em;line-height:1.6;max-width:860px}

/* ── Dashboard / workspace layouts ── */
.dashboard-grid{display:grid;grid-template-columns:minmax(0,1.7fr) minmax(320px,1fr);grid-template-areas:"enforce ops" "queue ops" "feed ops";gap:18px;align-items:start}
#dashboard-enforce{grid-area:enforce}
#dashboard-queue{grid-area:queue}
#dashboard-feed{grid-area:feed}
#dashboard-ops{grid-area:ops}
.ops-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:14px}
.ops-block{border:1px solid var(--accent-dim);background:var(--bg-dark);padding:14px}
/* Live feed filter pills */
.live-feed-pill.active{background:rgba(255,102,0,.15)!important;border-color:var(--accent)!important;color:var(--accent)!important}
.live-feed-pill:hover{border-color:var(--accent)!important;color:var(--accent)!important}
/* Sticky ops bar */
#sticky-ops-bar{position:sticky;top:0;z-index:50;background:var(--bg-black);border-bottom:1px solid var(--accent-dim);padding:5px 16px;display:flex;align-items:center;gap:12px;flex-wrap:wrap}
#sticky-ops-bar .sob-dot{width:8px;height:8px;border-radius:50%;background:#ffcc00;flex-shrink:0}
#sticky-ops-bar .sob-dot.on{background:#22dd66;box-shadow:0 0 4px #22dd66}
#sticky-ops-bar .sob-dot.off{background:#ff2222;box-shadow:0 0 4px #ff2222}
#sticky-ops-bar .sob-status{font-size:.72em;font-weight:700;letter-spacing:1px;color:#ffcc00}
#sticky-ops-bar .sob-status.on{color:#22dd66}
#sticky-ops-bar .sob-status.off{color:#ff2222}
#sticky-ops-bar .sob-uptime{font-size:.65em;color:#555;letter-spacing:1px}
#sticky-ops-bar .sob-sep{color:#3a2000;margin:0 2px}
/* System tab 3-col grid responsive */
@media(max-width:900px){.grid3{grid-template-columns:repeat(2,1fr)!important}}
@media(max-width:600px){.grid3{grid-template-columns:1fr!important}}
.ops-block.wide{grid-column:1/-1}
.ops-label{color:var(--text-muted);font-size:.62em;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px}
.players-layout{display:grid;grid-template-columns:280px minmax(0,1fr);grid-template-areas:"sidebar main";gap:18px;align-items:start}
.players-layout>.players-sidebar{grid-area:sidebar}
.players-layout>.players-main{grid-area:main}
.players-sidebar{position:sticky;top:154px;display:flex;flex-direction:column;gap:18px}
.minimap-shell{display:flex;flex-direction:column;gap:12px}
.minimap-scroll{overflow:auto;padding-bottom:2px}
.minimap-stage{position:relative;display:inline-block;border:1px solid var(--accent-dim);background:var(--bg-black);box-shadow:inset 0 0 0 1px rgba(255,255,255,.04)}
.minimap-grid{display:grid}
.minimap-cell{width:12px;height:12px}
.minimap-cell.floor{background:#161616}
.minimap-cell.wall{background:#050505}
.minimap-cell.door{background:#6f4a20}
.minimap-cell.locked-bronze{background:#8f5c2a}
.minimap-cell.locked-silver{background:#7f8897}
.minimap-cell.locked-gold{background:#b08a20}
.minimap-cell.key-bronze{background:#8f5c2a;box-shadow:inset 0 0 0 1px rgba(255,210,140,.35)}
.minimap-cell.key-silver{background:#4e5866;box-shadow:inset 0 0 0 1px rgba(220,230,255,.35)}
.minimap-cell.key-gold{background:#765e16;box-shadow:inset 0 0 0 1px rgba(255,229,130,.35)}
.minimap-markers{position:absolute;inset:0;z-index:2}
.minimap-marker{position:absolute;display:flex;align-items:center;justify-content:center;width:12px;height:12px;padding:0;border-radius:50%;transform:translate(-50%,-50%);border:2px solid rgba(255,255,255,.92);box-shadow:0 0 0 1px rgba(0,0,0,.55),0 0 10px rgba(0,0,0,.55);cursor:pointer;appearance:none;font-size:7px;font-weight:900;line-height:1;text-transform:uppercase;z-index:3}
.minimap-marker.detained{background:#ff4d4d}
.minimap-marker.enforced{background:#ff9b2f}
.minimap-marker.trusted{background:#bcc6d9}
.minimap-marker.compliant{background:#3bd17d}
.minimap-marker.exempt{background:#7c7c7c}
.minimap-marker.detained,.minimap-marker.enforced,.minimap-marker.exempt{color:#111}
.minimap-marker.trusted,.minimap-marker.compliant{color:#000}
.minimap-marker:hover,.minimap-marker:focus{transform:translate(-50%,-50%) scale(1.18);outline:none;z-index:5}
.minimap-meta{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--text-muted);font-size:.68em;letter-spacing:1px;text-transform:uppercase}
.minimap-legend{display:flex;flex-wrap:wrap;gap:8px 12px;color:var(--text-muted);font-size:.68em}
.minimap-legend-item{display:inline-flex;align-items:center;gap:6px}
.minimap-legend-swatch{width:10px;height:10px;border:1px solid rgba(255,255,255,.14)}
.minimap-legend-swatch.round{border-radius:50%}
.minimap-note{padding:8px 10px;border:1px solid var(--accent-dim);background:var(--bg-dark);color:var(--text-muted);font-size:.72em;line-height:1.5}
.minimap-player-list{display:flex;flex-direction:column;gap:6px;max-height:180px;overflow:auto}
.minimap-player-item{display:flex;align-items:center;justify-content:space-between;gap:10px;width:100%;padding:7px 9px;border:1px solid var(--accent-dim);background:var(--bg-dark);color:var(--text-main);font-family:inherit;font-size:.76em;text-align:left;cursor:pointer}
.minimap-player-item:hover{border-color:var(--accent);background:rgba(255,102,0,.06)}
.minimap-player-main{display:flex;align-items:center;gap:8px;min-width:0}
.minimap-player-dot{width:12px;height:12px;border-radius:50%;border:2px solid rgba(255,255,255,.92);flex-shrink:0}
.minimap-player-dot.detained{background:#ff4d4d}
.minimap-player-dot.enforced{background:#ff9b2f}
.minimap-player-dot.trusted{background:#bcc6d9}
.minimap-player-dot.compliant{background:#3bd17d}
.minimap-player-dot.exempt{background:#7c7c7c}
.minimap-player-text{display:flex;flex-direction:column;gap:2px;min-width:0}
.minimap-player-name{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.minimap-player-sub{color:var(--text-muted);font-size:.9em}
.minimap-player-coords{color:var(--accent);font-size:.72em;letter-spacing:1px;white-space:nowrap}

/* ── Full-screen Map tab ── */
.map-lg-controls{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 0 12px}
.map-lg-controls label{display:flex;align-items:center;gap:6px;font-size:.78em;color:var(--text-muted);cursor:pointer}
.map-lg-controls input[type=checkbox]{cursor:pointer;accent-color:var(--accent)}
.map-lg-timestamp{font-size:.7em;color:#555;margin-left:auto}
.map-lg-container{overflow:auto;-webkit-overflow-scrolling:touch;background:#080808;border:1px solid var(--accent-dim);border-radius:4px;max-height:calc(100vh - 220px)}
.map-lg-stage{position:relative;display:inline-block}
.map-lg-grid{display:grid}
.map-cell-lg{width:32px;height:32px}
.map-cell-lg.floor{background:#161616}
.map-cell-lg.wall{background:#050505}
.map-cell-lg.door{background:#6f4a20}
.map-cell-lg.locked-bronze{background:#8f5c2a}
.map-cell-lg.locked-silver{background:#7f8897}
.map-cell-lg.locked-gold{background:#b08a20}
.map-cell-lg.key-bronze{background:#8f5c2a;box-shadow:inset 0 0 0 2px rgba(255,210,140,.35)}
.map-cell-lg.key-silver{background:#4e5866;box-shadow:inset 0 0 0 2px rgba(220,230,255,.35)}
.map-cell-lg.key-gold{background:#765e16;box-shadow:inset 0 0 0 2px rgba(255,229,130,.35)}
.map-lg-markers{position:absolute;inset:0;z-index:2;pointer-events:none}
.map-lg-zones{position:absolute;inset:0;z-index:1;pointer-events:none}
.map-lg-marker{position:absolute;display:flex;align-items:center;justify-content:center;width:22px;height:22px;padding:0;border-radius:50%;transform:translate(-50%,-50%);border:2px solid rgba(255,255,255,.9);box-shadow:0 0 0 1px rgba(0,0,0,.6),0 0 12px rgba(0,0,0,.6);cursor:pointer;pointer-events:all;appearance:none;font-size:9px;font-weight:900;line-height:1;text-transform:uppercase;z-index:3;background:#555;transition:transform .1s}
.map-lg-marker:hover{transform:translate(-50%,-50%) scale(1.25);outline:none;z-index:5}
.map-lg-marker.detained{background:#ff4d4d}
.map-lg-marker.enforced{background:#ff9b2f}
.map-lg-marker.trusted{background:#bcc6d9}
.map-lg-marker.compliant{background:#3bd17d}
.map-lg-marker.exempt{background:#7c7c7c}
.map-lg-marker.detained,.map-lg-marker.enforced,.map-lg-marker.exempt{color:#111}
.map-lg-marker.trusted,.map-lg-marker.compliant{color:#000}
.map-zone-overlay{position:absolute;border:2px solid rgba(100,180,255,.55);background:rgba(100,180,255,.07);border-radius:2px;cursor:pointer;transition:background .12s,border-color .12s}
.map-zone-overlay:hover{background:rgba(100,180,255,.18);border-color:rgba(100,180,255,.9)}
.map-zone-overlay.violation{border-color:rgba(255,80,80,.8);background:rgba(255,80,80,.12)}
.map-zone-overlay.violation:hover{background:rgba(255,80,80,.22)}
.map-zone-label{position:absolute;font-size:9px;color:rgba(140,200,255,.85);white-space:nowrap;pointer-events:none;padding:1px 3px;background:rgba(0,0,0,.5);border-radius:2px;line-height:1.3;top:3px;left:3px}
.map-zone-overlay.violation .map-zone-label{color:rgba(255,160,160,.9)}
/* Map zoom controls */
.map-zoom-btn{background:rgba(255,102,0,.1);border:1px solid var(--accent-dim);color:var(--accent);width:26px;height:26px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer;font-size:1.1em;font-family:inherit;font-weight:900;flex-shrink:0;transition:background .12s,border-color .12s}
.map-zoom-btn:hover{background:rgba(255,102,0,.22);border-color:var(--accent)}
.map-zoom-level{font-size:.7em;color:#777;letter-spacing:1px;min-width:28px;text-align:center}
/* Coordinate HUD */
.map-coord-hud{font-size:.68em;color:var(--accent);letter-spacing:1px;font-family:'Courier New',monospace;background:rgba(0,0,0,.7);padding:2px 8px;border:1px solid var(--accent-dim);border-radius:2px;min-width:70px;text-align:center;pointer-events:none;flex-shrink:0}
/* Draw-zone mode */
.map-draw-btn{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:4px 10px;cursor:pointer;font-family:inherit;font-size:.7em;letter-spacing:1px;text-transform:uppercase;transition:background .12s,border-color .12s,color .12s;white-space:nowrap}
.map-draw-btn:hover{border-color:var(--accent);color:var(--accent)}
.map-draw-btn.active{background:rgba(255,102,0,.18);border-color:var(--accent);color:var(--accent)}
.map-draw-rubber{position:absolute;border:2px dashed rgba(255,200,0,.85);background:rgba(255,200,0,.07);pointer-events:none;border-radius:1px;z-index:10}
/* Draw zone confirm popup */
.map-draw-popup{position:absolute;z-index:20;background:#181818;border:2px solid var(--accent);padding:12px 14px;border-radius:4px;min-width:200px;box-shadow:0 4px 24px rgba(0,0,0,.7)}
.map-draw-popup label{display:block;font-size:.65em;color:#777;letter-spacing:2px;text-transform:uppercase;margin-bottom:4px}
.map-draw-popup input{width:100%;background:#212121;border:1px solid #3a2000;color:var(--text-main);padding:5px 8px;font-family:inherit;font-size:.82em;outline:none;margin-bottom:8px}
.map-draw-popup input:focus{border-color:var(--accent)}
/* Player quick-action popup */
.map-player-popup{position:fixed;z-index:999;background:#181818;border:2px solid var(--accent);padding:12px 14px;border-radius:4px;min-width:210px;max-width:270px;box-shadow:0 4px 24px rgba(0,0,0,.75);pointer-events:all}
.map-player-popup-name{font-size:.88em;font-weight:900;color:var(--text-main);margin-bottom:2px}
.map-player-popup-status{font-size:.68em;letter-spacing:1px;text-transform:uppercase;margin-bottom:6px}
.map-player-popup-row{display:flex;justify-content:space-between;font-size:.68em;color:#777;margin-bottom:2px}
.map-player-popup-row span{color:var(--text-muted)}
.map-player-popup-actions{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;border-top:1px solid #3a2000;padding-top:8px}
.map-player-popup-actions .btn{font-size:.65em;padding:3px 8px}
/* Zone info panel */
.map-zone-panel{position:fixed;z-index:998;background:#181818;border:2px solid rgba(100,180,255,.6);padding:14px 16px;border-radius:4px;min-width:230px;max-width:300px;box-shadow:0 4px 24px rgba(0,0,0,.75)}
.map-zone-panel-title{font-size:.85em;font-weight:900;color:rgba(140,200,255,.9);margin-bottom:6px}
.map-zone-panel-row{font-size:.7em;color:#777;margin-bottom:3px}
.map-zone-panel-row span{color:var(--text-muted)}
.map-zone-panel-inmates{margin-top:8px;font-size:.7em}
.map-zone-panel-inmate{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:3px 0;border-bottom:1px solid #2a1800}
.map-zone-panel-inmate:last-child{border-bottom:none}
.map-zone-panel-inside{color:#3bd17d}
.map-zone-panel-outside{color:#ff4d4d}
/* Status filter pills for map */
.map-status-pills{display:flex;gap:5px;flex-wrap:wrap;align-items:center}
.map-status-pill{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 9px;font-family:inherit;font-size:.65em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .12s,color .12s,border-color .12s;white-space:nowrap}
.map-status-pill:hover{border-color:var(--accent);color:var(--accent)}
.map-status-pill.active{border-color:var(--accent);background:rgba(255,102,0,.15);color:var(--accent)}
.map-status-pill.detained.active{border-color:#ff4d4d;background:rgba(255,77,77,.15);color:#ff4d4d}
.map-status-pill.enforced.active{border-color:#ff9b2f;background:rgba(255,155,47,.15);color:#ff9b2f}
.map-status-pill.trusted.active{border-color:#bcc6d9;background:rgba(188,198,217,.12);color:#bcc6d9}
.map-status-pill.compliant.active{border-color:#3bd17d;background:rgba(59,209,125,.12);color:#3bd17d}
.map-status-pill.exempt.active{border-color:#7c7c7c;background:rgba(124,124,124,.12);color:#aaa}
/* Map ruler / grid overlay */
.map-lg-ruler{position:absolute;inset:0;z-index:0;pointer-events:none}
/* Auto-refresh rate selector */
.map-refresh-ctl{display:flex;align-items:center;gap:6px;font-size:.7em;color:#777}
.map-refresh-ctl select{background:#212121;border:1px solid #3a2000;color:#ff6600;padding:2px 6px;font-family:inherit;font-size:.9em;outline:none}
/* Warden leaderboard */
.warden-lb-table{width:100%;border-collapse:collapse;font-size:.78em}
.warden-lb-table th{color:#555;font-size:.68em;letter-spacing:2px;text-transform:uppercase;padding:4px 8px;border-bottom:1px solid #2a1800;text-align:left}
.warden-lb-table td{padding:5px 8px;border-bottom:1px solid #1a1200;color:var(--text-muted)}
.warden-lb-table tr:last-child td{border-bottom:none}
.warden-lb-bar{display:inline-block;height:8px;background:var(--accent);border-radius:2px;vertical-align:middle;margin-left:6px;min-width:2px}
/* Watch reason field */
.wl-reason-input{flex:2;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit}
.wl-reason-input:focus{border-color:var(--accent)}

/* ── Commands tab ── */
.cmd-search-bar{display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
.cmd-search-bar input{flex:1;min-width:180px;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:8px 12px;font-family:inherit;font-size:.84em;outline:none;transition:border-color .15s}
.cmd-search-bar input:focus{border-color:var(--accent)}
.cmd-search-bar select{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:8px 10px;font-family:inherit;font-size:.84em}
.cmd-copy-btn{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:7px 14px;cursor:pointer;font-family:inherit;font-size:.72em;letter-spacing:1px;text-transform:uppercase;transition:border-color .15s,color .15s;white-space:nowrap}
.cmd-copy-btn:hover{border-color:var(--accent);color:var(--accent)}
.cmd-category{margin-bottom:20px}
.cmd-category-title{color:var(--accent);font-size:.7em;letter-spacing:3px;text-transform:uppercase;font-weight:900;border-bottom:1px solid var(--accent-dim);padding-bottom:6px;margin-bottom:10px}
.cmd-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:8px}
.cmd-card{background:var(--bg-surface);border:1px solid var(--accent-dim);padding:11px 14px;display:flex;flex-direction:column;gap:4px}
.cmd-card-command{color:var(--accent);font-family:'Courier New',monospace;font-size:.85em;font-weight:700}
.cmd-card-args{color:#aaa;font-family:'Courier New',monospace;font-size:.8em;margin-left:4px}
.cmd-card-desc{color:var(--text-muted);font-size:.75em;line-height:1.4}
.cmd-card-role{display:inline-block;font-size:.6em;letter-spacing:1.5px;text-transform:uppercase;padding:1px 6px;border-radius:8px;margin-top:2px;align-self:flex-start}
.cmd-card-role.player{background:rgba(59,209,125,.12);color:#3bd17d;border:1px solid rgba(59,209,125,.3)}
.cmd-card-role.admin{background:rgba(255,102,0,.1);color:#ff6600;border:1px solid rgba(255,102,0,.25)}
.config-layout{display:grid;grid-template-columns:minmax(0,1fr);gap:18px}
.config-nav-shell{display:flex;flex-direction:column;gap:12px}
.config-content-shell{min-width:0}
.config-layout-copy{padding:12px 14px;border:1px solid var(--accent-dim);background:var(--bg-surface);color:var(--text-muted);font-size:.72em;line-height:1.6}
.filter-list{display:flex;flex-direction:column;gap:8px;font-size:.75em;color:#aaa}
.filter-list label{display:flex;align-items:center;gap:8px;cursor:pointer}
body.density-compact{font-size:13px}
body.density-compact .wrap{padding:16px 20px}
body.density-compact .admin-section{margin-bottom:14px}
body.density-compact .section-body{padding:14px}
body.density-compact .tab-btn{padding:10px 16px}
body.density-compact .site-header{padding:8px 16px}
@media(min-width:769px){
  body.layout-focus .dashboard-grid{grid-template-columns:minmax(280px,1fr) minmax(0,1.2fr);grid-template-areas:"ops enforce" "queue feed"}
  body.layout-focus .players-layout{grid-template-columns:minmax(0,1.45fr) 260px;grid-template-areas:"main sidebar"}
  body.layout-focus .players-sidebar{top:138px}
  body.layout-focus .subtab-intro{display:none}
  body.layout-operations .dashboard-grid{grid-template-columns:repeat(3,minmax(0,1fr));grid-template-areas:"ops ops ops" "enforce queue feed"}
  body.layout-operations .players-layout{grid-template-columns:minmax(0,1fr);grid-template-areas:"sidebar" "main"}
  body.layout-operations .players-sidebar{position:static;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:18px}
  body.layout-operations .config-layout{grid-template-columns:240px minmax(0,1fr);align-items:start}
  body.layout-operations .config-nav-shell{position:sticky;top:154px}
  body.layout-operations .subtab-nav{flex-direction:column}
  body.layout-operations .subtab-btn{text-align:left}
}

/* ── Quick-Actions drawer ── */
.qa-trigger{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);font-family:'Courier New',Courier,monospace;font-size:.7em;letter-spacing:1px;padding:5px 12px;cursor:pointer;transition:border-color .15s,color .15s;white-space:nowrap}
.qa-trigger:hover{border-color:var(--accent);color:var(--accent)}
.qa-backdrop{position:fixed;inset:0;background:var(--overlay-soft);z-index:290;display:none}
.qa-backdrop.open{display:block}
.qa-drawer{position:fixed;top:0;right:-320px;width:300px;height:100vh;background:var(--bg-surface);border-left:2px solid var(--accent);z-index:300;transition:right .25s ease;overflow-y:auto;padding:20px 18px;display:flex;flex-direction:column;gap:14px}
.qa-drawer.open{right:0}
.qa-header{display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--accent-dim);padding-bottom:10px}
.qa-title{color:var(--accent);font-size:.78em;letter-spacing:3px;text-transform:uppercase;font-weight:900}
.qa-close{background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:3px 10px;cursor:pointer;font-family:inherit;font-size:.72em;transition:border-color .15s,color .15s}
.qa-close:hover{border-color:var(--accent);color:var(--accent)}
.qa-section-label{color:var(--text-muted);font-size:.62em;letter-spacing:2px;text-transform:uppercase;margin-bottom:5px}
.qa-row{display:flex;gap:6px;margin-bottom:4px}
.qa-row input{flex:1;background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:7px 8px;font-size:.82em;outline:none;font-family:inherit;transition:border-color .15s;min-width:0}
.qa-row input:focus{border-color:var(--accent)}
.qa-divider{border:none;border-top:1px solid var(--accent-dim);margin:2px 0}

/* Section count badge */
.sec-count{color:var(--text-dim);font-size:.82em;font-weight:normal;letter-spacing:1px;margin-left:6px}

/* Tab notification badge */
.tab-badge{display:inline-block;background:#ff2222;color:#fff;font-size:.58em;font-weight:900;letter-spacing:0;padding:1px 5px;border-radius:8px;margin-left:5px;vertical-align:middle;line-height:1.4;min-width:14px;text-align:center}
.tab-badge.orange{background:var(--accent)}
.tab-badge.warn{background:#ffcc00;color:#000}

/* Tab unread dot (Reports SSE) */
.tab-unread-dot{display:none;width:7px;height:7px;border-radius:50%;background:var(--accent);margin-left:5px;vertical-align:middle;animation:pulse 1s infinite;flex-shrink:0}
.tab-btn.has-unread .tab-unread-dot{display:inline-block}

/* Appearance manager */
.appearance-backdrop{position:fixed;inset:0;background:var(--overlay-soft);z-index:310;display:none}
.appearance-backdrop.open{display:block}
.appearance-drawer{position:fixed;top:0;right:-430px;width:min(420px,100vw);height:100vh;background:var(--bg-surface);border-left:2px solid var(--accent);z-index:320;transition:right .25s ease;overflow-y:auto;padding:22px 18px;display:flex;flex-direction:column;gap:16px}
.appearance-drawer.open{right:0}
.appearance-group{display:flex;flex-direction:column;gap:10px}
.appearance-group-title{color:var(--accent);font-size:.72em;letter-spacing:2px;text-transform:uppercase}
.appearance-group-copy{color:var(--text-muted);font-size:.75em;line-height:1.5}
.appearance-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}
.theme-card{width:100%;background:var(--bg-dark);border:1px solid var(--accent-dim);padding:10px;cursor:pointer;text-align:left;color:inherit;font-family:inherit;transition:border-color .15s,transform .15s}
.theme-card:hover{border-color:var(--accent);transform:translateY(-1px)}
.theme-card.active{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.layout-card{width:100%;background:var(--bg-dark);border:1px solid var(--accent-dim);padding:10px;cursor:pointer;text-align:left;color:inherit;font-family:inherit;transition:border-color .15s,transform .15s}
.layout-card:hover{border-color:var(--accent);transform:translateY(-1px)}
.layout-card.active{border-color:var(--accent);box-shadow:inset 0 0 0 1px var(--accent)}
.theme-card-head{display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px}
.theme-card-name{color:var(--text-main);font-size:.8em;font-weight:700}
.theme-card-desc{color:var(--text-muted);font-size:.68em;line-height:1.5}
.theme-card-preview{display:flex;gap:6px;margin-top:10px}
.theme-card-chip{height:16px;border-radius:999px;flex:1;border:1px solid rgba(255,255,255,.08)}
.theme-card-dot{width:12px;height:12px;border-radius:50%;flex-shrink:0}
.appearance-field{display:flex;flex-direction:column;gap:6px}
.appearance-field label{color:var(--text-muted);font-size:.66em;letter-spacing:2px;text-transform:uppercase}
.appearance-field select{background:var(--bg-input);border:1px solid var(--accent-dim);color:var(--text-main);padding:8px 10px;font-family:inherit;font-size:.8em}
.appearance-actions{display:flex;gap:8px;flex-wrap:wrap}
/* Tag badges */
.tag-badge{display:inline-block;padding:1px 7px;font-size:.65em;letter-spacing:1px;border:1px solid var(--accent-dim);color:#aaa;margin:1px 2px;cursor:default}
.tag-badge.removable{cursor:pointer}.tag-badge.removable:hover{border-color:#ff2222;color:#ff2222}

@media(max-width:768px){
  .site-header{padding:10px 12px}
  .header-search{order:3;min-width:100%}
  .status-pill,.alert-pill{font-size:.62em}
  .tab-btn:not(.tab-hamburger){display:none}
  .tab-hamburger{display:block}
  .tab-dropdown.open{display:block}
  .tab-dropdown .tab-btn{display:block;width:100%;text-align:left;border-right:none;border-bottom:1px solid var(--accent-dim);top:0;padding:12px 20px}
  .mobile-switchers{display:flex}
  .dashboard-grid{grid-template-columns:1fr;grid-template-areas:"ops" "enforce" "queue" "feed"}
  .ops-grid{grid-template-columns:1fr}
  .players-layout{grid-template-columns:1fr;grid-template-areas:"sidebar" "main"}
  .players-sidebar{position:static}
  .config-layout{grid-template-columns:1fr}
  .config-nav-shell{position:static!important}
  .grid2{grid-template-columns:1fr}
  .qa-drawer{width:100%;right:-100%}
  .appearance-drawer{width:100%;right:-100%}
  .appearance-grid{grid-template-columns:1fr}
  /* ── Mobile: touch-friendly tap targets ── */
  button,.btn,.nav-btn,.subtab-btn,.section-action,input[type=submit]{min-height:44px;min-width:44px}
  /* Exceptions: tiny icon-only buttons keep their natural size */
  .minimap-player-marker,.close-modal{min-height:unset;min-width:unset}
  /* ── Mobile: larger mobile select/input hit areas ── */
  .mobile-switchers select,select{min-height:44px;font-size:15px}
  /* ── Mobile: outfit / map code textareas — sensible starting height ── */
  .outfit-input{min-height:64px;font-size:.82em}
  /* ── Mobile: al-table (list panels) add horizontal scroll ── */
  .al-table{overflow-x:auto}
  .al-table table{min-width:480px}
  /* ── Mobile: minimap player markers slightly larger for touch ── */
  .minimap-player-marker{width:16px!important;height:16px!important}
}

/* ── Sidebar layout ──────────────────────────────────────── */
:root{
  --sidebar-w:220px;
  --sidebar-w-collapsed:52px;
  --topbar-h:54px;
}

/* App shell: top bar + (sidebar | main) */
.app-shell{display:flex;flex-direction:column;min-height:100vh}
.app-topbar{
  position:sticky;top:0;z-index:200;
  height:var(--topbar-h);
  background:var(--bg-black);
  border-bottom:2px solid var(--accent-dim);
  display:flex;align-items:center;gap:12px;
  padding:0 16px;
  flex-shrink:0;
}
.app-topbar .topbar-logo{font-size:1.5em;flex-shrink:0}
.app-topbar .topbar-title{font-size:1em;font-weight:900;color:var(--accent);letter-spacing:4px;white-space:nowrap}
.app-topbar .topbar-warden{font-size:.68em;color:var(--text-muted);letter-spacing:1px;white-space:nowrap;margin-left:auto}
.app-topbar .topbar-search{flex:1;max-width:380px;min-width:180px}
.app-topbar .topbar-search input{
  width:100%;background:var(--bg-input);border:1px solid var(--accent-dim);
  color:var(--text-main);padding:6px 10px;font-size:.8em;outline:none;font-family:inherit;
}
.app-topbar .topbar-search input:focus{border-color:var(--accent)}
.app-topbar .topbar-actions{display:flex;align-items:center;gap:6px;flex-shrink:0}

.app-body{display:flex;flex:1;min-height:0}

/* Left sidebar */
.sidebar{
  width:var(--sidebar-w);
  flex-shrink:0;
  background:var(--bg-black);
  border-right:1px solid var(--accent-dim);
  display:flex;flex-direction:column;
  position:sticky;top:var(--topbar-h);
  height:calc(100vh - var(--topbar-h));
  overflow-y:auto;overflow-x:hidden;
  transition:width .2s;
}
.sidebar.collapsed{width:var(--sidebar-w-collapsed)}

/* Room selector */
.sidebar-room-selector{
  padding:10px 12px;
  border-bottom:1px solid var(--accent-dim);
  flex-shrink:0;
}
.sidebar-room-selector label{
  display:block;font-size:.58em;letter-spacing:2px;text-transform:uppercase;
  color:var(--text-muted);margin-bottom:4px;
}
.sidebar-room-selector select{
  width:100%;background:var(--bg-input);border:1px solid var(--accent-dim);
  color:var(--text-main);padding:5px 6px;font-size:.78em;font-family:inherit;outline:none;
  cursor:pointer;
}
.sidebar-room-selector select:focus{border-color:var(--accent)}

/* Nav items */
.sidebar-nav{flex:1;padding:8px 0}
.sidebar-nav-item{
  display:flex;align-items:center;gap:10px;
  padding:9px 14px;
  font-size:.78em;letter-spacing:1.5px;text-transform:uppercase;
  color:var(--text-muted);
  cursor:pointer;border-left:3px solid transparent;
  transition:background .15s,color .15s,border-color .15s;
  white-space:nowrap;overflow:hidden;
  background:none;border-top:none;border-right:none;border-bottom:none;
  width:100%;text-align:left;font-family:inherit;
}
.sidebar-nav-item .nav-icon{font-size:1.1em;flex-shrink:0;width:20px;text-align:center}
.sidebar-nav-item .nav-label{overflow:hidden;text-overflow:ellipsis}
.sidebar-nav-item .nav-badge{
  margin-left:auto;background:var(--accent);color:#000;
  font-size:.65em;font-weight:900;padding:1px 5px;border-radius:2px;
  flex-shrink:0;
}
.sidebar-nav-item:hover{background:rgba(255,102,0,.07);color:var(--text-main)}
.sidebar-nav-item.active{
  background:rgba(255,102,0,.13);
  color:var(--accent);
  border-left-color:var(--accent);
}
.sidebar.collapsed .nav-label,.sidebar.collapsed .nav-badge,
.sidebar.collapsed .sidebar-room-selector label,
.sidebar.collapsed .sidebar-room-selector select{display:none}
.sidebar.collapsed .sidebar-room-selector{display:none}
.sidebar-collapse-btn{
  padding:10px 14px;border-top:1px solid var(--accent-dim);
  background:none;color:var(--text-dim);font-size:.8em;
  cursor:pointer;border-left:none;border-right:none;border-bottom:none;
  width:100%;text-align:left;font-family:inherit;display:flex;align-items:center;gap:8px;
}
.sidebar-collapse-btn:hover{color:var(--accent)}

/* Main content area */
.main-content{flex:1;min-width:0;overflow:auto}
.main-content .wrap{padding:20px 24px;max-width:1400px;margin:0 auto}

/* Hide old horizontal tab nav in sidebar mode */
.layout-sidebar .sticky-header-group{display:none}
.layout-sidebar .admin-tabs{display:none}

/* Bottom mobile nav (< 640 px) */
@media(max-width:640px){
  .app-body{flex-direction:column-reverse}
  .sidebar{
    width:100%!important;height:auto;position:fixed;bottom:0;left:0;
    flex-direction:row;border-right:none;border-top:2px solid var(--accent-dim);
    z-index:150;overflow-x:auto;overflow-y:hidden;
    top:unset;
  }
  .sidebar-room-selector{display:none}
  .sidebar-nav{display:flex;flex-direction:row;padding:0}
  .sidebar-nav-item{flex-direction:column;gap:2px;padding:6px 8px;font-size:.6em;letter-spacing:.5px;border-left:none;border-bottom:3px solid transparent;min-width:56px;justify-content:center;align-items:center}
  .sidebar-nav-item.active{border-bottom-color:var(--accent);border-left:none}
  .sidebar-collapse-btn{display:none}
  .main-content{padding-bottom:70px}
}`;

}
