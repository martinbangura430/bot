export function playersTabHtml(): string {
    return `<div id="tab-players" class="tab-pane">
  <div class="players-layout">
    <aside class="players-sidebar">
      <div class="admin-section">
        <div class="section-title">&#x1F5FA; Room Minimap <span id="minimap-source" class="sec-count"></span></div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Read-only room map with live player markers. Click a marker to open that player.</p>
          <div id="minimap-wrap"><div class="empty">No minimap data</div></div>
          <div class="minimap-legend" style="margin-top:12px">
            <span class="minimap-legend-item"><span class="minimap-legend-swatch" style="background:#050505"></span> Wall</span>
            <span class="minimap-legend-item"><span class="minimap-legend-swatch" style="background:#6f4a20"></span> Door</span>
            <span class="minimap-legend-item"><span class="minimap-legend-swatch round" style="background:#ff4d4d"></span> Detained</span>
            <span class="minimap-legend-item"><span class="minimap-legend-swatch round" style="background:#ff9b2f"></span> Enforced</span>
            <span class="minimap-legend-item"><span class="minimap-legend-swatch round" style="background:#3bd17d"></span> Compliant</span>
            <span class="minimap-legend-item"><span class="minimap-legend-swatch round" style="background:#7c7c7c"></span> Exempt</span>
          </div>
        </div>
      </div>
      <div class="admin-section">
        <div class="section-title">&#x1F50E; Player Workflow</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Filter the live roster, act on selected players, then update long-term lists from the same workspace.</p>
          <div class="filter-list">
            <label><input type="checkbox" id="pf-no-latex" onchange="filterRoster()"> Non-latex only</label>
            <label><input type="checkbox" id="pf-enforced" onchange="filterRoster()"> Enforced only</label>
            <label><input type="checkbox" id="pf-restrained" onchange="filterRoster()"> Restrained only</label>
            <label><input type="checkbox" id="pf-trusted" onchange="filterRoster()"> Trusted only</label>
            <label><input type="checkbox" id="pf-watch" onchange="filterRoster()"> Watched only</label>
            <label><input type="checkbox" id="pf-banned" onchange="filterRoster()"> Banned only</label>
          </div>
          <button class="btn btn-sm" style="margin-top:10px;border-color:#3a2000;color:#777" onclick="clearPlayerFilters()">Reset Filters</button>
        </div>
      </div>
      <div class="admin-section">
        <div class="section-title">&#x1F4E5; Bulk Import</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Load allowlist or ban list updates without leaving the player workflow.</p>
          <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:12px">
            <select id="bulk-type" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:8px 10px;font-size:.88em;outline:none;font-family:inherit;appearance:none;cursor:pointer">
              <option value="allowlist">Allowlist</option>
              <option value="ban">Ban List</option>
            </select>
            <textarea id="bulk-text" class="outfit-input" style="flex:2;min-height:72px" placeholder="One member number per line. Optional CSV: memberNumber,reason"></textarea>
            <button class="btn btn-primary" onclick="bulkImport()">&#x2B06; Import</button>
          </div>
          <div class="msg" id="bulk-msg"></div>
        </div>
      </div>
    </aside>
    <div class="players-main">
      <div class="admin-section">
        <div class="section-title">Room Roster <span id="roster-count" class="sec-count"></span></div>
        <input class="tbl-search" id="roster-search" placeholder="&#x1F50D; Filter by name or member number…" oninput="filterRoster()" style="margin:6px 14px 0;width:calc(100% - 28px);box-sizing:border-box">
        <div id="roster-wrap"><div class="empty">Bot offline or no data</div></div>
        <div class="bulk-toolbar" id="roster-bulk-toolbar">
          <span class="bulk-toolbar-label">Selected:</span>
          <span id="roster-bulk-count" style="color:#ff6600;font-size:.78em;letter-spacing:1px;margin-right:8px">0</span>
          <button class="btn btn-primary btn-sm" onclick="batchRosterAllowlist()">&#x2713; Allowlist</button>
          <button class="btn btn-danger btn-sm" onclick="batchRosterBan()">&#x26D4; Ban</button>
          <button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="batchRosterPardon()">&#x2715; Pardon</button>
        </div>
        <div id="quick-action-bar" style="position:sticky;bottom:0;background:var(--bg-surface);border-top:1px solid var(--accent-dim);padding:8px 14px;display:flex;gap:6px;align-items:center;flex-wrap:wrap;z-index:10;margin-top:8px">
          <span style="color:#555;font-size:.65em;letter-spacing:2px;text-transform:uppercase;margin-right:6px">Quick Actions</span>
          <input type="number" id="qa-bar-mn" placeholder="Member #" min="1" style="width:110px;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none">
          <button class="btn btn-sm" style="border-color:#cc4400;color:#ff6600" onclick="qaBarKick()">&#x1F462; Kick</button>
          <button class="btn btn-sm" style="border-color:#cc2222;color:#ff4444" onclick="qaBarDetain()">&#x1F517; Detain</button>
          <button class="btn btn-sm" style="border-color:#cc8800;color:#ffcc00" onclick="qaBarWarn()">&#x26A0; Warn</button>
          <button class="btn btn-sm" style="border-color:#226622;color:#44cc44" onclick="qaBarAllow()">&#x2713; Allow</button>
          <button class="btn btn-sm" style="border-color:#444;color:#777" onclick="qaBarBan()">&#x26D4; Ban</button>
          <div class="msg" id="qa-bar-msg" style="min-width:100px"></div>
        </div>
      </div>
    </div><!-- /players-main -->
  </div><!-- /players-layout -->

  <!-- Allowlist + Ban List -->
  <div class="grid2">
    <div class="admin-section">
      <div class="section-title">Allowlist <span id="al-count" class="sec-count"></span></div>
      <div class="section-body">
        <div class="al-input-row">
          <input type="number" id="al-input" placeholder="Member number (e.g. 12345)" min="1">
          <button class="btn btn-primary" onclick="allowlistAdd()">+ Add</button>
        </div>
        <input class="tbl-search" id="al-search" placeholder="&#x1F50D; Filter by member number…" oninput="filterTable('al-table','al-search')">
        <div class="al-table" id="al-table"><div class="empty">No members allowlisted</div></div>
        <div class="msg" id="al-msg"></div>
      </div>
    </div>
    <div class="admin-section">
      <div class="section-title">Ban List <span id="bl-count" class="sec-count"></span></div>
      <div class="section-body">
        <div class="al-input-row">
          <input type="number" id="bl-input" placeholder="Member number (e.g. 12345)" min="1" style="flex:1">
          <input type="text" id="bl-reason" placeholder="Reason (optional)" style="flex:2;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit">
          <input type="number" id="bl-duration" placeholder="Perm" step="1" style="width:80px;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit" title="Duration in minutes (blank = permanent)">
          <button class="btn btn-danger" onclick="banlistAdd()">&#x26D4; Ban</button>
          <button class="btn btn-primary" onclick="banlistRemove()">Unban</button>
        </div>
        <input class="tbl-search" id="bl-search" placeholder="&#x1F50D; Filter by member number or reason…" oninput="filterTable('bl-table','bl-search')">
        <div class="al-table" id="bl-table"><div class="empty">No members banned</div></div>
        <div class="msg" id="bl-msg"></div>
      </div>
    </div>
  </div>

  <!-- Temp Allowlist + Trusted Members -->
  <div class="grid2">
    <div class="admin-section">
      <div class="section-title">&#x23F0; Temp Allowlist <span id="ta-count" class="sec-count"></span></div>
      <div class="section-body">
        <div class="al-input-row">
          <input type="number" id="ta-input" placeholder="Member number" min="1" style="flex:1">
          <input type="number" id="ta-mins" placeholder="Minutes" min="1" step="1" style="width:90px;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit">
          <button class="btn btn-primary" onclick="tempAllowlistAdd()">&#x23F3; Temp Exempt</button>
        </div>
        <div class="al-table" id="ta-table"><div class="empty">No active temp exemptions</div></div>
        <div class="msg" id="ta-msg"></div>
      </div>
    </div>
    <div class="admin-section">
      <div class="section-title">&#x1F3C5; Trusted Members <span id="tm-count" class="sec-count"></span></div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Trusted inmates get a longer grace period (kick timer × trust multiplier). Configure multiplier in Settings.</p>
        <div class="al-input-row">
          <input type="number" id="tm-input" placeholder="Member number" min="1">
          <button class="btn btn-primary" onclick="trustAdd()">+ Add Trusted</button>
        </div>
        <input class="tbl-search" id="tm-search" placeholder="&#x1F50D; Filter…" oninput="filterTable('tm-table','tm-search')">
        <div class="al-table" id="tm-table"><div class="empty">No trusted members</div></div>
        <div class="msg" id="tm-msg"></div>
      </div>
    </div>
  </div>

  <!-- Watch List -->
  <div class="admin-section">
    <div class="section-title">&#x1F441; Watch List <span id="wl-count" class="sec-count"></span>
      <button class="section-title-btn" onclick="loadWatchList()">&#x21BB; Refresh</button>
    </div>
    <div class="section-body">
      <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Watched players are not blocked but the bot whispers all on-duty wardens when they join. Use <code style="color:#ff6600">/bot watch add/remove &lt;#&gt;</code> in-game or the panel below.</p>
      <div class="al-input-row">
        <input type="number" id="wl-input" placeholder="Member number" min="1" style="flex:1">
        <input type="text" id="wl-reason" placeholder="Reason (optional)" class="wl-reason-input">
        <input type="number" id="wl-hours" placeholder="Hours (optional)" min="0.5" step="0.5" style="flex:1;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit" title="Leave blank for permanent watch">
        <button class="btn btn-primary" onclick="watchlistAdd()">&#x1F441; Add</button>
        <button class="btn btn-danger" onclick="watchlistRemove()">&#x2715; Remove</button>
      </div>
      <div class="msg" id="wl-msg"></div>
      <div class="al-table" id="wl-table" style="max-height:240px"><div class="empty">No members on watch list</div></div>
    </div>
  </div>

  <!-- Live Chat Monitor -->
  <div class="admin-section" id="chat-monitor-section" style="display:none">
    <div class="section-title">&#x1F4AC; Live Chat Monitor
      <button class="section-title-btn" onclick="loadChatLog()">&#x21BB; Refresh</button>
    </div>
    <div class="section-body">
      <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Recent room chat messages (last 50). Requires chat monitor feature enabled.</p>
      <div id="chat-log-list" style="max-height:320px;overflow-y:auto;font-size:.78em;line-height:1.7;background:#0e0e0e;padding:8px;border:1px solid #2a1800"></div>
    </div>
  </div>

  <!-- Player Notes -->
  <div class="admin-section">
    <div class="section-title">
      Player Notes
      <button class="section-title-btn" onclick="loadNotes()">&#x21BB; Refresh</button>
    </div>
    <div class="section-body">
      <div class="al-input-row">
        <input type="number" id="note-input-mn" placeholder="Member number" min="1" style="flex:1">
        <input type="text" id="note-input-text" placeholder="Note text (leave blank to delete)" style="flex:3;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit">
        <button class="btn btn-primary" onclick="saveNoteForm()">&#x2713; Save</button>
      </div>
      <div class="msg" id="note-msg"></div>
      <input class="tbl-search" id="note-search" placeholder="&#x1F50D; Filter notes by member number or text…" oninput="filterTable('note-table','note-search')">
      <div class="al-table" id="note-table" style="max-height:320px"><div class="empty">No notes</div></div>
    </div>
  </div>

  <!-- Clear Offences -->
  <div class="admin-section">
    <div class="section-title">
      Clear Offences
      <div style="display:flex;gap:6px">
        <a href="/api/export/offenses?format=csv" class="section-title-btn" style="text-decoration:none">&#x2B07; CSV</a>
        <a href="/api/export/offenses?format=json" class="section-title-btn" style="text-decoration:none">&#x2B07; JSON</a>
      </div>
    </div>
    <div class="section-body">
      <div class="al-input-row">
        <input type="number" id="off-input" placeholder="Member number (leave blank to clear all)" min="1" style="flex:1">
        <button class="btn btn-danger" onclick="clearOffenses()">&#x2715; Clear Offences</button>
      </div>
      <div class="msg" id="off-msg"></div>
    </div>
  </div>

</div><!-- /tab-players -->`;
}
