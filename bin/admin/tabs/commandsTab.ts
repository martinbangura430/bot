export function commandsTabHtml(): string {
    return `<div id="tab-commands" class="tab-pane">
  <div class="admin-section">
    <div class="section-title">&#x1F4D6; Bot Command Reference</div>
    <div class="section-body">
      <div class="cmd-search-bar">
        <input type="text" id="cmd-search" placeholder="&#x1F50D; Search commands…" oninput="filterCommands()">
        <select id="cmd-role-filter" onchange="filterCommands()">
          <option value="">All roles</option>
          <option value="player">Player only</option>
          <option value="admin">Admin only</option>
        </select>
        <button class="cmd-copy-btn" onclick="copyCommandsMarkdown()" title="Copy all visible commands as a Markdown table">&#x1F4CB; Copy Markdown</button>
      </div>
      <div id="cmd-list"><div class="empty">Loading commands…</div></div>
    </div>
  </div>
</div><!-- /tab-commands -->`;
}
