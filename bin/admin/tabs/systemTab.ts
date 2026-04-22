export function systemTabHtml(): string {
    return `<div id="tab-system" class="tab-pane">

  <!-- Since last visit summary -->
  <div id="sys-shift-summary" style="display:none;margin-bottom:14px;border:1px solid #3a2000;background:#181818"></div>

  <!-- Status strip -->
  <div style="display:flex;gap:10px;flex-wrap:wrap;background:#111;border:1px solid var(--accent-dim);padding:10px 16px;margin-bottom:14px">
    <div id="sys-chip-bot"  style="display:flex;align-items:center"><span style="width:8px;height:8px;border-radius:50%;background:#555;display:inline-block;margin-right:5px"></span><span style="color:#555;font-size:.9em">Bot</span></div>
    <div id="sys-chip-vop"  style="display:flex;align-items:center"><span style="width:8px;height:8px;border-radius:50%;background:#555;display:inline-block;margin-right:5px"></span><span style="color:#555;font-size:.9em">VOP</span></div>
    <div id="sys-chip-players" style="display:flex;align-items:center"><span style="color:#555;font-size:.9em">Players: —</span></div>
    <div id="sys-chip-24h" style="display:flex;align-items:center"><span style="color:#555;font-size:.9em">24h Events: —</span></div>
    <button class="section-title-btn" onclick="loadSystemTab()" style="margin-left:auto">&#x21BB; Refresh</button>
  </div>

  <!-- 3-column info grid: Bot | VOP | Wardens -->
  <div class="grid3" style="display:grid;grid-template-columns:repeat(3,1fr);gap:14px;margin-bottom:14px">

    <!-- Bot Process -->
    <div class="admin-section" style="margin-bottom:0">
      <div class="section-title">&#x1F916; Bot Process</div>
      <div class="section-body" id="sys-bot-body">
        <div class="empty">Loading&hellip;</div>
      </div>
    </div>

    <!-- VOP Application -->
    <div class="admin-section" style="margin-bottom:0">
      <div class="section-title">&#x26D3; VOP Application</div>
      <div class="section-body" id="sys-vop-body">
        <div class="empty">Loading&hellip;</div>
      </div>
    </div>

    <!-- VOP Active Wardens -->
    <div class="admin-section" style="margin-bottom:0">
      <div class="section-title">&#x1F6E1; Active Wardens</div>
      <div class="section-body" id="sys-wardens-body">
        <div class="empty">Loading&hellip;</div>
      </div>
    </div>

  </div>

  <!-- Recent Events (full-width) -->
  <div class="admin-section">
    <div class="section-title">&#x1F4CB; Recent Events
      <button class="section-title-btn" onclick="switchTab('reports');setTimeout(function(){switchRepSubtab('events');},80)">View all &#x2192;</button>
    </div>
    <div class="section-body">
      <div id="sys-events-spark" style="height:40px;background:#0d0d0d;border:1px solid #2a1800;margin-bottom:10px;overflow:hidden"></div>
      <div id="sys-events-body"><div class="empty">Loading&hellip;</div></div>
    </div>
  </div>

  <!-- Shift Handoff Notes -->
  <div class="admin-section">
    <div class="section-title">&#x1F4DD; Shift Handoff Notes
      <button class="section-title-btn" onclick="loadShiftNotes()">&#x21BB; Refresh</button>
    </div>
    <div class="section-body">
      <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Leave notes for the incoming shift — visible to all wardens.</p>
      <div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-bottom:10px">
        <textarea id="shift-note-text" class="outfit-input" style="flex:3;min-height:56px" placeholder="Your shift notes for the next warden…"></textarea>
        <button class="btn btn-primary" style="align-self:flex-start" onclick="addShiftNote()">&#x1F4BE; Save Note</button>
      </div>
      <div class="msg" id="shift-note-msg"></div>
      <div id="shift-notes-list" style="margin-top:10px"><div class="empty">No shift notes yet</div></div>
    </div>
  </div>

  <!-- Warden Activity Leaderboard -->
  <div class="admin-section">
    <div class="section-title">&#x1F3C6; Warden Activity Leaderboard
      <button class="section-title-btn" onclick="loadWardenLeaderboard()">&#x21BB; Refresh</button>
    </div>
    <div class="section-body">
      <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Rolling 7-day enforcement actions (kicks, bans, warns, detains) per warden, derived from the event log.</p>
      <div id="warden-lb-wrap"><div class="empty">Loading&hellip;</div></div>
    </div>
  </div>

  <div style="text-align:right;font-size:.72em;color:#555;padding:6px 0">Auto-refreshes every 30 seconds</div>
</div><!-- /tab-system -->`;
}
