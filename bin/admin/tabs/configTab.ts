export function configTabHtml(): string {
    return `<div id="tab-config" class="tab-pane">
  <div class="config-layout">
    <div class="config-nav-shell">
      <div class="subtab-nav">
        <button class="subtab-btn active" data-subtab="enforcement" data-vop="1" onclick="switchSubtab('enforcement')">&#x1F6A8; Enforcement Policy</button>
        <button class="subtab-btn" data-subtab="room" onclick="switchSubtab('room')">&#x1F3E0; Room Runtime</button>
        <button class="subtab-btn" data-subtab="cells" data-vop="1" onclick="switchSubtab('cells')">&#x1F4CD; Cell Zones</button>
        <button class="subtab-btn" data-subtab="features" data-vop="1" onclick="switchSubtab('features')">&#x2699;&#xFE0F; Features</button>
        <button class="subtab-btn" data-subtab="messages" data-vop="1" onclick="switchSubtab('messages')">&#x1F4AC; Messages</button>
        <button class="subtab-btn" data-subtab="integrations" data-vop="1" onclick="switchSubtab('integrations')">&#x1F517; Integrations</button>
        <button class="subtab-btn" data-subtab="maintenance" data-vop="1" onclick="switchSubtab('maintenance')">&#x1F9F9; Maintenance</button>
      </div>
      <div class="config-layout-copy">Workspace presets change how these navigation controls are surfaced: Classic keeps the top switcher, Focus trims context so editors stay wide, and Operations docks this nav as a persistent rail.</div>
    </div>
    <div class="config-content-shell">
  <!-- Sub-tab: Enforcement -->
  <div id="subtab-enforcement" class="subtab-pane active" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Enforcement Policy</div>
      <div class="subtab-intro-copy">Tune automated enforcement, warder messaging, escalation tiers, keywords, and filters together so behavior changes are easy to review before saving.</div>
    </div>

    <div class="admin-section">
      <div class="section-title">Core Timers &amp; Duty Messaging</div>
      <div class="section-body" style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
        <div>
          <div class="srow2"><label>Kick after</label><input type="number" id="cfg-kick" min="0.5" max="60" step="0.5"><span class="unit">min</span></div>
          <div class="srow2"><label>Warn at</label><input type="number" id="cfg-warn" min="0.5" max="60" step="0.5"><span class="unit">min</span></div>
          <div class="srow2"><label>Join grace period</label><input type="number" id="cfg-join" min="0" max="60" step="1"><span class="unit">sec</span></div>
          <div class="srow2"><label>Auto-ban after</label><input type="number" id="cfg-autoban" min="1" max="99" step="1"><span class="unit">offense(s)</span></div>
          <div class="srow2"><label>Auto-release detained after</label><input type="number" id="cfg-restrain-minutes" min="0" max="1440" step="1"><span class="unit">min (0=off)</span></div>
          <div class="srow2"><label>Trust multiplier</label><input type="number" id="cfg-trust-multiplier" min="1" max="10" step="0.5"><span class="unit">×</span></div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px;margin-top:6px">
            <input type="checkbox" id="cfg-warden-duty" style="width:auto">
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Enable warden on/off duty announcements</label>
          </div>
          <div style="margin-bottom:6px">
            <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">On-duty message ({name}, {number})</label>
            <input type="text" id="cfg-warden-on-msg" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" placeholder="&#x26A0; WARDEN ON DUTY: {name} has entered the prison.">
          </div>
          <div style="margin-bottom:10px">
            <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Off-duty message ({name}, {number})</label>
            <input type="text" id="cfg-warden-off-msg" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" placeholder="&#x2713; WARDEN OFF DUTY: {name} has left the prison.">
          </div>
          <button class="btn btn-primary" style="margin-top:12px" onclick="saveSettings()">&#x2713; Save Settings</button>
          <div class="msg" id="cfg-msg"></div>
        </div>
        <div>
          <span class="outfit-label">Guard Outfit Code (!uniform)</span>
          <textarea id="cfg-guard-outfit" class="outfit-input" placeholder="Paste LZ-base64 bundle from BC wardrobe Export"></textarea>
          <span class="outfit-label">Inmate Outfit Code (!inmate)</span>
          <textarea id="cfg-inmate-outfit" class="outfit-input" placeholder="Paste LZ-base64 bundle from BC wardrobe Export"></textarea>
          <span class="outfit-label">Restrain Outfit Code</span>
          <textarea id="cfg-restrain-outfit" class="outfit-input" placeholder="Paste LZ-base64 bundle — applied when tying up non-latex players"></textarea>
          <span class="outfit-label">Enforcement Mode</span>
          <select id="cfg-restrain-mode" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:8px 10px;font-size:.88em;outline:none;font-family:inherit;appearance:none;cursor:pointer">
            <option value="kick">Kick — remove non-latex players from the room</option>
            <option value="restrain">Tie Up — apply Restrain Outfit to non-latex players</option>
            <option value="none">None — warn only, no enforcement action</option>
          </select>
          <button class="btn btn-primary" style="margin-top:12px" onclick="saveOutfits()">&#x2713; Save Outfits &amp; Mode</button>
          <div class="msg" id="outfit-msg"></div>
        </div>
      </div>
    </div>

    <div class="admin-section">
      <div class="section-title">&#x1F6A8; Offense Escalation Tiers
        <span style="color:#555;font-size:.78em;font-weight:normal;letter-spacing:1px">(overrides Auto-ban threshold when configured)</span>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Define what action the bot takes at each offense count. The highest matching tier wins. Leave empty to use the legacy Auto-ban threshold above.</p>
        <div id="tier-rows"></div>
        <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
          <button class="btn btn-primary btn-sm" onclick="_tiersDirty=true;addTierRow()">+ Add Tier</button>
          <button class="btn btn-primary" onclick="saveTiers()">&#x2713; Save Tiers</button>
        </div>
        <div class="msg" id="tier-msg"></div>
      </div>
    </div>

    <div class="grid2">
      <div class="admin-section">
        <div class="section-title">Approved Keywords</div>
        <div class="section-body">
          <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:5px">Additional keywords beyond "latex" (comma-separated)</label>
          <input type="text" id="cfg-keywords" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:8px 12px;font-size:.88em;outline:none;font-family:inherit" placeholder="e.g. rubber, pvc, vinyl">
          <button class="btn btn-primary" style="margin-top:10px" onclick="saveKeywords()">&#x2713; Save Keywords</button>
          <div class="msg" id="kw-msg"></div>
        </div>
      </div>
      <div class="admin-section">
        <div class="section-title">&#x1F507; Chat Filters</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Admins and allowlisted members are exempt. First violation warns; repeat violations apply the configured action.</p>
          <div id="filter-rows"></div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" onclick="_filtersDirty=true;addFilterRow()">+ Add Filter</button>
            <button class="btn btn-primary" onclick="saveChatFilters()">&#x2713; Save Filters</button>
          </div>
          <div class="msg" id="filter-msg"></div>
        </div>
      </div>
    </div>

    <div class="section-savebar">
      <button class="btn btn-primary btn-sm" onclick="saveSettings()">Save Settings</button>
      <button class="btn btn-primary btn-sm" onclick="saveOutfits()">Save Outfits</button>
      <button class="btn btn-primary btn-sm" onclick="saveTiers()">Save Tiers</button>
      <button class="btn btn-primary btn-sm" onclick="saveChatFilters()">Save Filters</button>
    </div>
  </div><!-- /subtab-enforcement -->

  <!-- Sub-tab: Room & Announcements -->
  <div id="subtab-room" class="subtab-pane">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Room Runtime</div>
      <div class="subtab-intro-copy">Keep room presentation, messaging, and access windows in one place so runtime changes and player-facing announcements stay aligned.</div>
    </div>

    <div class="grid2">
      <div class="admin-section">
        <div class="section-title">Room Settings</div>
        <div class="section-body" style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
          <div>
            <div class="srow2" style="align-items:flex-start;flex-direction:column;gap:5px">
              <label style="min-width:unset">Room Name</label>
              <input type="text" id="cfg-room-name" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.9em;outline:none;font-family:inherit;text-align:left;transition:border-color .15s" placeholder="My Room">
            </div>
            <div class="srow2" style="align-items:flex-start;flex-direction:column;gap:5px;margin-top:10px">
              <label style="min-width:unset">Room Description</label>
              <textarea id="cfg-room-description" class="outfit-input" rows="3" placeholder="Describe your room..."></textarea>
            </div>
          </div>
          <div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <input type="checkbox" id="cfg-room-private" style="width:auto">
              <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Private (hidden from public list)</label>
            </div>
            <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
              <input type="checkbox" id="cfg-room-locked" style="width:auto">
              <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Locked (no new players can join)</label>
            </div>
            <p style="color:#555;font-size:.68em;letter-spacing:1px;margin-bottom:12px">Changes apply on next bot restart.</p>
            <button class="btn btn-primary" onclick="saveRoomSettings()">&#x2713; Save Room Settings</button>
            <div class="msg" id="room-msg"></div>
          </div>
        </div>
      </div>
      <div class="admin-section">
        <div class="section-title">Room Join Announcement</div>
        <div class="section-body">
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">
            <input type="checkbox" id="cfg-announce-enabled" style="width:auto">
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Enable (post on bot start &amp; first player entry)</label>
          </div>
          <textarea id="cfg-announce-text" class="outfit-input" placeholder="Welcome to Void Prison! This room enforces a latex dress code."></textarea>
          <button class="btn btn-primary" style="margin-top:10px" onclick="saveAnnouncement()">&#x2713; Save Announcement</button>
          <div class="msg" id="ann-msg"></div>
        </div>
      </div>
    <div class="section-savebar">
      <button class="btn btn-primary btn-sm" onclick="saveRoomSettings()">Save Room</button>
      <button class="btn btn-primary btn-sm" onclick="saveAnnouncement()">Save Join Text</button>
      <button class="btn btn-primary btn-sm" onclick="saveMapCode()">Save Map</button>
      <button class="btn btn-primary btn-sm" onclick="saveAnnouncements()">Save Recurring</button>
      <button class="btn btn-primary btn-sm" onclick="saveSchedule()">Save Schedule</button>
    </div>
    </div>

    <div class="admin-section">
      <div class="section-title">Room Map Code</div>
      <div class="section-body">
        <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:5px">Current map code (LZ-base64, exported from BC map editor)</label>
        <textarea id="cfg-map-code" class="outfit-input" style="min-height:72px;font-size:.68em;" placeholder="Paste new LZ-base64 map code here to update the room map…"></textarea>
        <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="saveMapCode()">&#x1F4BE; Save Map Code</button>
          <button class="btn" style="border-color:#3a2000;color:#777" onclick="copyMapCode()">&#x2398; Copy</button>
        </div>
        <div class="msg" id="map-code-msg"></div>
      </div>
    </div>

    <div class="grid2">
      <div class="admin-section">
        <div class="section-title">&#x1F4E2; Recurring Announcements</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Posts to room chat on a fixed interval. Hot-reloads when saved.</p>
          <div id="ann-rows"></div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" onclick="_annsDirty=true;addAnnouncementRow()">+ Add Announcement</button>
            <button class="btn btn-primary" onclick="saveAnnouncements()">&#x2713; Save Announcements</button>
          </div>
          <div class="msg" id="ann-sched-msg"></div>
        </div>
      </div>
      <div class="admin-section">
        <div class="section-title">&#x1F4C5; Room Schedule</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Define weekly open hours. Outside scheduled windows the bot locks the room and posts a message. Use <code style="color:#ff6600">/bot schedule override open/closed/clear</code> to temporarily override.</p>
          <div id="sched-override-badge" style="display:none;margin-bottom:10px;padding:6px 10px;background:#2a1500;border:1px solid #ff6600;border-radius:4px;font-size:.78em;color:#ff6600"></div>
          <div id="sched-next-window" style="display:none;margin-bottom:10px;font-size:.72em;color:#777"></div>
          <div style="display:flex;align-items:center;gap:8px;margin-bottom:12px">
            <input type="checkbox" id="sched-enabled" style="width:auto">
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Enable automatic schedule</label>
          </div>
          <div style="margin-bottom:10px">
            <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Timezone (IANA, e.g. UTC, Europe/London)</label>
            <input type="text" id="sched-tz" value="UTC" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit;width:200px">
          </div>
          <div id="sched-windows"></div>
          <div style="display:flex;gap:8px;margin-top:8px;flex-wrap:wrap">
            <button class="btn btn-primary btn-sm" onclick="addSchedWindow()">+ Add Window</button>
            <button class="btn btn-primary" onclick="saveSchedule()">&#x2713; Save Schedule</button>
          </div>
          <div class="msg" id="sched-msg"></div>
        </div>
      </div>
    </div>

  </div><!-- /subtab-room -->

  <!-- Sub-tab: Cell Zones -->
  <div id="subtab-cells" class="subtab-pane" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Cell Zones</div>
      <div class="subtab-intro-copy">Define named cell zones using map coordinates. Inmates assigned to a cell are kicked if they leave and fail to return within the configured time. Use <code style="color:var(--accent)">/bot cell assign &lt;#&gt;</code> to assign an inmate to the cell they are currently standing in, or <code style="color:var(--accent)">/bot cell assign &lt;#&gt; &lt;cellName&gt;</code> to assign by name.</div>
    </div>

    <div class="admin-section">
      <div class="section-title">&#x1F5C3;&#xFE0F; VOP Database Cells <button class="btn btn-sm" onclick="loadVopCellInmates()" style="margin-left:10px;font-size:.68em;padding:2px 10px;letter-spacing:1px" title="Refresh from VOP database">&#x21BB; Refresh</button></div>
      <div class="section-body">
        <div class="table-scroll"><table id="vop-db-cells-table" style="width:100%;border-collapse:collapse;font-size:.8em;margin-bottom:6px">
          <thead>
            <tr style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #2a1500">
              <th style="text-align:left;padding:6px 8px">Cell</th>
              <th style="text-align:left;padding:6px 8px">Block</th>
              <th style="text-align:center;padding:6px 8px">Occupancy</th>
              <th style="text-align:left;padding:6px 8px">Inmates</th>
            </tr>
          </thead>
          <tbody id="vop-db-cells-body">
            <tr><td colspan="4" style="color:#555;padding:10px 8px;font-size:.78em">Loading…</td></tr>
          </tbody>
        </table></div>
        <p style="color:#555;font-size:.65em;margin:0">Pulled live from VOP.db. Shows all cells including empty ones.</p>
      </div>
    </div>

    <div class="admin-section">
      <div class="section-title">&#x1F4CB; Bot Cell Zones <button class="btn btn-sm" onclick="loadVopCellInmates()" style="margin-left:10px;font-size:.68em;padding:2px 10px;letter-spacing:1px" title="Refresh occupancy from VOP database">&#x21BB; Refresh Occupancy</button></div>
      <div class="section-body">
        <div class="table-scroll"><table id="cell-zones-table" style="width:100%;border-collapse:collapse;font-size:.8em;margin-bottom:14px">
          <thead>
            <tr style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #2a1500">
              <th style="text-align:left;padding:6px 8px">Name</th>
              <th style="text-align:center;padding:6px 8px">X</th>
              <th style="text-align:center;padding:6px 8px">Y</th>
              <th style="text-align:center;padding:6px 8px">Width</th>
              <th style="text-align:center;padding:6px 8px">Height</th>
              <th style="text-align:left;padding:6px 8px">Assigned Inmate</th>
              <th style="text-align:center;padding:6px 8px">In cell?</th>
              <th style="text-align:left;padding:6px 8px">Assign</th>
              <th style="text-align:center;padding:6px 8px"></th>
            </tr>
          </thead>
          <tbody id="cell-zones-body">
            <tr id="cell-zones-empty"><td colspan="9" style="color:#555;padding:10px 8px;font-size:.78em">No cell zones defined.</td></tr>
          </tbody>
        </table></div>

        <div style="background:var(--bg-black);border:1px solid #2a1500;padding:14px 16px;margin-bottom:14px">
          <div id="cell-zone-form-title" style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">Add Cell Zone</div>
          <div id="cell-vop-row" style="display:none;margin-bottom:10px">
            <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Select from VOP cells</label>
            <div style="display:flex;gap:8px;align-items:center">
              <select id="cell-vop-select" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit;flex:1" onchange="cellVopSelectChange()">
                <option value="">— choose a VOP room —</option>
              </select>
              <button class="btn btn-sm" onclick="loadVopRooms()" style="white-space:nowrap">&#x21BB; Refresh VOP</button>
            </div>
          </div>
          <div style="display:grid;grid-template-columns:2fr 1fr 1fr 1fr 1fr auto;gap:8px;align-items:end;flex-wrap:wrap">
            <div>
              <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Name</label>
              <input type="text" id="cell-add-name" placeholder="e.g. cell1 or maxsec1" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <div>
              <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">X</label>
              <input type="number" id="cell-add-x" min="0" max="200" step="1" value="0" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <div>
              <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Y</label>
              <input type="number" id="cell-add-y" min="0" max="200" step="1" value="0" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <div>
              <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Width</label>
              <input type="number" id="cell-add-width" min="1" max="50" step="1" value="1" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <div>
              <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Height</label>
              <input type="number" id="cell-add-height" min="1" max="50" step="1" value="1" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <div style="display:flex;flex-direction:column;gap:4px">
              <button id="cell-zone-add-btn" class="btn btn-primary" onclick="cellZoneAdd()" style="white-space:nowrap;padding:6px 14px">+ Add</button>
              <button id="cell-zone-cancel-btn" class="btn" onclick="cellZoneCancelEdit()" style="display:none;white-space:nowrap;padding:6px 14px;border-color:#555;color:#aaa">✕ Cancel</button>
            </div>
          </div>
          <div style="margin-top:8px">
            <label style="color:#555;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Door Tiles (x,y pairs — space separated)</label>
            <input type="text" id="cell-add-door-tiles" placeholder="e.g. 5,10 5,11" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            <span style="color:#555;font-size:.65em">Optional. Used by Cell Door Lock to swap these tiles to admin-only doors when an inmate is assigned.</span>
          </div>
          <div class="msg" id="cell-add-msg" style="margin-top:8px"></div>
        </div>

        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <button class="btn btn-primary" onclick="saveCellZones()">&#x2713; Save Cell Zones</button>
          <span style="color:#555;font-size:.72em">Changes persist to config.json and hot-reload into the bot.</span>
        </div>
        <div class="msg" id="cell-zones-msg" style="margin-top:8px"></div>

        <div style="margin-top:16px;padding:12px 14px;background:var(--bg-black);border:1px solid #2a1500">
          <div style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">&#x21A9;&#xFE0F; Rejoin Teleport</div>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#ccc;font-size:.82em;margin-bottom:8px">
            <input type="checkbox" id="cell-rejoin-enabled" onchange="cellRejoinToggle()">
            Enable cell rejoin enforcement (teleport inmates back to their cell on login)
          </label>
          <div id="cell-rejoin-delay-row" style="display:none;align-items:center;gap:8px">
            <label style="color:#555;font-size:.68em;letter-spacing:2px;text-transform:uppercase;white-space:nowrap">Delay before teleport</label>
            <input type="number" id="cell-rejoin-secs" min="1" max="300" step="1" value="10" style="width:80px;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-size:.82em;outline:none;font-family:inherit">
            <span style="color:#555;font-size:.78em">seconds (after the warning whisper)</span>
          </div>
        </div>

        <div style="margin-top:12px;padding:12px 14px;background:var(--bg-black);border:1px solid #2a1500">
          <div style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">&#x1F512; Cell Door Lock</div>
          <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#ccc;font-size:.82em;margin-bottom:6px">
            <input type="checkbox" id="cell-door-lock-enabled" onchange="setCellZonesDirty()">
            Lock cell doors when an inmate is assigned (requires door_tiles on each zone)
          </label>
          <span style="color:#555;font-size:.65em">When enabled, the bot changes door tiles defined on each zone to admin-only doors on assignment and restores them on unassignment.</span>
        </div>

        <div style="margin-top:12px;padding:12px 14px;background:var(--bg-black);border:1px solid #2a1500">
          <div style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">&#x23F1; Cell Return Timer</div>
          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;white-space:nowrap">Return window</label>
            <input type="number" id="cell-return-minutes" min="0" max="60" step="1" value="2" onchange="setCellZonesDirty()" style="width:80px;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-size:.82em;outline:none;font-family:inherit">
            <span style="color:#555;font-size:.78em">minutes an inmate has to return to their cell before being kicked (0 = disabled)</span>
          </div>
        </div>
      </div>
    </div>

    <div class="section-savebar">
      <button class="btn btn-primary btn-sm" onclick="saveCellZones()">Save Cell Zones</button>
    </div>
  </div><!-- /subtab-cells -->

  <!-- Sub-tab: Features -->
  <div id="subtab-features" class="subtab-pane" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Feature Toggles</div>
      <div class="subtab-intro-copy">Enable or disable individual prison bot features.</div>
    </div>
    <div class="admin-section">
      <div class="section-title">Feature Toggles</div>
      <div class="section-body">
        <div class="msg" id="feat-msg"></div>
        <div style="display:flex;flex-direction:column;gap:12px">

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-cell-capacity" onchange="setFeatDirty()"> Cell capacity limits
            </label>
            <span style="color:#555;font-size:.72em">Alert wardens when a cell zone reaches max_occupancy</span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-door-enforcement" onchange="setFeatDirty()"> Door enforcement
            </label>
            <span style="color:#555;font-size:.72em">Warn and kick inmates who pass through key-locked doors without a key</span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-warden-dm" onchange="setFeatDirty()"> Warden DM relay
            </label>
            <span style="color:#555;font-size:.72em">Wardens can relay messages to inmates via /bot dm</span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-inmate-profile" onchange="setFeatDirty()"> Enhanced inmate profile
            </label>
            <span style="color:#555;font-size:.72em">Show cell assignment, good-time and parole ETA in /bot myinfo</span>
          </div>

          <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-release-poll" onchange="setFeatDirty()"> Inmate self-service release poll
            </label>
            <span style="color:#555;font-size:.72em">Detained inmates can request a democratic release vote (/bot poll)</span>
          </div>

          <div style="display:flex;flex-direction:column;gap:6px" id="feat-poll-opts">
            <div class="srow2" style="margin-left:24px">
              <label>Poll quorum (min wardens)</label>
              <input type="number" id="feat-poll-min-wardens" min="1" max="10" step="1" value="1" onchange="setFeatDirty()">
            </div>
            <div class="srow2" style="margin-left:24px">
              <label>Poll duration</label>
              <input type="number" id="feat-poll-duration" min="1" max="60" step="1" value="5" onchange="setFeatDirty()">
              <span class="unit">min</span>
            </div>
          </div>

          <div style="border-top:1px solid #2a1800;padding-top:12px;display:flex;flex-direction:column;gap:10px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-quiet-hours" onchange="setFeatDirty()"> Quiet hours
            </label>
            <span style="color:#555;font-size:.72em">Suppress recurring announcements during these hours (UTC)</span>
            <div style="display:flex;gap:10px;align-items:center;margin-left:24px;flex-wrap:wrap">
              <label style="color:#777;font-size:.72em">Start:</label>
              <input type="time" id="feat-quiet-start" value="22:00" onchange="setFeatDirty()" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none">
              <label style="color:#777;font-size:.72em">End:</label>
              <input type="time" id="feat-quiet-end" value="08:00" onchange="setFeatDirty()" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none">
            </div>
          </div>

          <div style="border-top:1px solid #2a1800;padding-top:12px;display:flex;flex-direction:column;gap:10px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-heatmap" onchange="setFeatDirty()"> Session heatmaps
            </label>
            <span style="color:#555;font-size:.72em">Track tile occupancy and render a spatial heatmap on the Map tab</span>
          </div>

          <div style="border-top:1px solid #2a1800;padding-top:12px;display:flex;flex-direction:column;gap:10px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-identity-lookup" onchange="setFeatDirty()"> External identity lookup
            </label>
            <div class="srow2" style="margin-left:24px">
              <label>Lookup URL</label>
              <input type="text" id="feat-identity-url" placeholder="https://example.com/lookup" onchange="setFeatDirty()" style="width:320px;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:8px 12px;font-size:.82em;outline:none;font-family:inherit">
            </div>
            <span style="color:#555;font-size:.72em;margin-left:24px">Called with ?mn=&lt;memberNumber&gt;. Response: {"note":"..."}</span>
          </div>

          <div style="border-top:1px solid #2a1800;padding-top:12px">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;color:#aaa;font-size:.82em">
              <input type="checkbox" id="feat-chat-monitor" onchange="setFeatDirty()"> Live chat monitor
            </label>
            <span style="color:#555;font-size:.72em;display:block;margin-top:4px">Capture room chat and display in admin panel</span>
          </div>

          <div style="border-top:1px solid #2a1800;padding-top:12px;display:flex;flex-direction:column;gap:10px">
            <div style="color:var(--accent);font-size:.68em;letter-spacing:2px;text-transform:uppercase">&#x1F3C5; Parole &amp; Good-Time Reward</div>
            <div class="srow2">
              <label>Parole threshold</label>
              <input type="number" id="feat-parole-minutes" min="0" max="10080" step="1" value="0" onchange="setFeatDirty()">
              <span class="unit">min in-room (0=off)</span>
            </div>
            <div class="srow2">
              <label>Good-time reward trigger</label>
              <input type="number" id="feat-goodtime-reward-minutes" min="0" max="10080" step="1" value="0" onchange="setFeatDirty()">
              <span class="unit">min accumulated (0=off)</span>
            </div>
            <div class="srow2">
              <label>Good-time reward duration</label>
              <input type="number" id="feat-goodtime-reward-hours" min="1" max="720" step="1" value="2" onchange="setFeatDirty()">
              <span class="unit">hours temp-allowlist</span>
            </div>
            <span style="color:#555;font-size:.72em">Requires <code style="color:#ff6600">stats_db_path</code> to be configured. Parole threshold notifies detained inmates when they have accumulated enough good time.</span>
          </div>

        </div>

        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="feat-save-btn" onclick="saveFeatures()" disabled>&#x2713; Save Features</button>
        </div>
      </div>
    </div>
  </div><!-- /subtab-features -->

  <!-- Sub-tab: Messages & Prompts -->
  <div id="subtab-messages" class="subtab-pane" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Messages &amp; Prompts</div>
      <div class="subtab-intro-copy">Customise the whisper messages sent to inmates for cell enforcement. Leave a field blank to use the built-in default. Supports placeholders where noted.</div>
    </div>
    <div class="admin-section">
      <div class="section-title">&#x1F4AC; Cell Messages</div>
      <div class="section-body">
        <div class="msg" id="msg-cfg-msg"></div>
        <div style="display:flex;flex-direction:column;gap:14px">

          <div>
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:4px">Cell assigned whisper <span style="color:#555;font-size:.9em;text-transform:none;letter-spacing:0">— placeholder: {cell}</span></label>
            <input type="text" id="msg-cell-assigned" placeholder='You have been assigned to cell "{cell}". Please remain in your cell.' style="width:100%;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" oninput="setMsgDirty()">
          </div>

          <div>
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:4px">Cell violation warn whisper <span style="color:#555;font-size:.9em;text-transform:none;letter-spacing:0">— placeholders: {cell}, {minutes}</span></label>
            <input type="text" id="msg-cell-violation-warn" placeholder="⚠️ You have left your assigned cell ({cell}). Return within {minutes} minute(s) or you will be kicked." style="width:100%;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" oninput="setMsgDirty()">
          </div>

          <div>
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:4px">Cell return confirmation whisper</label>
            <input type="text" id="msg-cell-return" placeholder="You have returned to your cell. Good." style="width:100%;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" oninput="setMsgDirty()">
          </div>

          <div>
            <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:4px">Cell rejoin teleport whisper <span style="color:#555;font-size:.9em;text-transform:none;letter-spacing:0">— placeholders: {cell}, {seconds}</span></label>
            <input type="text" id="msg-cell-rejoin" placeholder="⚠️ You have rejoined outside your assigned cell ({cell}). You will be returned to your cell in {seconds} second(s)." style="width:100%;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit" oninput="setMsgDirty()">
          </div>

        </div>
        <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn btn-primary" id="msg-save-btn" onclick="saveMessages()" disabled>&#x2713; Save Messages</button>
        </div>
      </div>
    </div>

    <div class="admin-section">
      <div class="section-title">&#x1F4C5; Scheduled Message Composer
        <button class="section-title-btn" onclick="loadScheduledMessages()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <div style="display:flex;gap:8px;align-items:flex-start;flex-wrap:wrap;margin-bottom:10px">
          <textarea id="sched-msg-text" class="outfit-input" style="flex:3;min-height:52px" placeholder="Message text\u2026"></textarea>
          <div style="display:flex;flex-direction:column;gap:6px">
            <label style="color:#777;font-size:.62em;letter-spacing:1px;text-transform:uppercase">Send at (local time)</label>
            <input type="datetime-local" id="sched-msg-at" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.82em;outline:none;font-family:inherit">
            <button class="btn btn-primary" onclick="createScheduledMessage()">&#x23F0; Schedule</button>
          </div>
        </div>
        <div class="msg" id="sched-msg-create-msg"></div>
        <div id="sched-msg-list"><div class="empty">No scheduled messages</div></div>
      </div>
    </div>
  </div><!-- /subtab-messages -->

  <!-- Sub-tab: Integrations -->
  <div id="subtab-integrations" class="subtab-pane" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Integrations</div>
      <div class="subtab-intro-copy">Configure Discord webhook, identity lookup, and API key rotation.</div>
    </div>
    <div class="admin-section">
      <div class="section-title">&#x1F4E1; Discord Webhook</div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Send a test embed to the configured Discord webhook URL to verify the integration is wired up correctly.</p>
        <button class="btn btn-primary" onclick="testWebhook()">&#x1F4E4; Send Test Webhook</button>
        <div class="msg" id="webhook-msg-integrations" style="min-width:160px"></div>
      </div>
    </div>
    <div class="admin-section">
      <div class="section-title">&#x1F511; API Key Management</div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Rotate the <code style="color:#ff6600">bot_api_key</code> used by VOP to authenticate incoming calls. The new key takes effect immediately without a bot restart.</p>
        <button class="btn btn-primary" onclick="rotateBotApiKey()">&#x1F504; Rotate Bot API Key</button>
        <div class="msg" id="apikey-msg"></div>
      </div>
    </div>
    <div class="section-savebar">
      <button class="btn btn-primary btn-sm" onclick="rotateBotApiKey()">Rotate API Key</button>
    </div>
  </div><!-- /subtab-integrations -->

  <!-- Sub-tab: Maintenance -->
  <div id="subtab-maintenance" class="subtab-pane" data-vop="1">
    <div class="subtab-intro">
      <div class="subtab-intro-title">Maintenance</div>
      <div class="subtab-intro-copy">Handle background upkeep, configuration backup, and scheduled housekeeping tasks.</div>
    </div>
    <div class="grid2">
      <div class="admin-section">
        <div class="section-title">&#x1F9F9; Scheduled Housekeeping</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Runs daily in the bot process. Set 0 to disable a task.</p>
          <div class="srow2"><label>Clear offenses after</label><input type="number" id="hk-offenses" min="0" max="3650" step="1" value="0"><span class="unit">days (0=off)</span></div>
          <div class="srow2"><label>Archive events after</label><input type="number" id="hk-archive" min="0" max="3650" step="1" value="0"><span class="unit">days (0=off)</span></div>
          <div class="srow2"><label>Expire bans after</label><input type="number" id="hk-bans" min="0" max="3650" step="1" value="0"><span class="unit">days (0=off)</span></div>
          <button class="btn btn-primary" style="margin-top:12px" onclick="saveHousekeeping()">&#x2713; Save Housekeeping</button>
          <div class="msg" id="hk-msg"></div>
        </div>
      </div>
      <div class="admin-section" style="margin-bottom:0">
        <div class="section-title">&#x1F4BE; Config Backup &amp; Restore</div>
        <div class="section-body">
          <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">Export the entire VoidPrison config as JSON for backup, or import a previously exported config. Credentials (admin_port, admin_password, vop_db_path) are preserved on import.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
            <a href="/api/config/export" class="btn btn-primary" style="text-decoration:none">&#x2B07; Export Config JSON</a>
          </div>
          <label style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:5px">Import Config (paste JSON)</label>
          <textarea id="cfg-import-text" class="outfit-input" style="min-height:80px;font-size:.68em" placeholder='Paste exported JSON here, e.g. {"kick_minutes":3,"warn_minutes":2,...}'></textarea>
          <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">
            <button class="btn btn-primary" onclick="previewConfigDiff()">&#x1F50D; Preview Diff</button>
            <button class="btn btn-primary" id="cfg-import-confirm-btn" style="display:none" onclick="importConfig()">&#x2B06; Confirm Import</button>
          </div>
          <div id="cfg-diff-viewer" style="display:none;margin-top:10px"></div>
          <div class="msg" id="cfg-import-msg"></div>
        </div>
      </div>
    </div>
    <div class="section-savebar">
      <button class="btn btn-primary btn-sm" onclick="saveHousekeeping()">Save Housekeeping</button>
      <button class="btn btn-primary btn-sm" onclick="previewConfigDiff()">Preview Import Diff</button>
    </div>
  </div><!-- /subtab-maintenance -->
    </div>
  </div>
</div><!-- /tab-config -->`;
}
