export function mapTabHtml(): string {
    return `<div id="tab-map" class="tab-pane">
  <div class="admin-section">
    <div class="section-title">&#x1F5FA; Room Map
      <span id="map-lg-source" style="font-size:.7em;color:#555;font-weight:normal;margin-left:8px"></span>
    </div>
    <div class="section-body" style="padding-bottom:6px">
      <!-- Row 1: layers + zoom + coord HUD + refresh -->
      <div class="map-lg-controls">
        <label><input type="checkbox" id="map-show-zones" checked onchange="renderFullscreenMap(_cachedStatus)"> Show zones</label>
        <label><input type="checkbox" id="map-show-players" checked onchange="renderFullscreenMap(_cachedStatus)"> Show players</label>
        <label><input type="checkbox" id="map-show-grid" onchange="renderFullscreenMap(_cachedStatus)"> Grid</label>
        <label><input type="checkbox" id="map-show-violations" checked onchange="renderFullscreenMap(_cachedStatus)"> Violations</label>
        <div style="display:flex;align-items:center;gap:4px">
          <button class="map-zoom-btn" onclick="mapZoomOut()" title="Zoom out">&#x2212;</button>
          <span class="map-zoom-level" id="map-zoom-level">1×</span>
          <button class="map-zoom-btn" onclick="mapZoomIn()" title="Zoom in">&#xFF0B;</button>
        </div>
        <span class="map-coord-hud" id="map-coord-hud">[—, —]</span>
        <button class="map-draw-btn" id="map-draw-btn" onclick="toggleMapDraw()" title="Click-to-draw a new cell zone">&#x270F; Draw Zone</button>
        <div class="map-refresh-ctl">
          <label><input type="checkbox" id="map-auto-refresh" checked onchange="setMapAutoRefresh()"> Auto</label>
          <select id="map-refresh-rate" onchange="setMapAutoRefresh()">
            <option value="2000">2s</option>
            <option value="5000" selected>5s</option>
            <option value="10000">10s</option>
            <option value="30000">30s</option>
          </select>
          <span id="map-refresh-counter" style="color:#555;min-width:40px"></span>
        </div>
        <span class="map-lg-timestamp" id="map-lg-updated"></span>
      </div>
      <!-- Row 2: status filter pills -->
      <div class="map-status-pills" style="margin-bottom:10px">
        <span style="font-size:.65em;color:#555;letter-spacing:1px;text-transform:uppercase;margin-right:4px">Filter:</span>
        <button class="map-status-pill active" data-filter="all" onclick="setMapStatusFilter('all',this)">All</button>
        <button class="map-status-pill detained" data-filter="detained" onclick="setMapStatusFilter('detained',this)">Detained</button>
        <button class="map-status-pill enforced" data-filter="enforced" onclick="setMapStatusFilter('enforced',this)">Enforced</button>
        <button class="map-status-pill trusted" data-filter="trusted" onclick="setMapStatusFilter('trusted',this)">Trusted</button>
        <button class="map-status-pill compliant" data-filter="compliant" onclick="setMapStatusFilter('compliant',this)">Compliant</button>
        <button class="map-status-pill exempt" data-filter="exempt" onclick="setMapStatusFilter('exempt',this)">Exempt</button>
      </div>
      <div class="map-lg-container" id="map-lg-container">
        <div id="map-lg-grid-wrap" style="display:inline-block"><div class="empty" style="padding:20px">Loading map&hellip;</div></div>
      </div>
    </div>
  </div>
</div><!-- /tab-map -->`;
}
