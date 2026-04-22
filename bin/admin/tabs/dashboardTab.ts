export function dashboardTabHtml(): string {
    return `<div id="tab-dashboard" class="tab-pane active">

  <!-- Shift Summary (since last visit) -->
  <div id="shift-summary-card" style="display:none;margin-bottom:14px;border:1px solid #3a2000;background:#181818">
    <div class="section-title" style="cursor:default">&#x1F465; Since Your Last Visit</div>
    <div id="shift-summary-body" class="section-body" style="display:flex;gap:20px;flex-wrap:wrap;padding:12px 18px"></div>
  </div>

  <div class="dashboard-grid">
    <div class="admin-section" id="dashboard-enforce">
      <div class="section-title">Active Enforcements</div>
      <div id="enforce-wrap"><div class="empty">No active enforcements</div></div>
    </div>
    <div class="admin-section" id="dashboard-queue">
      <div class="section-title">&#x1F511; Release Queue
        <span id="rq-badge" class="sec-count" style="display:none;background:#ff2222;color:#fff;border-radius:10px;padding:1px 7px;font-size:.72em;margin-left:4px"></span>
        <button class="section-title-btn" onclick="loadReleaseQueue()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Detained players who used <code style="color:#ff6600">/bot release</code>.</p>
        <div class="msg" id="rq-msg"></div>
        <div id="rq-table"><div class="empty">No pending release requests</div></div>
      </div>
    </div>
    <div class="admin-section" id="dashboard-feed">
      <div class="section-title">&#x1F4E1; Live Activity Feed
        <button class="section-title-btn" onclick="document.getElementById('live-feed-list').innerHTML='<div class=\\'empty\\'>Feed cleared</div>'">&#x2715; Clear</button>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:8px">Real-time enforcement events pushed via SSE. No refresh needed.</p>
        <div style="display:flex;gap:6px;margin-bottom:8px;flex-wrap:wrap">
          <button class="live-feed-pill active" onclick="setLiveFeedFilter('all',this)" style="background:transparent;border:1px solid var(--accent);color:var(--accent);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">All</button>
          <button class="live-feed-pill" onclick="setLiveFeedFilter('enforcement',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Enforcements</button>
          <button class="live-feed-pill" onclick="setLiveFeedFilter('config',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Config</button>
          <button class="live-feed-pill" data-actions="kick,auto_kick" onclick="setLiveFeedFilter('kick',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Kicks</button>
          <button class="live-feed-pill" data-actions="ban_add,auto_ban" onclick="setLiveFeedFilter('ban',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Bans</button>
          <button class="live-feed-pill" data-actions="warn" onclick="setLiveFeedFilter('warn',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Warns</button>
          <button class="live-feed-pill" data-actions="detain,tie_up" onclick="setLiveFeedFilter('detain',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Detains</button>
          <button class="live-feed-pill" data-actions="trust_add,allowlist_add" onclick="setLiveFeedFilter('trust',this)" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-muted);padding:2px 10px;font-family:inherit;font-size:.68em;letter-spacing:1px;cursor:pointer;text-transform:uppercase;transition:background .15s,color .15s">Trust/Allow</button>
        </div>
        <div id="live-feed-list" style="max-height:320px;overflow-y:auto;font-size:.78em;line-height:1.6"><div class="empty">Waiting for events…</div></div>
      </div>
    </div>
    <div class="admin-section" id="dashboard-ops">
      <div class="section-title">Operations Console</div>
      <div class="section-body">
        <div class="ops-grid">
          <div class="ops-block">
            <div class="ops-label">Bot Status</div>
            <div class="status-row">
              <div class="dot chk" id="dot"></div>
              <div class="stxt chk" id="stxt">CHECKING</div>
              <div class="smeta" id="smeta"></div>
            </div>
            <div class="uptime" id="uptime"></div>
          </div>
          <div class="ops-block">
            <div class="ops-label">Bot Controls</div>
            <div class="ctrl-btns">
              <button class="btn btn-start" id="b-start" onclick="ctl('start')" disabled>&#x25B6; Start</button>
              <button class="btn btn-stop" id="b-stop" onclick="ctl('stop')" disabled>&#x25A0; Stop</button>
              <button class="btn btn-restart" id="b-restart" onclick="ctl('restart')" disabled>&#x21BA; Restart</button>
            </div>
            <div class="msg" id="cmsg"></div>
          </div>
          <div class="ops-block wide">
            <div class="ops-label">Room Broadcast</div>
            <textarea id="broadcast-text" class="outfit-input" style="min-height:64px" placeholder="Message to broadcast to the room…"></textarea>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:10px">
              <button class="btn btn-primary" onclick="sendBroadcast()">&#x1F4E3; Send Now</button>
              <div class="msg" id="broadcast-msg" style="min-width:160px"></div>
            </div>
          </div>
          <div class="ops-block wide">
            <div class="ops-label">Lockdown</div>
            <div class="status-row" style="flex-wrap:wrap;gap:10px">
              <div class="dot on" id="ld-dot"></div>
              <div class="stxt on" id="ld-stxt">NORMAL OPERATIONS</div>
            </div>
            <p style="color:#555;font-size:.72em;letter-spacing:1px;margin:8px 0">Lockdown halves kick &amp; warn timers and broadcasts an alert. Admins only.</p>
            <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
              <button class="btn btn-danger" id="ld-btn" onclick="toggleLockdown()" disabled>&#x1F512; Activate Lockdown</button>
              <div class="msg" id="ld-msg" style="min-width:120px"></div>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
</div><!-- /tab-dashboard -->`;
}
