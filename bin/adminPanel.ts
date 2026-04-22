/* HTML templates for the Void Prison admin panel.
 * Colour scheme matches VOP exactly:
 *   bg #0d0d0d | surface #181818 | surface-dark #000
 *   border #ff6600 | border-dim #3a2000 | text #ddd8d0
 */

function esc(s: string): string {
    return s
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

export const LOGIN_HTML = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Warden Login — Void Prison Bot Admin</title>
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0d0d0d;color:#ddd8d0;font-family:'Courier New',Courier,monospace;font-size:14px;min-height:100vh;display:flex;align-items:center;justify-content:center;background-image:repeating-linear-gradient(0deg,transparent,transparent 39px,rgba(255,102,0,.03) 40px),repeating-linear-gradient(90deg,transparent,transparent 39px,rgba(255,102,0,.03) 40px)}
.box{width:100%;max-width:400px;background:#181818;border:2px solid #3a2000;padding:40px 36px}
.auth-hdr{text-align:center;margin-bottom:28px;padding-bottom:24px;border-bottom:1px solid #3a2000}
.auth-logo{font-size:2.4em;margin-bottom:8px}
.auth-title{font-size:2em;font-weight:900;color:#ff6600;letter-spacing:8px;text-transform:uppercase}
.auth-sub{font-size:.62em;letter-spacing:3px;color:#777;margin-top:8px;text-transform:uppercase}
.form-group{display:flex;flex-direction:column;gap:5px;margin-bottom:18px}
label{font-size:.68em;letter-spacing:2px;color:#ff6600;text-transform:uppercase}
input{background:#212121;border:1px solid #3a2000;color:#ddd8d0;font-family:inherit;font-size:.9em;padding:9px 12px;width:100%;transition:border-color .15s}
input:focus{outline:none;border-color:#ff6600}
.btn-auth{background:#ff6600;color:#000;border:none;font-family:inherit;font-weight:900;font-size:.88em;letter-spacing:3px;text-transform:uppercase;padding:12px;cursor:pointer;width:100%;margin-top:8px;transition:background .15s}
.btn-auth:hover{background:#ff8833}
.auth-err{background:rgba(200,20,20,.12);border-left:3px solid #cc1111;color:#ff2222;padding:10px 14px;font-size:.82em;letter-spacing:1px;margin-bottom:16px}
</style></head>
<body>
<div class="box">
  <div class="auth-hdr">
    <div class="auth-logo">&#x26D3;</div>
    <div class="auth-title">Void Order Prison</div>
    <div class="auth-sub">Bot Admin Portal</div>
  </div>
  {{ERROR}}
  <form method="POST" action="/login" autocomplete="off">
    <div class="form-group"><label>Warden Username or ID</label><input type="text" name="username" required autofocus placeholder="Enter username or numeric warden ID"></div>
    <div class="form-group"><label>Access Code</label><input type="password" name="password" required placeholder="&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;&#x2022;"></div>
    <button type="submit" class="btn-auth">Authenticate</button>
  </form>
</div>
</body></html>`;

import { panelCss } from './admin/panel.css';
import { panelJs } from './admin/panel.js';
import { dashboardTabHtml } from './admin/tabs/dashboardTab';
import { playersTabHtml } from './admin/tabs/playersTab';
import { configTabHtml } from './admin/tabs/configTab';
import { reportsTabHtml } from './admin/tabs/reportsTab';
import { systemTabHtml } from './admin/tabs/systemTab';
import { mapTabHtml } from './admin/tabs/mapTab';
import { commandsTabHtml } from './admin/tabs/commandsTab';

export function panelHtml(
    username: string,
    wardenId: number,
    isViewer = false,
    isVopConfigured = false,
    vopBaseUrl = "",
    addonAdminUrl = "",
): string {
    return `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bot Admin — Void Order Prison</title>
<style>
${panelCss()}
</style></head>
<body class="layout-sidebar">

<!-- ═══════════════════ APP SHELL (SIDEBAR LAYOUT) ═══════════════════ -->
<div class="app-shell">

  <!-- Top bar -->
  <header class="app-topbar">
    <span class="topbar-logo">&#x26D3;</span>
    <span class="topbar-title">Void Order Prison</span>
    <div class="topbar-search">
      <input type="text" id="global-search" placeholder="&#x1F50D; Search member # or name…" oninput="globalSearch(this.value)" onkeydown="if(event.key==='Enter'){var v=this.value.trim();if(/^\\d+$/.test(v))openPlayerModal(parseInt(v,10));}">
    </div>
    <div class="topbar-actions">
      <span class="status-pill" id="header-status-pill"><span class="status-pill-dot"></span><span id="header-status-text">Checking</span></span>
      <span class="header-warden" style="font-size:.72em;color:#777;letter-spacing:1px">WARDEN: <strong style="color:#ff6600">${esc(username)}</strong></span>
      <button class="qa-trigger" onclick="openAppearanceDraw()" title="Workspace">&#x1F3A8;</button>
      <button class="qa-trigger" onclick="openQaDraw()">&#x1F6A8;</button>
      <a href="/logout" class="nav-btn nav-btn-dim" style="min-height:unset;font-size:.72em">&#x2715; Logout</a>
    </div>
  </header>

  <div class="app-body">

    <!-- Left sidebar -->
    <nav class="sidebar" id="app-sidebar">
      <!-- Room selector (multi-room mode) — only shows VoidPrison rooms -->
      <div class="sidebar-room-selector" id="sidebar-room-selector" style="display:none">
        <label>Active VoidPrison Room</label>
        <select id="sidebar-room-select" onchange="switchRoom(this.value)">
          <option value="">— Default —</option>
        </select>
      </div>

      <!-- Addon Games link (shown when non-voidprison rooms are configured) -->
      <div id="sidebar-addon-link" style="display:none;padding:8px 12px;border-bottom:1px solid var(--accent-dim)">
        <a id="sidebar-addon-anchor" href="#" style="display:flex;align-items:center;gap:8px;font-size:.72em;letter-spacing:2px;text-transform:uppercase;color:var(--text-muted);text-decoration:none;padding:4px 0;transition:color .15s"
           onmouseover="this.style.color='#ff6600'" onmouseout="this.style.color=''">
          <span style="font-size:1.2em">🎮</span> <span>Addon Games Panel</span> <span style="margin-left:auto;font-size:.9em">&#x2197;</span>
        </a>
      </div>

      <!-- Navigation items -->
      <div class="sidebar-nav">
        <button class="sidebar-nav-item active" id="snav-dashboard" onclick="switchTab('dashboard')">
          <span class="nav-icon">&#x1F3E0;</span><span class="nav-label">Dashboard</span>
          <span class="nav-badge" id="snbadge-dashboard" style="display:none"></span>
        </button>
        <button class="sidebar-nav-item" id="snav-players" onclick="switchTab('players')">
          <span class="nav-icon">&#x1F465;</span><span class="nav-label">Players</span>
          <span class="nav-badge" id="snbadge-players" style="display:none"></span>
        </button>
        <button class="sidebar-nav-item" id="snav-config" onclick="switchTab('config')">
          <span class="nav-icon">&#x2699;</span><span class="nav-label">Config</span>
        </button>
        <button class="sidebar-nav-item" id="snav-reports" onclick="switchTab('reports')">
          <span class="nav-icon">&#x1F4CA;</span><span class="nav-label">Reports</span>
          <span class="nav-badge" id="snbadge-reports" style="display:none"></span>
        </button>
        <button class="sidebar-nav-item" id="snav-system" onclick="switchTab('system')">
          <span class="nav-icon">&#x1F4E1;</span><span class="nav-label">System</span>
        </button>
        <button class="sidebar-nav-item" id="snav-map" onclick="switchTab('map')">
          <span class="nav-icon">&#x1F5FA;</span><span class="nav-label">Map</span>
        </button>
        <button class="sidebar-nav-item" id="snav-commands" onclick="switchTab('commands')">
          <span class="nav-icon">&#x1F4D6;</span><span class="nav-label">Commands</span>
        </button>
      </div>

      <!-- Collapse toggle -->
      <button class="sidebar-collapse-btn" id="sidebar-collapse-btn" onclick="toggleSidebar()">
        <span>&#x25C4;</span> <span>Collapse</span>
      </button>
    </nav>

    <!-- Main content -->
    <div class="main-content">

<!-- ── Legacy sticky-header-group (hidden in sidebar mode, kept for JS compat) ── -->
<div class="sticky-header-group" style="display:none" aria-hidden="true">
<div class="site-header">
  <div class="header-brand">
    <div class="header-logo">&#x26D3;</div>
    <div>
      <div class="header-title">Void Order Prison</div>
      <div class="header-sub">BOT ADMIN PANEL</div>
    </div>
  </div>
  <div class="header-nav">
    <span class="status-pill" id="header-status-pill2"><span class="status-pill-dot"></span></span>
    <span class="header-warden">WARDEN: <strong style="color:#ff6600">${esc(username)}</strong></span>
  </div>
</div>
<div class="metrics-wrap">
  <button class="metrics-toggle" onclick="toggleMetricsStrip()">&#x25BE; Metrics strip <span id="metrics-updated" style="color:#555;margin-left:8px;font-size:.72em">checking…</span></button>
<div class="stats-bar open" id="stats-bar">
  <div class="stat-block stat-orange"><div class="stat-num" id="sp">&#x2014;</div><div class="stat-label">Players</div></div>
  <div class="stat-block stat-red">   <div class="stat-num" id="se">&#x2014;</div><div class="stat-label">Enforced</div></div>
  <div class="stat-block stat-green"> <div class="stat-num" id="sa">&#x2014;</div><div class="stat-label">Allowlisted</div></div>
  <div class="stat-block">            <div class="stat-num" id="sk">&#x2014;</div><div class="stat-label">Kick (min)</div></div>
  <div class="stat-block stat-yellow"><div class="stat-num" id="sei">&#x2014;</div><div class="stat-label">Escaped Inmates</div></div>
  <div class="stat-block stat-yellow"><div class="stat-num" id="sq">&#x2014;</div><div class="stat-label">Release Queue</div></div>
</div>
</div>
<!-- Tab navigation (legacy, hidden) -->
<nav class="admin-tabs" id="admin-tabs">
  <button class="tab-btn active" data-tab="dashboard" onclick="switchTab('dashboard')">&#x1F3E0; Dashboard<span class="tab-badge orange" id="badge-dashboard" style="display:none"></span></button>
  <button class="tab-btn" data-tab="players" onclick="switchTab('players')">&#x1F465; Players<span class="tab-badge warn" id="badge-players" style="display:none"></span></button>
  <button class="tab-btn" data-tab="config" onclick="switchTab('config')">&#x2699; Config</button>
  <button class="tab-btn" data-tab="reports" onclick="switchTab('reports')">&#x1F4CA; Reports<span class="tab-badge" id="badge-reports" style="display:none"></span><span class="tab-unread-dot"></span></button>
  <button class="tab-btn" data-tab="system" onclick="switchTab('system')">&#x1F4E1; System</button>
  <button class="tab-btn" data-tab="map" onclick="switchTab('map')">&#x1F5FA; Map</button>
  <button class="tab-btn" data-tab="commands" onclick="switchTab('commands')">&#x1F4D6; Commands</button>
  <button class="tab-hamburger" onclick="toggleTabDropdown()" aria-label="Menu">&#x2630;</button>
</nav>
<div class="tab-dropdown" id="tab-dropdown">
  <button class="tab-btn" data-tab="dashboard" onclick="switchTab('dashboard');closeTabDropdown()">&#x1F3E0; Dashboard</button>
  <button class="tab-btn" data-tab="players" onclick="switchTab('players');closeTabDropdown()">&#x1F465; Players</button>
  <button class="tab-btn" data-tab="config" onclick="switchTab('config');closeTabDropdown()">&#x2699; Config</button>
  <button class="tab-btn" data-tab="reports" onclick="switchTab('reports');closeTabDropdown()">&#x1F4CA; Reports</button>
  <button class="tab-btn" data-tab="system" onclick="switchTab('system');closeTabDropdown()">&#x1F4E1; System</button>
  <button class="tab-btn" data-tab="map" onclick="switchTab('map');closeTabDropdown()">&#x1F5FA; Map</button>
  <button class="tab-btn" data-tab="commands" onclick="switchTab('commands');closeTabDropdown()">&#x1F4D6; Commands</button>
</div>
<div class="mobile-switchers">
  <select id="mobile-tab-select" onchange="switchTab(this.value);closeTabDropdown()">
    <option value="dashboard">Dashboard</option>
    <option value="players">Players</option>
    <option value="config">Config</option>
    <option value="reports">Reports</option>
    <option value="system">System</option>
    <option value="map">Map</option>
    <option value="commands">Commands</option>
  </select>
  <select id="mobile-subtab-select" onchange="switchSubtab(this.value)" style="display:none">
    <option value="enforcement">Enforcement Policy</option>
    <option value="room">Room Runtime</option>
    <option value="cells">Cell Zones</option>
    <option value="features">Features</option>
    <option value="messages">Messages</option>
    <option value="integrations">Integrations</option>
    <option value="maintenance">Maintenance</option>
  </select>
</div>
</div><!-- /sticky-header-group (legacy) -->

<!-- Sticky ops bar -->
<div id="sticky-ops-bar">
  <div class="sob-dot chk" id="sob-dot"></div>
  <span class="sob-status chk" id="sob-status">CHECKING</span>
  <span class="sob-uptime" id="sob-uptime"></span>
  <span class="sob-sep">|</span>
  <button class="btn btn-start btn-sm" id="sob-start" onclick="ctl('start')" disabled>&#x25B6; Start</button>
  <button class="btn btn-stop btn-sm" id="sob-stop" onclick="ctl('stop')" disabled>&#x25A0; Stop</button>
  <button class="btn btn-restart btn-sm" id="sob-restart" onclick="ctl('restart')" disabled>&#x21BA; Restart</button>
  <span class="sob-sep">|</span>
  <button class="btn btn-sm" id="sob-ld-btn" onclick="toggleLockdown()" disabled style="color:#ffcc00;border-color:#ccaa00">&#x1F512; Lockdown</button>
</div>

<div class="wrap">

<!-- ═══════════════════ TAB: DASHBOARD ═══════════════════ -->
${dashboardTabHtml()}

<!-- ═══════════════════ TAB: PLAYERS ═══════════════════ -->
${playersTabHtml()}

<!-- ═══════════════════ TAB: CONFIG ═══════════════════ -->
${configTabHtml()}

<!-- ═══════════════════ TAB: REPORTS ═══════════════════ -->
${reportsTabHtml()}

<!-- ═══════════════════ TAB: SYSTEM ════════════════════ -->
${systemTabHtml()}

<!-- ═══════════════════ TAB: MAP ════════════════════ -->
${mapTabHtml()}

<!-- ═══════════════════ TAB: COMMANDS ═══════════════════ -->
${commandsTabHtml()}

</div><!-- /wrap -->

    </div><!-- /main-content -->
  </div><!-- /app-body -->
</div><!-- /app-shell -->

<!-- Quick-Actions Drawer -->
<div class="qa-backdrop" id="qa-backdrop" onclick="closeQaDraw()"></div>
<div class="qa-drawer" id="qa-drawer">
  <div class="qa-header">
    <span class="qa-title">&#x1F6A8; Emergency Actions</span>
    <button class="qa-close" onclick="closeQaDraw()">&#x2715; Close</button>
  </div>
  <div>
    <div class="qa-section-label">Lockdown Control</div>
    <button class="btn btn-danger" id="qa-ld-btn" onclick="toggleLockdown();closeQaDraw()" disabled style="width:100%">&#x1F512; Activate Lockdown</button>
  </div>
  <hr class="qa-divider">
  <div>
    <div class="qa-section-label">Emergency Broadcast</div>
    <div class="qa-row">
      <input type="text" id="qa-broadcast-input" placeholder="Message to room…" style="flex:1">
      <button class="btn btn-primary btn-sm" onclick="qaBroadcast()">&#x1F4E3;</button>
    </div>
    <div class="msg" id="qa-broadcast-msg"></div>
  </div>
</div>

<!-- Appearance Drawer -->
<div class="appearance-backdrop" id="appearance-backdrop" onclick="closeAppearanceDraw()"></div>
  <div class="appearance-drawer" id="appearance-drawer">
  <div class="qa-header">
    <span class="qa-title">&#x1F3A8; Workspace Manager</span>
    <button class="qa-close" onclick="closeAppearanceDraw()">&#x2715; Close</button>
  </div>
  <div class="appearance-group">
    <div class="appearance-group-title">Current Workspace</div>
    <div class="appearance-group-copy">Theme, layout, landing tab, density, and the metrics strip are saved to the current warden profile and restored after login.</div>
    <div style="color:#ff6600;font-size:.86em;font-weight:700" id="theme-name-label">VoidPrison</div>
    <div style="color:#777;font-size:.76em;font-weight:700" id="layout-name-label">Classic</div>
  </div>
  <div class="appearance-group">
    <div class="appearance-group-title">Workspace Layout</div>
    <div class="appearance-group-copy">Choose a named layout preset for how dashboard, players, and config tools are arranged.</div>
    <div id="layout-preset-options"></div>
  </div>
  <div class="appearance-group">
    <div class="appearance-group-title">Themes</div>
    <div class="appearance-group-copy">Choose a dark, vivid, or light preset. Changes apply immediately.</div>
    <div id="theme-groups"></div>
  </div>
  <div class="appearance-group">
    <div class="appearance-group-title">Workspace Preferences</div>
    <div class="appearance-field">
      <label for="appearance-default-tab">Default landing tab</label>
      <select id="appearance-default-tab" onchange="setDefaultTabPref(this.value)">
        <option value="dashboard">Dashboard</option>
        <option value="players">Players</option>
        <option value="config">Config</option>
        <option value="reports">Reports</option>
        <option value="system">System</option>
      </select>
    </div>
    <div class="appearance-field">
      <label for="appearance-density">Density</label>
      <select id="appearance-density" onchange="setDensity(this.value)">
        <option value="comfortable">Comfortable</option>
        <option value="compact">Compact</option>
      </select>
    </div>
  </div>
  <div class="appearance-actions">
    <button class="btn btn-primary btn-sm" onclick="resetAppearancePrefs()">Reset Workspace Defaults</button>
  </div>
</div>

<!-- Player Profile Modal -->
<div class="modal-overlay" id="profile-modal" onclick="closePlayerModal(event)">
  <div class="modal-panel" onclick="event.stopPropagation()">
    <button class="modal-close" onclick="closePlayerModal()">&#x2715; Close</button>
    <div style="font-size:1.2em;font-weight:900;color:#ff6600;letter-spacing:4px" id="profile-title">PLAYER PROFILE</div>
    <div id="profile-content"><div class="empty">Loading…</div></div>
    <div id="profile-note-editor" style="display:none;margin-top:12px">
      <div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:5px">Warden Note</div>
      <textarea id="profile-note-text" class="outfit-input" style="min-height:72px"></textarea>
      <div style="display:flex;gap:8px;margin-top:8px">
        <button class="btn btn-primary btn-sm" onclick="saveProfileNote()">&#x2713; Save Note</button>
        <button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="document.getElementById('profile-note-editor').style.display='none'">Cancel</button>
      </div>
      <div class="msg" id="profile-note-msg"></div>
    </div>
  </div>
</div>
<script>
${panelJs(username, wardenId, isViewer, isVopConfigured, vopBaseUrl, addonAdminUrl)}
</script>
<!-- Command Palette Modal -->
<div id="cmd-palette-backdrop" style="display:none;position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:900" onclick="closeCmdPalette()"></div>
<div id="cmd-palette-modal" style="display:none;position:fixed;top:80px;left:50%;transform:translateX(-50%);width:min(620px,90vw);background:var(--bg-surface);border:2px solid var(--accent);z-index:901;padding:20px;max-height:70vh;overflow-y:auto">
  <div style="margin-bottom:12px">
    <input type="text" id="cmd-palette-input" placeholder="Search commands\u2026 (Esc to close)" oninput="filterCmdPalette(this.value)"
      style="width:100%;background:#212121;border:1px solid var(--accent);color:var(--text-main);padding:10px 14px;font-family:inherit;font-size:.9em;outline:none;box-sizing:border-box">
  </div>
  <div id="cmd-palette-results" style="display:flex;flex-direction:column;gap:4px"></div>
</div>
</body></html>`;
}
