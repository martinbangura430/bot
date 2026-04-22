export function roomsTabHtml(): string {
    return `<div id="tab-rooms" class="tab-pane">
  <div class="subtab-intro" style="margin-bottom:16px">
    <div class="subtab-intro-title">&#x1F4E1; Room Instances</div>
    <div class="subtab-intro-copy">Configure multiple bot room instances running inside a single process. Each entry gets its own connection, game, and data directory. Config changes take effect after the next bot restart; Start/Stop controls act immediately when the bot's <code style="color:var(--accent)">health_port</code> is configured.</div>
  </div>

  <div class="admin-section">
    <div class="section-title">&#x1F4E1; Configured Rooms
      <button class="section-title-btn" onclick="loadRoomsConfig()">&#x21BB; Refresh</button>
      <button class="btn btn-primary btn-sm" style="margin-left:8px" onclick="openRoomModal(null)">+ Add Room</button>
    </div>
    <div class="section-body">
      <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:12px">
        When <code style="color:var(--accent)">rooms[]</code> is populated the bot runs in multi-room mode.
        If the array is empty, the bot uses the top-level <code style="color:var(--accent)">user/password/room/game</code> fields (single-room mode).
        A <strong>bot restart is required</strong> for new/removed rooms to take effect.
      </p>
      <div class="table-scroll">
        <table id="rooms-config-table" style="width:100%;border-collapse:collapse;font-size:.82em">
          <thead>
            <tr style="color:var(--text-muted);font-size:.68em;letter-spacing:2px;text-transform:uppercase;border-bottom:1px solid #2a1500">
              <th style="text-align:left;padding:6px 8px">ID</th>
              <th style="text-align:left;padding:6px 8px">Room Name</th>
              <th style="text-align:left;padding:6px 8px">Game</th>
              <th style="text-align:left;padding:6px 8px">User</th>
              <th style="text-align:left;padding:6px 8px">Env</th>
              <th style="text-align:left;padding:6px 8px">Status</th>
              <th style="text-align:center;padding:6px 8px">Actions</th>
            </tr>
          </thead>
          <tbody id="rooms-config-body">
            <tr><td colspan="7" style="color:#555;padding:10px 8px;font-size:.78em">Loading…</td></tr>
          </tbody>
        </table>
      </div>
      <div class="msg" id="rooms-config-msg"></div>
    </div>
  </div>

  <!-- Add / Edit Room Modal -->
  <div id="room-modal-overlay" style="display:none;position:fixed;top:0;left:0;right:0;bottom:0;background:rgba(0,0,0,.7);z-index:1000;align-items:center;justify-content:center">
    <div style="background:#181818;border:1px solid #3a2000;padding:28px 32px;min-width:420px;max-width:600px;width:90%;max-height:90vh;overflow-y:auto;position:relative">
      <div style="font-size:1em;color:var(--accent);letter-spacing:2px;text-transform:uppercase;margin-bottom:18px" id="room-modal-title">Add Room</div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Room ID <span style="color:#f60">*</span></label>
          <input type="text" id="rm-id" placeholder="e.g. voidprison" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
          <p style="color:#555;font-size:.62em;margin:3px 0 0">Lowercase letters, digits, - and _. Cannot be changed after creation.</p>
        </div>
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Environment <span style="color:#f60">*</span></label>
          <select id="rm-env" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit;appearance:none">
            <option value="live">live</option>
            <option value="test">test</option>
          </select>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">BC Username <span style="color:#f60">*</span></label>
          <input type="text" id="rm-user" placeholder="BotAccountName" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
        </div>
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">BC Password <span style="color:#f60">*</span></label>
          <input type="password" id="rm-password" placeholder="(leave blank to keep existing)" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit" autocomplete="new-password">
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px">
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Room Name</label>
          <input type="text" id="rm-room-name" placeholder="My Room" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
        </div>
        <div>
          <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Game</label>
          <select id="rm-game" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit;appearance:none">
            <option value="voidprison">voidprison</option>
            <option value="casino">casino</option>
            <option value="dare">dare</option>
            <option value="petspa">petspa</option>
            <option value="kidnappers">kidnappers</option>
            <option value="roleplay">roleplay</option>
            <option value="combat">combat / dnd</option>
            <option value="maidspartynight">maidspartynight</option>
            <option value="">— none —</option>
          </select>
        </div>
      </div>

      <div style="margin-bottom:14px">
        <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Room Description</label>
        <textarea id="rm-room-description" rows="2" placeholder="Describe this room…" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit;resize:vertical"></textarea>
      </div>

      <!-- Room visibility / access options (Feature 2) -->
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-bottom:14px;padding:12px;border:1px solid #2a1500;background:#111">
        <div style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" id="rm-private" style="width:auto">
          <label for="rm-private" style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Private (hidden from room list)</label>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <input type="checkbox" id="rm-locked" style="width:auto">
          <label for="rm-locked" style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Locked (no new players can join)</label>
        </div>
      </div>

      <div style="margin-bottom:14px">
        <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Data Directory</label>
        <input type="text" id="rm-data-dir" placeholder="./data/&lt;id&gt; (default)" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
        <p style="color:#555;font-size:.62em;margin:3px 0 0">Leave blank to use the default <code>./data/&lt;id&gt;</code> path.</p>
      </div>

      <div id="rm-mongo-section" style="display:none;margin-bottom:14px;padding:12px;border:1px solid #3a2000;background:#141414">
        <div style="color:#ff6600;font-size:.62em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">&#x1F3B2; MongoDB Settings (required for Casino)</div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <div>
            <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">MongoDB URI <span style="color:#f60">*</span></label>
            <input type="text" id="rm-mongo-uri" placeholder="mongodb+srv://user:pass@cluster/…" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
          </div>
          <div>
            <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">Database Name <span style="color:#f60">*</span></label>
            <input type="text" id="rm-mongo-db" placeholder="casino" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.88em;outline:none;font-family:inherit">
          </div>
        </div>
      </div>

      <div id="rm-mapcode-section" style="display:none;margin-bottom:14px;padding:12px;border:1px solid #3a2000;background:#141414">
        <div style="color:#ff6600;font-size:.62em;letter-spacing:2px;text-transform:uppercase;margin-bottom:10px">&#x1F5FA; Room Map Code</div>
        <label style="color:#777;font-size:.62em;letter-spacing:2px;text-transform:uppercase;display:block;margin-bottom:3px">LZ-base64 map code (exported from BC map editor)</label>
        <textarea id="rm-map-code" rows="3" placeholder="Paste LZ-base64 map code here (optional)…" style="width:100%;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:6px 10px;font-size:.68em;outline:none;font-family:inherit;resize:vertical"></textarea>
        <p style="color:#555;font-size:.62em;margin:3px 0 0">Applied automatically when the room starts. Leave blank to use no custom map.</p>
      </div>

      <div style="display:flex;align-items:center;gap:8px;margin-bottom:18px">
        <input type="checkbox" id="rm-invisible" style="width:auto">
        <label for="rm-invisible" style="color:#777;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:0">Invisible (bot hides itself from room)</label>
      </div>

      <div class="msg" id="room-modal-msg" style="margin-bottom:10px"></div>

      <div style="display:flex;gap:10px;justify-content:flex-end">
        <button class="btn" style="border-color:#3a2000;color:#777" onclick="closeRoomModal()">Cancel</button>
        <button class="btn btn-primary" onclick="saveRoomEntry()">&#x2713; Save Room</button>
      </div>
    </div>
  </div>

  <div class="section-savebar">
    <button class="btn btn-primary btn-sm" onclick="openRoomModal(null)">+ Add Room</button>
  </div>
</div><!-- /tab-rooms -->`;
}
