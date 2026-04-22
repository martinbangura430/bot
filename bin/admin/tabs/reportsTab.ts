export function reportsTabHtml(): string {
    return `<div id="tab-reports" class="tab-pane">

  <!-- Sub-tab nav -->
  <div class="subtab-nav">
    <button class="subtab-btn rsubtab-btn active" data-rsubtab="overview" onclick="switchRepSubtab('overview')">&#x1F4CA; Overview</button>
    <button class="subtab-btn rsubtab-btn" data-rsubtab="events" onclick="switchRepSubtab('events')">&#x26A1; Events</button>
    <button class="subtab-btn rsubtab-btn" data-rsubtab="wardens" onclick="switchRepSubtab('wardens')">&#x1F9B8; Wardens</button>
    <button class="subtab-btn rsubtab-btn" data-rsubtab="appeals" onclick="switchRepSubtab('appeals')">&#x1F4E9; Appeals &amp; Feedback</button>
    <button class="subtab-btn rsubtab-btn" data-rsubtab="logs" onclick="switchRepSubtab('logs')">&#x1F4CB; Logs</button>
  </div>

  <!-- Sub-tab: Overview -->
  <div id="rsubtab-overview" class="subtab-pane active">

    <div class="admin-section" id="rr-section">
      <div class="section-title">&#x1F4CA; Inmate Return Rate
        <button class="section-title-btn" onclick="loadReturnRate()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:10px">Percentage of kicked/banned players who re-offended within 30 days.</p>
        <div id="return-rate-display" style="font-size:2em;font-weight:700;color:#ff6600">&#x2014;</div>
        <div id="return-rate-detail" style="color:#555;font-size:.72em;margin-top:4px"></div>
      </div>
    </div>

    <div class="admin-section collapsed" id="adv-stats-section" data-on-expand="loadAdvancedStatsOnce">
      <div class="section-title">&#x1F4CA; Advanced Statistics
        <button class="section-title-btn" onclick="loadAdvancedStats()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <div class="grid2">
          <div>
            <div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px">Enforcement Trend — Last 30 Days</div>
            <canvas id="trend-chart" width="600" height="200" style="width:100%;max-width:600px;border:1px solid #3a2000;background:#0d0d0d"></canvas>
          </div>
          <div>
            <div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px">Peak Hours Heatmap (UTC)</div>
            <canvas id="heatmap-chart" width="600" height="200" style="width:100%;max-width:600px;border:1px solid #3a2000;background:#0d0d0d"></canvas>
          </div>
        </div>
        <div class="grid2" style="margin-top:18px">
          <div>
            <div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px">Top Offenders</div>
            <div id="top-offenders-table"><div class="empty">No data</div></div>
          </div>
          <div>
            <div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:8px">Warden Activity (all-time)</div>
            <div id="warden-activity-table"><div class="empty">No data</div></div>
          </div>
        </div>
      </div>
    </div>

    <div class="admin-section collapsed" id="timeline-section">
      <div class="section-title">&#x1F4CA; Enforcement Timeline — Last 24 Hours</div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:8px">Each column = 1 hour. Height = number of enforcement actions in that hour.</p>
        <div id="timeline-chart-wrap" style="overflow-x:auto">
          <canvas id="timeline-chart" width="960" height="120" style="width:100%;max-width:960px;border:1px solid #3a2000;background:#0d0d0d;display:block"></canvas>
        </div>
      </div>
    </div>

  </div><!-- /rsubtab-overview -->

  <!-- Sub-tab: Events -->
  <div id="rsubtab-events" class="subtab-pane">

    <div class="admin-section">
      <div class="section-title">
        Recent Events
        <div style="display:flex;gap:6px">
          <button class="section-title-btn" onclick="loadStatus()">&#x21BB; Refresh</button>
          <a href="/api/export/events?format=csv" class="section-title-btn" style="text-decoration:none">&#x2B07; CSV</a>
          <a href="/api/export/events?format=json" class="section-title-btn" style="text-decoration:none">&#x2B07; JSON</a>
        </div>
      </div>
      <div class="evt-filters">
        <label>Type</label>
        <select id="evt-type-filter" onchange="applyEventFilters()">
          <option value="">All types</option>
        </select>
        <label>Member #</label>
        <input type="number" id="evt-mn-filter" placeholder="Any" min="1" oninput="applyEventFilters()">
        <label>From</label>
        <input type="datetime-local" id="evt-from-filter" onchange="applyEventFilters()">
        <label>To</label>
        <input type="datetime-local" id="evt-to-filter" onchange="applyEventFilters()">
        <button class="gs-clear" onclick="clearEventFilters()">&#x2715; Clear filters</button>
      </div>
      <input class="tbl-search" id="evt-search" placeholder="&#x1F50D; Filter by player, action, or warden…" oninput="applyEventFilters()">
      <div class="al-table" id="evt-table" style="max-height:540px"><div class="empty">No events</div></div>
      <div style="padding:8px 14px;display:flex;align-items:center;gap:10px;border-top:1px solid #3a2000">
        <button class="btn btn-sm" style="border-color:#3a2000;color:#777" id="evt-load-older" onclick="loadOlderEvents()">&#x2B06; Load older events</button>
        <span id="evt-older-msg" style="color:#555;font-size:.72em;letter-spacing:1px"></span>
      </div>
    </div>

  </div><!-- /rsubtab-events -->

  <!-- Sub-tab: Wardens -->
  <div id="rsubtab-wardens" class="subtab-pane">

    <div class="admin-section">
      <div class="section-title">&#x1F9B8; Warden Shifts — Last 30 Days
        <button class="section-title-btn" onclick="loadShiftStats()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <div id="shifts-table"><div class="empty">No shift data</div></div>
      </div>
    </div>

  </div><!-- /rsubtab-wardens -->

  <!-- Sub-tab: Appeals & Feedback -->
  <div id="rsubtab-appeals" class="subtab-pane">

    <div class="admin-section">
      <div class="section-title">&#x1F4E9; Pending Appeals
        <button class="section-title-btn" onclick="loadAppeals()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:8px">In-game appeal submissions from detained players. Approve to release, Deny to notify the player.</p>
        <div id="appeals-table"><div class="empty">Loading…</div></div>
      </div>
    </div>

    <div class="admin-section">
      <div class="section-title">&#x1F4AC; Player Feedback
        <button class="section-title-btn" onclick="loadFeedback()">&#x21BB; Refresh</button>
      </div>
      <div class="section-body">
        <p style="color:#555;font-size:.72em;letter-spacing:1px;margin-bottom:8px">Submissions from players via <code style="color:#ff6600">/bot feedback &lt;text&gt;</code>. Click Dismiss to hide an entry once reviewed.</p>
        <div class="msg" id="feedback-msg"></div>
        <div id="feedback-table"><div class="empty">Loading…</div></div>
      </div>
    </div>

  </div><!-- /rsubtab-appeals -->

  <!-- Sub-tab: Logs -->
  <div id="rsubtab-logs" class="subtab-pane">

    <div class="admin-section">
      <div class="section-title">
        Bot Logs
        <button class="section-title-btn" onclick="loadLogs()">&#x21BB; Refresh</button>
      </div>
      <div class="logbox" id="logbox">Loading...</div>
    </div>

    <div class="admin-section">
      <div class="section-title">Wooden Sign Log</div>
      <div class="al-table" id="sign-table" style="max-height:320px"><div class="empty">No sign placements recorded</div></div>
    </div>

  </div><!-- /rsubtab-logs -->

</div><!-- /tab-reports -->`;
}
