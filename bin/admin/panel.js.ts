export function panelJs(
    username: string,
    wardenId: number,
    isViewer: boolean,
    isVopConfigured: boolean,
    vopBaseUrl: string,
    addonAdminUrl: string = "",
): string {
    return `const IS_VIEWER = ${isViewer ? "true" : "false"};
const WARDEN_ID = ${JSON.stringify(wardenId)};
const IS_VOP_CONFIGURED = ${isVopConfigured ? "true" : "false"};
const WARDEN_NAME = ${JSON.stringify(username)};
const VOP_BASE_URL = ${JSON.stringify(vopBaseUrl)};
const ADDON_ADMIN_URL = ${JSON.stringify(addonAdminUrl)};
const UI_TABS = ['dashboard','players','config','reports','system','map','commands'];
const UI_LAYOUT_PRESETS = ['classic','focus','operations'];
const DEFAULT_UI_PREFS = {theme:'voidprison',layoutPreset:'classic',defaultTab:'dashboard',metricsOpen:true,density:'comfortable'};
function sanitizeUiPrefs(prefs){
  const next=Object.assign({},DEFAULT_UI_PREFS);
  if(prefs&&typeof prefs==='object'){
    if(typeof prefs.theme==='string')next.theme=prefs.theme;
    if(typeof prefs.layoutPreset==='string'&&UI_LAYOUT_PRESETS.indexOf(prefs.layoutPreset)>=0)next.layoutPreset=prefs.layoutPreset;
    if(typeof prefs.defaultTab==='string'&&UI_TABS.indexOf(prefs.defaultTab)>=0)next.defaultTab=prefs.defaultTab;
    if(typeof prefs.metricsOpen==='boolean')next.metricsOpen=prefs.metricsOpen;
    if(prefs.density==='compact'||prefs.density==='comfortable')next.density=prefs.density;
  }
  return next;
}
function getUiPrefsCacheKey(){return 'vop-ui-prefs:'+(WARDEN_ID>0?('warden:'+WARDEN_ID):('name:'+String(WARDEN_NAME).toLowerCase()));}
function readCachedUiPrefs(){
  let stored={};
  try{stored=JSON.parse(localStorage.getItem(getUiPrefsCacheKey())||'{}')||{};}catch(e){}
  let legacy={};
  try{
    const oldTheme=localStorage.getItem('vop-theme');
    const oldTab=localStorage.getItem('vop-admin-tab');
    const oldMetrics=localStorage.getItem('vop-admin-metrics-open');
    legacy={
      ...(oldTheme?{theme:oldTheme}:{}),
      ...(oldTab&&UI_TABS.indexOf(oldTab)>=0?{defaultTab:oldTab}:{}),
      ...(oldMetrics==='0'||oldMetrics==='1'?{metricsOpen:oldMetrics==='1'}:{}),
    };
  }catch(e){}
  return sanitizeUiPrefs(Object.assign({},legacy,stored));
}
var _uiPrefs=readCachedUiPrefs();
function cacheUiPrefs(){
  try{localStorage.setItem(getUiPrefsCacheKey(),JSON.stringify(_uiPrefs));}catch(e){}
  try{localStorage.setItem('vop-theme',_uiPrefs.theme);}catch(e){}
}
function syncAppearanceControls(){
  const tabSel=document.getElementById('appearance-default-tab');if(tabSel)tabSel.value=_uiPrefs.defaultTab;
  const densitySel=document.getElementById('appearance-density');if(densitySel)densitySel.value=_uiPrefs.density;
}
function applyDensityMode(mode){
  document.body.classList.toggle('density-compact',mode==='compact');
}
function applyLayoutMode(preset){
  UI_LAYOUT_PRESETS.forEach(function(key){document.body.classList.remove('layout-'+key);});
  const next=UI_LAYOUT_PRESETS.indexOf(preset)>=0?preset:DEFAULT_UI_PREFS.layoutPreset;
  document.body.classList.add('layout-'+next);
  document.querySelectorAll('.layout-card').forEach(function(card){card.classList.toggle('active',card.dataset.layoutKey===next);});
  const lbl=document.getElementById('layout-name-label');if(lbl){lbl.textContent=(LAYOUT_PRESETS[next]&&LAYOUT_PRESETS[next].name)||'Classic';}
}
function mergeUiPrefs(partial,opts){
  const options=opts||{};
  _uiPrefs=sanitizeUiPrefs(Object.assign({},_uiPrefs,partial||{}));
  cacheUiPrefs();
  applyLayoutMode(_uiPrefs.layoutPreset);
  applyDensityMode(_uiPrefs.density);
  syncAppearanceControls();
  if(options.persist){
    const payload={};
    if(partial&&typeof partial==='object'){
      ['theme','layoutPreset','defaultTab','metricsOpen','density'].forEach(function(key){
        if(Object.prototype.hasOwnProperty.call(partial,key))payload[key]=partial[key];
      });
    }
    if(Object.keys(payload).length)api('POST','/api/prefs',payload).catch(function(){});
  }
}
const LAYOUT_PRESETS={
  classic:{name:'Classic',description:'Keeps the current two-column control room layout with the roster workflow anchored on the left.'},
  focus:{name:'Focus',description:'Puts monitoring surfaces first, moves the player roster ahead of the workflow sidebar, and trims config intros.'},
  operations:{name:'Operations',description:'Promotes controls and status blocks, expands the player workflow workspace, and docks config navigation as a side rail.'},
};
function setLayoutPreset(preset){
  if(UI_LAYOUT_PRESETS.indexOf(preset)<0)return;
  mergeUiPrefs({layoutPreset:preset},{persist:true});
}
applyLayoutMode(_uiPrefs.layoutPreset);
applyDensityMode(_uiPrefs.density);
/* ── Tab navigation ── */
var _activeTab='dashboard';
function switchTab(tab){
  _activeTab=tab;
  document.querySelectorAll('.tab-btn[data-tab]').forEach(function(b){b.classList.toggle('active',b.dataset.tab===tab);});
  document.querySelectorAll('.tab-pane').forEach(function(p){p.classList.toggle('active',p.id==='tab-'+tab);});
  // Sync sidebar nav items
  document.querySelectorAll('.sidebar-nav-item[id^="snav-"]').forEach(function(b){b.classList.toggle('active',b.id==='snav-'+tab);});
  var mobileTabSel=document.getElementById('mobile-tab-select');if(mobileTabSel)mobileTabSel.value=tab;
  var mobileSubSel=document.getElementById('mobile-subtab-select');if(mobileSubSel)mobileSubSel.style.display=(tab==='config')?'block':'none';
  syncAppearanceControls();
  // Clear badge for active tab
  var badge=document.getElementById('badge-'+tab);if(badge){badge.style.display='none';badge.textContent='';}
  var snBadge=document.getElementById('snbadge-'+tab);if(snBadge){snBadge.style.display='none';snBadge.textContent='';}
  // Clear unread dot on Reports
  if(tab==='reports'){
    document.querySelectorAll('.tab-btn[data-tab="reports"]').forEach(function(b){b.classList.remove('has-unread');});
    try{localStorage.setItem('vop-last-reports-visit',String(Date.now()));}catch(e){}
    _unreadEventCount=0;
  }
  try{localStorage.setItem('vop-admin-tab',tab);}catch(e){}
  if(location.hash.replace('#','')!==tab)history.replaceState(null,'','#'+tab);
  if(tab==='reports'){setTimeout(function(){if(document.getElementById('adv-stats-section')&&!document.getElementById('adv-stats-section').classList.contains('collapsed'))loadAdvancedStatsOnce();},50);setTimeout(loadAppeals,80);setTimeout(function(){if(_cachedStatus&&_cachedStatus.game)renderEnforcementTimeline(_cachedStatus.game.events||[]);},80);setTimeout(loadReturnRate,100);setTimeout(loadFeedback,120);
    var repSubStored;try{repSubStored=localStorage.getItem('vop-admin-rep-subtab');}catch(e){}
    if(repSubStored&&repSubStored!=='overview')setTimeout(function(){switchRepSubtab(repSubStored);},0);
  }
  if(tab==='system'){setTimeout(loadSystemTab,50);setTimeout(loadShiftNotes,80);setTimeout(loadWardenLeaderboard,100);}
  if(tab==='map'){setTimeout(function(){if(_cachedStatus)renderFullscreenMap(_cachedStatus);else loadStatus();_mapAutoRefreshLastTs=Date.now();},50);}
  if(tab==='commands'&&!_allCommands.length)setTimeout(loadCommands,50);
}
function switchSubtab(subtab){
  document.querySelectorAll('.subtab-btn[data-subtab]').forEach(function(b){b.classList.toggle('active',b.dataset.subtab===subtab);});
  document.querySelectorAll('.subtab-pane').forEach(function(p){p.classList.toggle('active',p.id==='subtab-'+subtab);});
  var mobileSubSel=document.getElementById('mobile-subtab-select');if(mobileSubSel)mobileSubSel.value=subtab;
  try{localStorage.setItem('vop-admin-subtab',subtab);}catch(e){}
  if(subtab==='cells')loadVopCellInmates();
  if(subtab==='messages')loadScheduledMessages();
}
function toggleSection(id,onExpand){
  const sec=document.getElementById(id);if(!sec)return;
  sec.classList.toggle('collapsed');
  if(sec.id){try{if(sec.classList.contains('collapsed'))localStorage.setItem('sec-state-'+sec.id,'collapsed');else localStorage.removeItem('sec-state-'+sec.id);}catch(e){}}
  if(!sec.classList.contains('collapsed')&&typeof onExpand==='function')onExpand();
}
var _advStatsLoaded=false;
function loadAdvancedStatsOnce(){if(_advStatsLoaded)return;_advStatsLoaded=true;loadAdvancedStats();}
function switchRepSubtab(name){
  document.querySelectorAll('.rsubtab-btn').forEach(function(b){b.classList.toggle('active',(b).dataset.rsubtab===name);});
  ['overview','events','wardens','appeals','logs'].forEach(function(k){
    var p=document.getElementById('rsubtab-'+k);if(p)p.classList.toggle('active',k===name);
  });
  try{localStorage.setItem('vop-admin-rep-subtab',name);}catch(e){}
  if(name==='events'){loadStatus();}
  if(name==='wardens')loadShiftStats();
  if(name==='logs'){loadLogs();}
}
function setSubtabDirty(subtab,dirty){
  var btn=document.querySelector('.subtab-btn[data-subtab="'+subtab+'"]');
  if(btn)btn.classList.toggle('dirty',!!dirty);
}
function toggleTabDropdown(){var dd=document.getElementById('tab-dropdown');if(dd)dd.classList.toggle('open');}
function closeTabDropdown(){var dd=document.getElementById('tab-dropdown');if(dd)dd.classList.remove('open');}
function toggleMetricsStrip(){
  var bar=document.getElementById('stats-bar');
  if(!bar)return;
  bar.classList.toggle('open');
  try{localStorage.setItem('vop-admin-metrics-open',bar.classList.contains('open')?'1':'0');}catch(e){}
  mergeUiPrefs({metricsOpen:bar.classList.contains('open')},{persist:true});
}
(function initTabs(){
  var hash=location.hash.replace('#','');
  var stored;try{stored=localStorage.getItem('vop-admin-tab');}catch(e){}
  var tabs=UI_TABS;
  var tab=tabs.indexOf(hash)>=0?hash:(tabs.indexOf(stored)>=0?stored:_uiPrefs.defaultTab);
  if(tab!=='dashboard')switchTab(tab);
  try{
    var bar=document.getElementById('stats-bar');
    if(bar&&!_uiPrefs.metricsOpen)bar.classList.remove('open');
  }catch(e){}
  var subtabStored;try{subtabStored=localStorage.getItem('vop-admin-subtab');}catch(e){}
  if(subtabStored&&subtabStored!=='enforcement')switchSubtab(subtabStored);
  window.addEventListener('hashchange',function(){var h=location.hash.replace('#','');if(tabs.indexOf(h)>=0)switchTab(h);});
  document.addEventListener('click',function(e){
    var dd=document.getElementById('tab-dropdown');
    var nav=document.getElementById('admin-tabs');
    if(dd&&dd.classList.contains('open')&&!nav.contains(e.target)&&!dd.contains(e.target))dd.classList.remove('open');
  });
})();
/* ── Keyboard shortcuts ── */
document.addEventListener('keydown',function(e){
  if(e.altKey&&!e.ctrlKey&&!e.metaKey){
    const tabs=UI_TABS;
    const k=parseInt(e.key,10);
    if(k>=1&&k<=tabs.length){e.preventDefault();switchTab(tabs[k-1]);}
    if(e.key==='q'||e.key==='Q'){e.preventDefault();var d=document.getElementById('qa-drawer');if(d.classList.contains('open'))closeQaDraw();else openQaDraw();}
  }
  if(e.key==='Escape'){
    closePlayerModal({target:document.getElementById('profile-modal')});
    closeQaDraw();
    closeAppearanceDraw();
  }
});
/* ── Tab badge helpers ── */
function setTabBadge(tab,n){
  var badge=document.getElementById('badge-'+tab);
  if(!badge)return;
  if(tab===_activeTab||n<=0){badge.style.display='none';badge.textContent='';return;}
  badge.textContent=n>99?'99+':String(n);
  badge.style.display='inline-block';
}
/* ── Unread events (SSE) ── */
var _unreadEventCount=0;
var _lastReportsVisit=0;
try{_lastReportsVisit=parseInt(localStorage.getItem('vop-last-reports-visit')||'0',10);}catch(e){}
/* ── Quick-Actions Drawer ── */
function openQaDraw(){document.getElementById('qa-drawer').classList.add('open');document.getElementById('qa-backdrop').classList.add('open');}
function closeQaDraw(){document.getElementById('qa-drawer').classList.remove('open');document.getElementById('qa-backdrop').classList.remove('open');}
function openAppearanceDraw(){syncAppearanceControls();document.getElementById('appearance-drawer').classList.add('open');document.getElementById('appearance-backdrop').classList.add('open');}
function closeAppearanceDraw(){document.getElementById('appearance-drawer').classList.remove('open');document.getElementById('appearance-backdrop').classList.remove('open');}
async function qaBroadcast(){
  if(IS_VIEWER){setMsg('qa-broadcast-msg','err','Read-only access.');return;}
  const text=document.getElementById('qa-broadcast-input')?.value?.trim();
  if(!text){setMsg('qa-broadcast-msg','err','Enter a message.');return;}
  const r=await api('POST','/api/bot/broadcast',{text});if(!r)return;
  if(r.ok){setMsg('qa-broadcast-msg','ok','Broadcast sent.');document.getElementById('qa-broadcast-input').value='';}
  else setMsg('qa-broadcast-msg','err',r.error||'Failed.');
}
function esc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
async function api(m,p,b){
  const o={method:m,headers:{'Content-Type':'application/json'}};
  if(b!==undefined)o.body=JSON.stringify(b);
  const ctrl=new AbortController();const tid=setTimeout(()=>ctrl.abort(),8000);
  try{const r=await fetch(p,{...o,signal:ctrl.signal});clearTimeout(tid);if(r.status===401){location.href='/login';return null;}const ct=r.headers.get('content-type')||'';if(!ct.includes('application/json'))return{ok:false,error:'Server error (HTTP '+r.status+')'};return await r.json();}
  catch(e){clearTimeout(tid);if(e&&e.name==='AbortError')return{ok:false,error:'Request timed out'};return{ok:false,error:String(e)};}
}

// ── Room switcher (multi-room mode) ──────────────────────────────────────────
var _activeRoomId='';
var _sidebarRooms=[];
/** Return the game type for a room id (from cached rooms list). */
function _roomGame(roomId){
  if(!roomId)return'voidprison';
  const rm=_sidebarRooms.find(function(r){return r.id===roomId;});
  return rm?rm.game||'voidprison':'voidprison';
}
/** Switch to a different VoidPrison room. Only VoidPrison rooms are shown in
 *  this panel; addon game rooms are handled by the separate Addon Games panel. */
function switchRoom(roomId){
  _activeRoomId=roomId||'';
  try{localStorage.setItem('vop-active-room',_activeRoomId);}catch(e){}
  loadStatus();
  if(_activeTab==='players')loadPlayersData();
}
/** Load available rooms from /api/rooms and populate the sidebar selector.
 *  Non-VoidPrison rooms are excluded from the dropdown; a link to the Addon
 *  Games panel is shown instead when such rooms exist. */
async function loadRooms(){
  const r=await api('GET','/api/rooms');
  if(!r||!Array.isArray(r.rooms))return;
  _sidebarRooms=r.rooms;
  // Separate VoidPrison rooms from addon rooms.
  const vopRooms=r.rooms.filter(function(rm){return !rm.game||rm.game==='voidprison';});
  const addonRooms=r.rooms.filter(function(rm){return rm.game&&rm.game!=='voidprison';});
  // Show VoidPrison room switcher if there is more than one VoidPrison room.
  if(vopRooms.length>1){
    const wrap=document.getElementById('sidebar-room-selector');if(wrap)wrap.style.display='';
    const sel=document.getElementById('sidebar-room-select');if(sel){
      sel.innerHTML='<option value="">— Default (VoidPrison) —</option>';
      for(const rm of vopRooms){
        const opt=document.createElement('option');
        opt.value=rm.id;
        opt.textContent=(rm.roomName||rm.id)+' ('+rm.game+')';
        sel.appendChild(opt);
      }
    }
    // Restore last selected VoidPrison room.
    try{
      const stored=localStorage.getItem('vop-active-room');
      if(stored){
        const storedRm=vopRooms.find(function(rm){return rm.id===stored;});
        if(storedRm){const sel2=document.getElementById('sidebar-room-select');if(sel2){sel2.value=stored;_activeRoomId=stored;}}
      }
    }catch(e){}
  }
  // Show Addon Games panel link ONLY when the standalone addon server is configured
  // (ADDON_ADMIN_URL is non-empty).  Without it there is no separate panel to link to.
  if(addonRooms.length>0&&ADDON_ADMIN_URL){
    const addonLink=document.getElementById('sidebar-addon-link');
    if(addonLink)addonLink.style.display='';
    const addonAnchor=document.getElementById('sidebar-addon-anchor');
    if(addonAnchor){
      addonAnchor.href=ADDON_ADMIN_URL;
      addonAnchor.target='_blank';
    }
  }
}

// ── Sidebar collapse ─────────────────────────────────────────────────────────
var _sidebarCollapsed=false;
function toggleSidebar(){
  _sidebarCollapsed=!_sidebarCollapsed;
  var sb=document.getElementById('app-sidebar');if(!sb)return;
  sb.classList.toggle('collapsed',_sidebarCollapsed);
  var btn=document.getElementById('sidebar-collapse-btn');
  if(btn){btn.innerHTML=_sidebarCollapsed?'<span>&#x25BA;</span>':'<span>&#x25C4;</span> <span>Collapse</span>';}
  try{localStorage.setItem('vop-sidebar-collapsed',_sidebarCollapsed?'1':'0');}catch(e){}
}
function restoreSidebarState(){
  try{if(localStorage.getItem('vop-sidebar-collapsed')==='1')toggleSidebar();}catch(e){}
}
function fmtUptime(ms){
  if(ms<0)return'';const s=Math.floor(ms/1000),m=Math.floor(s/60),h=Math.floor(m/60),d=Math.floor(h/24);
  if(d>0)return d+'d '+(h%24)+'h '+(m%60)+'m';
  if(h>0)return h+'h '+(m%60)+'m '+(s%60)+'s';
  if(m>0)return m+'m '+(s%60)+'s';return s+'s';
}
function fmtCd(kickAt){
  const ms=kickAt-Date.now();if(ms<=0)return{text:'KICKING',cls:'red'};
  const s=Math.ceil(ms/1000),m=Math.floor(s/60),sec=s%60;
  return{text:m>0?m+'m '+String(sec).padStart(2,'0')+'s':String(sec)+'s',cls:ms<30000?'red':ms<60000?'yellow':'green'};
}
function tickCd(){document.querySelectorAll('[data-kickat]').forEach(el=>{const{text,cls}=fmtCd(+el.dataset.kickat);el.textContent=text;el.className='countdown '+cls;});}
function renderEnforce(list){
  const w=document.getElementById('enforce-wrap');
  if(!list||!list.length){w.innerHTML='<div class="empty">No active enforcements</div>';return;}
  let h='<table><thead><tr><th>Member #</th><th>Name</th><th>Time Left</th></tr></thead><tbody>';
  for(const e of list){const{text,cls}=fmtCd(e.kickAt);h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+e.memberNumber+')">'+dispMn(e.memberNumber)+'</td><td>'+esc(e.name)+'</td><td><span class="countdown '+cls+'" data-kickat="'+e.kickAt+'">'+text+'</span></td></tr>';}
  w.innerHTML=h+'</tbody></table>';
}
let _rosterChars=[];
let _watchSet=new Set();
let _banSet=new Set();
let _minimapLayoutKey='';
const MINIMAP_TILE_SIZE=12;
function minimapCellClass(cell){
  if(cell==='#')return'wall';
  if(cell==='+')return'door';
  if(cell==='b')return'locked-bronze';
  if(cell==='s')return'locked-silver';
  if(cell==='g')return'locked-gold';
  if(cell==='1')return'key-bronze';
  if(cell==='2')return'key-silver';
  if(cell==='3')return'key-gold';
  return'floor';
}
function minimapStatusClass(char){
  if(char.isRestrained)return'detained';
  if(char.isEnforced)return'enforced';
  if(char.isTrusted)return'trusted';
  if(char.hasLatex)return'compliant';
  return'exempt';
}
function minimapStatusLabel(char){
  if(char.isRestrained)return'Detained';
  if(char.isEnforced)return'Enforced';
  if(char.isTrusted)return'Trusted';
  if(char.hasLatex)return'Compliant';
  return'Exempt';
}
function minimapMarkerLabel(char){
  const name=String(char&&char.name||'').trim();
  if(name)return name[0].toUpperCase();
  const mn=String(char&&char.memberNumber||'');
  return mn?mn.slice(-1):'?';
}
function renderMinimap(minimap,chars){
  const wrap=document.getElementById('minimap-wrap');
  const sourceEl=document.getElementById('minimap-source');
  if(sourceEl)sourceEl.textContent=minimap&&minimap.source==='live'?'(live map)':minimap&&minimap.source==='config'?'(saved map)':'';
  if(!minimap||!minimap.width||!minimap.height||!minimap.cells){wrap.innerHTML='<div class="empty">No minimap data</div>';_minimapLayoutKey='';return;}
  const width=Math.max(1,Number(minimap.width)||0);
  const height=Math.max(1,Number(minimap.height)||0);
  const cells=String(minimap.cells||'');
  const layoutKey=width+'x'+height+':'+cells;
  if(layoutKey!==_minimapLayoutKey){
    let grid='';
    for(const cell of cells)grid+='<div class="minimap-cell '+minimapCellClass(cell)+'"></div>';
    wrap.innerHTML='<div class="minimap-shell"><div class="minimap-meta"><span>'+width+' × '+height+' tiles</span><span id="minimap-player-count">0 markers</span></div><div class="minimap-scroll"><div class="minimap-stage" style="width:'+(width*MINIMAP_TILE_SIZE)+'px;height:'+(height*MINIMAP_TILE_SIZE)+'px"><div class="minimap-grid" style="grid-template-columns:repeat('+width+','+MINIMAP_TILE_SIZE+'px);width:'+(width*MINIMAP_TILE_SIZE)+'px;height:'+(height*MINIMAP_TILE_SIZE)+'px">'+grid+'</div><div class="minimap-markers" id="minimap-markers"></div></div></div><div id="minimap-note"></div><div id="minimap-player-list" class="minimap-player-list"></div></div>';
    _minimapLayoutKey=layoutKey;
  }
  const markersEl=document.getElementById('minimap-markers');
  const countEl=document.getElementById('minimap-player-count');
  const noteEl=document.getElementById('minimap-note');
  const listEl=document.getElementById('minimap-player-list');
  if(!markersEl||!listEl)return;
  const allChars=(chars||[]).map(c=>Object.assign({},c));
  const hasCoord=c=>c.mapX!=null&&c.mapY!=null&&Number.isFinite(Number(c.mapX))&&Number.isFinite(Number(c.mapY))&&Number(c.mapX)>=0&&Number(c.mapX)<width&&Number(c.mapY)>=0&&Number(c.mapY)<height;
  const validChars=allChars.filter(hasCoord).map(c=>Object.assign({},c,{mapX:Number(c.mapX),mapY:Number(c.mapY)})).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))||Number(a.memberNumber)-Number(b.memberNumber));
  const missingChars=allChars.filter(c=>!hasCoord(c)).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''))||Number(a.memberNumber)-Number(b.memberNumber));
  const missingCount=missingChars.length;
  if(countEl){
    let summary=validChars.length+' marker'+(validChars.length===1?'':'s');
    if(missingCount)summary+=' • '+missingCount+' no position';
    countEl.textContent=summary;
  }
  if(noteEl){
    if(validChars.length===0&&allChars.length>0)noteEl.innerHTML='<div class="minimap-note">Players are in the room but live map coordinates are not available. Check the player list below to find and act on them.</div>';
    else if(missingCount>0)noteEl.innerHTML='<div class="minimap-note">'+missingCount+' player'+(missingCount===1?" doesn't":"s don't")+' have a live position yet — listed below the map.</div>';
    else noteEl.innerHTML='';
  }
  const tileGroups=new Map();
  for(const c of validChars){
    const key=c.mapX+','+c.mapY;
    const group=tileGroups.get(key)||[];
    group.push(c);
    tileGroups.set(key,group);
  }
  let markers='';
  let listHtml='';
  for(const c of validChars){
    const cls=minimapStatusClass(c);
    const x=Number(c.mapX),y=Number(c.mapY);
    const group=tileGroups.get(x+','+y)||[c];
    const idx=group.indexOf(c);
    const radius=group.length>1?Math.min(5,2+group.length):0;
    const angle=group.length>1?(Math.PI*2*idx)/group.length:0;
    const offsetX=group.length>1?Math.cos(angle)*radius:0;
    const offsetY=group.length>1?Math.sin(angle)*radius:0;
    const label=(c.name||('Member #'+c.memberNumber))+' (#'+c.memberNumber+') — '+minimapStatusLabel(c)+' — ['+x+', '+y+']';
    markers+='<button class="minimap-marker '+cls+'" style="left:'+(x*MINIMAP_TILE_SIZE+(MINIMAP_TILE_SIZE/2)+offsetX)+'px;top:'+(y*MINIMAP_TILE_SIZE+(MINIMAP_TILE_SIZE/2)+offsetY)+'px" title="'+esc(label)+'" onclick="openPlayerModal('+c.memberNumber+')" aria-label="'+esc(label)+'">'+esc(minimapMarkerLabel(c))+'</button>';
    listHtml+='<button class="minimap-player-item" onclick="openPlayerModal('+c.memberNumber+')" title="'+esc(label)+'"><span class="minimap-player-main"><span class="minimap-player-dot '+cls+'"></span><span class="minimap-player-text"><span class="minimap-player-name">'+esc(c.name||('Member #'+c.memberNumber))+'</span><span class="minimap-player-sub">'+esc(minimapStatusLabel(c))+' • #'+c.memberNumber+'</span></span></span><span class="minimap-player-coords">['+x+', '+y+']</span></button>';
  }
  for(const c of missingChars){
    const cls=minimapStatusClass(c);
    const label=(c.name||('Member #'+c.memberNumber))+' (#'+c.memberNumber+') — '+minimapStatusLabel(c)+' — position unknown';
    listHtml+='<button class="minimap-player-item" onclick="openPlayerModal('+c.memberNumber+')" title="'+esc(label)+'" style="opacity:.75"><span class="minimap-player-main"><span class="minimap-player-dot '+cls+'" style="opacity:.5"></span><span class="minimap-player-text"><span class="minimap-player-name">'+esc(c.name||('Member #'+c.memberNumber))+'</span><span class="minimap-player-sub">'+esc(minimapStatusLabel(c))+' • #'+c.memberNumber+'</span></span></span><span class="minimap-player-coords" style="color:var(--text-muted)">no position</span></button>';
  }
  markersEl.innerHTML=markers;
  listEl.innerHTML=listHtml||'<div class="empty" style="padding:10px">No players in room</div>';
}
let _mapLgTile=32;
let _mapStatusFilter='all';
let _mapAutoRefreshTimer=null;
let _mapAutoRefreshLastTs=0;
let _mapAutoRefreshCounterTimer=null;
function mapZoomIn(){
  _mapLgTile=Math.min(64,_mapLgTile+8);
  try{localStorage.setItem('map-zoom-tile',String(_mapLgTile));}catch(e){}
  _mapLgLayoutKey='';
  document.getElementById('map-zoom-level').textContent=(_mapLgTile/32).toFixed(2).replace('.00','').replace('.50','½')+'×';
  if(_cachedStatus)renderFullscreenMap(_cachedStatus);
}
function mapZoomOut(){
  _mapLgTile=Math.max(8,_mapLgTile-8);
  try{localStorage.setItem('map-zoom-tile',String(_mapLgTile));}catch(e){}
  _mapLgLayoutKey='';
  document.getElementById('map-zoom-level').textContent=(_mapLgTile/32).toFixed(2).replace('.00','').replace('.50','½')+'×';
  if(_cachedStatus)renderFullscreenMap(_cachedStatus);
}
(function(){
  try{const v=parseInt(localStorage.getItem('map-zoom-tile')||'',10);if(v>=8&&v<=64){_mapLgTile=v;const el=document.getElementById('map-zoom-level');if(el)el.textContent=(_mapLgTile/32).toFixed(2).replace('.00','').replace('.50','½')+'×';}}catch(e){}
})();
// Scroll-wheel zoom on map container
document.addEventListener('DOMContentLoaded',function(){
  const mc=document.getElementById('map-lg-container');
  if(mc)mc.addEventListener('wheel',function(ev){
    if(!ev.ctrlKey)return;
    ev.preventDefault();
    if(ev.deltaY<0)mapZoomIn();else mapZoomOut();
  },{passive:false});
});
function setMapStatusFilter(f,btn){
  _mapStatusFilter=f;
  document.querySelectorAll('.map-status-pill').forEach(function(b){b.classList.remove('active');});
  if(btn)btn.classList.add('active');
  if(_cachedStatus)renderFullscreenMap(_cachedStatus);
}
// Auto-refresh for map tab
function setMapAutoRefresh(){
  if(_mapAutoRefreshTimer){clearInterval(_mapAutoRefreshTimer);_mapAutoRefreshTimer=null;}
  if(_mapAutoRefreshCounterTimer){clearInterval(_mapAutoRefreshCounterTimer);_mapAutoRefreshCounterTimer=null;}
  const on=document.getElementById('map-auto-refresh')?.checked;
  if(!on)return;
  const rate=parseInt(document.getElementById('map-refresh-rate')?.value||'5000',10);
  _mapAutoRefreshTimer=setInterval(function(){if(_activeTab==='map'){loadStatus();_mapAutoRefreshLastTs=Date.now();}},rate);
  _mapAutoRefreshCounterTimer=setInterval(function(){
    if(_activeTab!=='map')return;
    const el=document.getElementById('map-refresh-counter');if(!el)return;
    if(!_mapAutoRefreshLastTs){el.textContent='';return;}
    const s=Math.round((Date.now()-_mapAutoRefreshLastTs)/1000);
    el.textContent=s+'s';
  },1000);
}
// Draw-zone mode
let _mapDrawMode=false;
let _mapDrawStart=null;
let _mapDrawRect=null;
let _mapDrawPopupEl=null;
function toggleMapDraw(){
  _mapDrawMode=!_mapDrawMode;
  const btn=document.getElementById('map-draw-btn');
  if(btn)btn.classList.toggle('active',_mapDrawMode);
  const stage=document.querySelector('.map-lg-stage');
  if(stage)stage.style.cursor=_mapDrawMode?'crosshair':'';
  if(!_mapDrawMode)_cancelMapDraw();
}
function _cancelMapDraw(){
  if(_mapDrawRect){_mapDrawRect.remove();_mapDrawRect=null;}
  if(_mapDrawPopupEl){_mapDrawPopupEl.remove();_mapDrawPopupEl=null;}
  _mapDrawStart=null;
}
function _tileFromEvent(ev){
  const stage=document.querySelector('.map-lg-stage');if(!stage)return null;
  const r=stage.getBoundingClientRect();
  const px=ev.clientX-r.left,py=ev.clientY-r.top;
  return{x:Math.floor(px/_mapLgTile),y:Math.floor(py/_mapLgTile),px,py};
}
function _initMapDrawEvents(){
  document.addEventListener('mousedown',function(ev){
    if(!_mapDrawMode)return;
    const stage=document.querySelector('.map-lg-stage');if(!stage)return;
    if(!stage.contains(ev.target))return;
    // Don't intercept clicks inside the confirm popup (e.g. "Add Zone" button)
    if(_mapDrawPopupEl&&_mapDrawPopupEl.contains(ev.target))return;
    ev.preventDefault();
    const t=_tileFromEvent(ev);if(!t)return;
    _cancelMapDraw();
    _mapDrawStart={tx:t.x,ty:t.y};
    const rect=document.createElement('div');
    rect.className='map-draw-rubber';
    rect.style.left=(t.tx*_mapLgTile)+'px';
    rect.style.top=(t.ty*_mapLgTile)+'px';
    rect.style.width='0';rect.style.height='0';
    stage.appendChild(rect);
    _mapDrawRect=rect;
  });
  document.addEventListener('mousemove',function(ev){
    if(!_mapDrawMode||!_mapDrawStart||!_mapDrawRect)return;
    const t=_tileFromEvent(ev);if(!t)return;
    const x1=Math.min(_mapDrawStart.tx,t.x),x2=Math.max(_mapDrawStart.tx,t.x);
    const y1=Math.min(_mapDrawStart.ty,t.y),y2=Math.max(_mapDrawStart.ty,t.y);
    _mapDrawRect.style.left=(x1*_mapLgTile)+'px';
    _mapDrawRect.style.top=(y1*_mapLgTile)+'px';
    _mapDrawRect.style.width=((x2-x1+1)*_mapLgTile)+'px';
    _mapDrawRect.style.height=((y2-y1+1)*_mapLgTile)+'px';
  });
  document.addEventListener('mouseup',function(ev){
    if(!_mapDrawMode||!_mapDrawStart)return;
    // Don't re-trigger drawing when releasing the mouse on the confirm popup
    if(_mapDrawPopupEl&&_mapDrawPopupEl.contains(ev.target))return;
    const t=_tileFromEvent(ev);if(!t)return;
    const x1=Math.min(_mapDrawStart.tx,t.x),x2=Math.max(_mapDrawStart.tx,t.x);
    const y1=Math.min(_mapDrawStart.ty,t.y),y2=Math.max(_mapDrawStart.ty,t.y);
    _mapDrawStart=null;
    if(_mapDrawRect){_mapDrawRect.remove();_mapDrawRect=null;}
    // Show confirm popup at release position
    _showDrawZonePopup(x1,y1,x2-x1+1,y2-y1+1,ev.clientX,ev.clientY);
  });
  document.addEventListener('keydown',function(ev){
    if(ev.key==='Escape'&&_mapDrawMode){_cancelMapDraw();toggleMapDraw();}
  });
}
function _showDrawZonePopup(x,y,w,h,cx,cy){
  if(_mapDrawPopupEl){_mapDrawPopupEl.remove();_mapDrawPopupEl=null;}
  const stage=document.querySelector('.map-lg-stage');if(!stage)return;
  const sr=stage.getBoundingClientRect();
  const pop=document.createElement('div');
  pop.className='map-draw-popup';
  pop.style.left=(cx-sr.left+8)+'px';
  pop.style.top=(cy-sr.top-8)+'px';
  pop.innerHTML='<label>Zone Name / ID</label>'+
    '<input type="text" id="map-draw-zone-name" placeholder="e.g. cell-a" autofocus>'+
    '<div style="font-size:.65em;color:#555;margin-bottom:8px">'+x+', '+y+' — '+w+'×'+h+'</div>'+
    '<div style="display:flex;gap:6px">'+
    '<button class="btn btn-primary btn-sm" onclick="_confirmDrawZone('+x+','+y+','+w+','+h+')">&#x2713; Add Zone</button>'+
    '<button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="_cancelMapDraw();if(_mapDrawMode)toggleMapDraw()">&#x2715;</button>'+
    '</div><div class="msg" id="map-draw-popup-msg"></div>';
  stage.appendChild(pop);
  _mapDrawPopupEl=pop;
  setTimeout(function(){const ni=document.getElementById('map-draw-zone-name');if(ni)ni.focus();},50);
}
async function _confirmDrawZone(x,y,w,h){
  const nameEl=document.getElementById('map-draw-zone-name');
  const name=(nameEl?nameEl.value.trim():'');
  if(!name){const m=document.getElementById('map-draw-popup-msg');if(m){m.className='msg err';m.textContent='Enter a zone name.';}return;}
  // Pre-fill the cell zone add form and switch to Config → Cells
  const na=document.getElementById('cell-add-name');
  const xa=document.getElementById('cell-add-x');
  const ya=document.getElementById('cell-add-y');
  const wa=document.getElementById('cell-add-width');
  const ha=document.getElementById('cell-add-height');
  if(na)na.value=name;
  if(xa)xa.value=String(x);
  if(ya)ya.value=String(y);
  if(wa)wa.value=String(w);
  if(ha)ha.value=String(h);
  _cellZonesEditorDirty=true;
  _cancelMapDraw();
  if(_mapDrawMode)toggleMapDraw();
  // Add to local zone list immediately
  if(!_cellZones.some(z=>z.id===name||z.name===name)){
    _cellZones.push({id:name,name,x,y,width:w,height:h});
    _cellZonesEditorDirty=true;
    renderCellZones(_cellZones,_cellAssignments);
  }
  // Save to server
  const r=await api('POST','/api/config/cell_zones',{cell_zones:_cellZones});
  if(r&&r.ok){
    // Patch cached status so the map re-render shows the new zone immediately
    if(_cachedStatus){
      if(!_cachedStatus.config)_cachedStatus.config={};
      _cachedStatus.config.cell_zones=_cellZones.map(z=>Object.assign({},z));
      renderFullscreenMap(_cachedStatus);
    }
    // Navigate to Config → Cells so the user can see and save the new zone
    switchTab('config');
    setTimeout(function(){switchSubtab('cells');},80);
  }
}
// Player quick-action popup
let _mapPlayerPopupEl=null;
function _closeMapPlayerPopup(){if(_mapPlayerPopupEl){_mapPlayerPopupEl.remove();_mapPlayerPopupEl=null;}}
function _showMapPlayerPopup(mn,cx,cy){
  _closeMapPlayerPopup();
  const c=(_cachedStatus&&_cachedStatus.gameStats&&_cachedStatus.gameStats.characters||[]).find(function(ch){return ch.memberNumber===mn;});
  if(!c)return;
  const cls=minimapStatusClass(c);
  const statusLabel=minimapStatusLabel(c);
  const cfg=Object.assign({},_cachedStatus&&_cachedStatus.config||{},_cachedStatus&&_cachedStatus.gameStats&&_cachedStatus.gameStats.config||{});
  if(_cachedStatus&&_cachedStatus.config&&_cachedStatus.config.cell_assignments!=null)cfg.cell_assignments=_cachedStatus.config.cell_assignments;
  const assignment=cfg.cell_assignments&&cfg.cell_assignments[String(mn)]||'';
  const offenses=(c.offenses!=null?c.offenses:c.offenceCount)||0;
  const pop=document.createElement('div');
  pop.className='map-player-popup';
  const vp=window.innerWidth,vh=window.innerHeight;
  let left=cx+12,top=cy-8;
  if(left+280>vp)left=cx-290;
  if(top+200>vh)top=vh-210;
  pop.style.left=left+'px';pop.style.top=top+'px';
  pop.innerHTML=
    '<div style="display:flex;align-items:center;gap:8px;margin-bottom:4px">'+
    '<span style="width:14px;height:14px;border-radius:50%;background:'+(cls==='detained'?'#ff4d4d':cls==='enforced'?'#ff9b2f':cls==='trusted'?'#bcc6d9':cls==='compliant'?'#3bd17d':'#7c7c7c')+';border:2px solid rgba(255,255,255,.8);flex-shrink:0"></span>'+
    '<div class="map-player-popup-name">'+esc(c.name||('Member #'+mn))+'</div>'+
    '</div>'+
    '<div class="map-player-popup-status" style="color:'+(cls==='detained'?'#ff4d4d':cls==='enforced'?'#ff9b2f':cls==='compliant'?'#3bd17d':'#aaa')+'">'+esc(statusLabel)+'</div>'+
    '<div class="map-player-popup-row"><span>Member #</span> '+mn+'</div>'+
    (c.mapX!=null?'<div class="map-player-popup-row"><span>Position</span> ['+Number(c.mapX)+', '+Number(c.mapY)+']</div>':'')+
    '<div class="map-player-popup-row"><span>Offenses</span> '+offenses+'</div>'+
    (assignment?'<div class="map-player-popup-row"><span>Cell</span> '+esc(assignment)+'</div>':'')+
    '<div class="map-player-popup-actions">'+
    '<button class="btn btn-sm" style="border-color:#cc4400;color:#ff6600;font-size:.65em;padding:3px 8px" onclick="_closeMapPlayerPopup();qaActKick('+mn+')">&#x1F462; Kick</button>'+
    '<button class="btn btn-sm" style="border-color:#cc8800;color:#ffcc00;font-size:.65em;padding:3px 8px" onclick="_closeMapPlayerPopup();qaActWarn('+mn+')">&#x26A0; Warn</button>'+
    '<button class="btn btn-sm" style="border-color:#226622;color:#44cc44;font-size:.65em;padding:3px 8px" onclick="_closeMapPlayerPopup();allowlistAddNum('+mn+')">&#x2713; Allow</button>'+
    '<button class="btn btn-primary btn-sm" style="font-size:.65em;padding:3px 8px" onclick="_closeMapPlayerPopup();openPlayerModal('+mn+')">&#x1F464; Profile</button>'+
    '</div>'+
    '<button onclick="_closeMapPlayerPopup()" style="position:absolute;top:6px;right:8px;background:none;border:none;color:#555;cursor:pointer;font-size:.9em">&#x2715;</button>';
  document.body.appendChild(pop);
  _mapPlayerPopupEl=pop;
}
async function qaActKick(mn){
  const r=await api('POST','/api/player/'+mn+'/kick',{});
  if(r&&r.ok)setMsg('qa-bar-msg','ok','#'+mn+' kicked.');else setMsg('qa-bar-msg','err',(r&&r.error)||'Failed.');
}
async function qaActWarn(mn){
  const r=await api('POST','/api/player/'+mn+'/warn',{reason:'Map panel warn'});
  if(r&&r.ok)setMsg('qa-bar-msg','ok','#'+mn+' warned.');else setMsg('qa-bar-msg','err',(r&&r.error)||'Failed.');
}
// Zone info panel
let _mapZonePanelEl=null;
function _closeMapZonePanel(){if(_mapZonePanelEl){_mapZonePanelEl.remove();_mapZonePanelEl=null;}}
function _showMapZonePanel(zoneId,cx,cy){
  _closeMapZonePanel();
  _closeMapPlayerPopup();
  const cfg=Object.assign({},_cachedStatus&&_cachedStatus.config||{},_cachedStatus&&_cachedStatus.gameStats&&_cachedStatus.gameStats.config||{});
  if(_cachedStatus&&_cachedStatus.config&&_cachedStatus.config.cell_assignments!=null)cfg.cell_assignments=_cachedStatus.config.cell_assignments;
  const zone=(cfg.cell_zones||[]).find(function(z){return (z.id||z.name)===zoneId;});
  if(!zone)return;
  const assignments=cfg.cell_assignments||{};
  const chars=(_cachedStatus&&_cachedStatus.gameStats&&_cachedStatus.gameStats.characters)||[];
  const zx=Number(zone.x||0),zy=Number(zone.y||0),zw=Number(zone.width||1),zh=Number(zone.height||1);
  // Config-based assigned memberNumbers
  const assignedMns=Object.entries(assignments).filter(function(e){return String(e[1])===zoneId;}).map(function(e){return parseInt(e[0],10);});
  // VOP DB occupants matching this zone's id/name (same logic as _drawCellZonesTable)
  const cellKey=(zoneId||'').trim().toLowerCase();
  const vopEntries=[];
  for(const [cellNumber,inmates] of Object.entries(_vopCellOccupants)){
    const vopCell=_vopDbCells.find(function(c){return c.cell_number===cellNumber;});
    const matchCell=(cellNumber||'').trim().toLowerCase()===cellKey;
    const matchBlock=vopCell&&vopCell.block&&(vopCell.block||'').trim().toLowerCase()===cellKey;
    if(matchCell||matchBlock){
      for(const inm of inmates){
        const label=inm.name+(inm.barcode?(' #'+inm.barcode):'')+(inm.threat_level&&inm.threat_level!=='none'&&inm.threat_level!==''?' ['+inm.threat_level+']':'');
        vopEntries.push(label);
      }
    }
  }
  const pop=document.createElement('div');
  pop.className='map-zone-panel';
  const vp=window.innerWidth,vh=window.innerHeight;
  let left=cx+12,top=cy-8;
  if(left+310>vp)left=cx-320;
  if(top+260>vh)top=vh-270;
  pop.style.left=left+'px';pop.style.top=top+'px';
  let inmateHtml='';
  for(const mn of assignedMns){
    const ch=chars.find(function(c){return String(c.memberNumber)===String(mn);});
    const name=ch?(ch.name||'Member #'+mn):'#'+mn;
    let inside=false;
    if(ch&&ch.mapX!=null&&ch.mapY!=null){
      const cx2=Number(ch.mapX),cy2=Number(ch.mapY);
      inside=cx2>=zx&&cx2<zx+zw&&cy2>=zy&&cy2<zy+zh;
    }
    const statusText=ch?(inside?'<span class="map-zone-panel-inside">&#x2713; Inside</span>':'<span class="map-zone-panel-outside">&#x2715; Outside</span>'):'<span style="color:#555">offline</span>';
    inmateHtml+='<div class="map-zone-panel-inmate"><span style="cursor:pointer" onclick="_closeMapZonePanel();openPlayerModal('+mn+')">'+esc(name)+' <span style="color:#555">#'+mn+'</span></span>'+statusText+'</div>';
  }
  // Also list VOP DB occupants (shown in amber, no online status available)
  const seenVop=new Set();
  for(const label of vopEntries){
    if(seenVop.has(label))continue;seenVop.add(label);
    inmateHtml+='<div class="map-zone-panel-inmate"><span style="color:#ff9944">'+esc(label)+'</span></div>';
  }
  const totalCount=assignedMns.length+seenVop.size;
  pop.innerHTML=
    '<div class="map-zone-panel-title">&#x1F4CD; '+esc(zone.name||zone.id||'Zone')+'</div>'+
    '<div class="map-zone-panel-row"><span>ID:</span> '+esc(zone.id||zone.name||'')+'</div>'+
    '<div class="map-zone-panel-row"><span>Position:</span> ['+zx+', '+zy+']</div>'+
    '<div class="map-zone-panel-row"><span>Size:</span> '+zw+' × '+zh+'</div>'+
    (totalCount?'<div class="map-zone-panel-inmates"><div style="font-size:.65em;color:#555;letter-spacing:2px;text-transform:uppercase;margin-bottom:4px">Assigned inmates ('+totalCount+')</div>'+inmateHtml+'</div>':'<div style="font-size:.7em;color:#555;margin-top:6px">No inmates assigned</div>')+
    '<div style="display:flex;gap:5px;margin-top:10px;flex-wrap:wrap">'+
    '<button class="btn btn-sm" style="font-size:.65em;padding:3px 8px" onclick="_closeMapZonePanel();switchTab(\\'config\\');setTimeout(function(){switchSubtab(\\'cells\\');},80)">&#x2699; Edit Zones</button>'+
    '</div>'+
    '<button onclick="_closeMapZonePanel()" style="position:absolute;top:6px;right:8px;background:none;border:none;color:#555;cursor:pointer;font-size:.9em">&#x2715;</button>';
  document.body.appendChild(pop);
  _mapZonePanelEl=pop;
}
// Close popups when clicking elsewhere
document.addEventListener('click',function(ev){
  if(_mapPlayerPopupEl&&!_mapPlayerPopupEl.contains(ev.target)&&!ev.target.closest('.map-lg-marker'))_closeMapPlayerPopup();
  if(_mapZonePanelEl&&!_mapZonePanelEl.contains(ev.target)&&!ev.target.closest('.map-zone-overlay'))_closeMapZonePanel();
});
function renderFullscreenMap(s){
  const wrap=document.getElementById('map-lg-grid-wrap');
  if(!wrap)return;
  const minimap=s&&s.minimap||null;
  const chars=(s&&s.gameStats&&s.gameStats.characters)||[];
  const cfg=Object.assign({},s&&s.config||{},(s&&s.gameStats&&s.gameStats.config)||{});
  if(s&&s.config&&s.config.cell_assignments!=null)cfg.cell_assignments=s.config.cell_assignments;
  const zones=(cfg.cell_zones||[]);
  const assignments=(cfg.cell_assignments||{});
  const showZones=(document.getElementById('map-show-zones')?.checked!==false);
  const showPlayers=(document.getElementById('map-show-players')?.checked!==false);
  const showGrid=(document.getElementById('map-show-grid')?.checked===true);
  const showViolations=(document.getElementById('map-show-violations')?.checked!==false);
  const sourceEl=document.getElementById('map-lg-source');
  if(sourceEl)sourceEl.textContent=minimap&&minimap.source==='live'?'(live map)':minimap&&minimap.source==='config'?'(saved map)':'';
  const tsEl=document.getElementById('map-lg-updated');
  if(tsEl)tsEl.textContent='updated '+new Date().toLocaleTimeString();
  if(!minimap||!minimap.width||!minimap.height||!minimap.cells){wrap.innerHTML='<div class="empty" style="padding:20px">No map data available. Configure a map code in Config \u2192 Room Runtime.</div>';_mapLgLayoutKey='';return;}
  const width=Math.max(1,Number(minimap.width)||0);
  const height=Math.max(1,Number(minimap.height)||0);
  const cells=String(minimap.cells||'');
  const TILE=_mapLgTile;
  const layoutKey=width+'x'+height+':'+cells+':'+TILE;
  if(layoutKey!==_mapLgLayoutKey){
    let grid='';
    for(const cell of cells)grid+='<div class="map-cell-lg '+minimapCellClass(cell)+'" style="width:'+TILE+'px;height:'+TILE+'px"></div>';
    wrap.innerHTML='<div class="map-lg-stage" style="width:'+(width*TILE)+'px;height:'+(height*TILE)+'px">'+
      '<div class="map-lg-grid" style="grid-template-columns:repeat('+width+','+TILE+'px);width:'+(width*TILE)+'px;height:'+(height*TILE)+'px">'+grid+'</div>'+
      '<div class="map-lg-ruler" id="map-lg-ruler"></div>'+
      '<div class="map-lg-zones" id="map-lg-zones"></div>'+
      '<div class="map-lg-markers" id="map-lg-markers"></div>'+
      '</div>';
    _mapLgLayoutKey=layoutKey;
    // Coordinate HUD on hover
    const stage=wrap.querySelector('.map-lg-stage');
    if(stage){
      stage.addEventListener('mousemove',function(ev){
        const r=stage.getBoundingClientRect();
        const tx=Math.floor((ev.clientX-r.left)/TILE),ty=Math.floor((ev.clientY-r.top)/TILE);
        const hud=document.getElementById('map-coord-hud');
        if(hud)hud.textContent='['+tx+', '+ty+']';
      });
      stage.addEventListener('mouseleave',function(){
        const hud=document.getElementById('map-coord-hud');if(hud)hud.textContent='[—, —]';
      });
      // Draw mode events
      if(!stage.dataset.drawBound){stage.dataset.drawBound='1';}
    }
  }
  // Ruler/grid overlay
  const rulerEl=document.getElementById('map-lg-ruler');
  if(rulerEl){
    if(showGrid&&TILE>=12){
      let rh='';
      // Column numbers across top
      for(let x=0;x<width;x++){
        if(x%5===0||TILE>=24)rh+='<div style="position:absolute;left:'+(x*TILE)+'px;top:0;width:'+TILE+'px;text-align:center;font-size:'+(Math.max(7,Math.min(10,TILE*0.3)))+'px;color:rgba(255,255,255,.2);line-height:'+(TILE*0.45)+'px;pointer-events:none">'+x+'</div>';
      }
      // Row numbers on left
      for(let y=0;y<height;y++){
        if(y%5===0||TILE>=24)rh+='<div style="position:absolute;left:0;top:'+(y*TILE)+'px;width:'+(TILE*0.45)+'px;text-align:center;font-size:'+(Math.max(7,Math.min(10,TILE*0.3)))+'px;color:rgba(255,255,255,.2);line-height:'+TILE+'px;pointer-events:none">'+y+'</div>';
      }
      rulerEl.innerHTML=rh;
    }else{rulerEl.innerHTML='';}
  }
  const zonesEl=document.getElementById('map-lg-zones');
  const markersEl=document.getElementById('map-lg-markers');
  if(!zonesEl||!markersEl)return;
  // Compute violations: zones where an assigned inmate is outside
  const violatingZoneIds=new Set();
  if(showViolations){
    for(const [mnStr,zoneId] of Object.entries(assignments)){
      const mn=parseInt(mnStr,10);
      const zone=zones.find(function(z){return (z.id||z.name)===String(zoneId);});
      if(!zone)continue;
      const ch=chars.find(function(c){return c.memberNumber===mn;});
      if(!ch||ch.mapX==null||ch.mapY==null)continue;
      const zx=Number(zone.x||0),zy=Number(zone.y||0),zw=Number(zone.width||1),zh2=Number(zone.height||1);
      const cx2=Number(ch.mapX),cy2=Number(ch.mapY);
      if(!(cx2>=zx&&cx2<zx+zw&&cy2>=zy&&cy2<zy+zh2))violatingZoneIds.add(zoneId);
    }
  }
  // Render cell zone overlays
  if(showZones&&zones.length){
    let zh='';
    for(const z of zones){
      const zid=z.id||z.name||'zone';
      const zx=Number(z.x||0),zy=Number(z.y||0),zw=Number(z.width||1),zht=Number(z.height||1);
      const isViolation=violatingZoneIds.has(zid);
      zh+='<div class="map-zone-overlay'+(isViolation?' violation':'')+'" style="left:'+(zx*TILE)+'px;top:'+(zy*TILE)+'px;width:'+(zw*TILE)+'px;height:'+(zht*TILE)+'px;pointer-events:all" onclick="_showMapZonePanel(\\''+esc(zid)+'\\',event.clientX,event.clientY)" title="'+esc(z.name||zid)+(isViolation?' — VIOLATION':'')+'">'+'<div class="map-zone-label">'+esc(z.name||zid)+(isViolation?' &#x26A0;':'')+'</div></div>';
    }
    zonesEl.innerHTML=zh;
  }else{zonesEl.innerHTML='';}
  // Render player markers
  if(!showPlayers){markersEl.innerHTML='';return;}
  const allChars=(chars||[]).map(c=>Object.assign({},c));
  const hasCoord=c=>c.mapX!=null&&c.mapY!=null&&Number.isFinite(Number(c.mapX))&&Number.isFinite(Number(c.mapY))&&Number(c.mapX)>=0&&Number(c.mapX)<width&&Number(c.mapY)>=0&&Number(c.mapY)<height;
  let validChars=allChars.filter(hasCoord).map(c=>Object.assign({},c,{mapX:Number(c.mapX),mapY:Number(c.mapY)}));
  // Apply status filter
  if(_mapStatusFilter&&_mapStatusFilter!=='all'){
    validChars=validChars.filter(function(c){return minimapStatusClass(c)===_mapStatusFilter;});
  }
  const tileGroups=new Map();
  for(const c of validChars){const key=c.mapX+','+c.mapY;tileGroups.set(key,(tileGroups.get(key)||[]).concat([c]));}
  let mh='';
  for(const c of validChars){
    const cls=minimapStatusClass(c);
    const x=c.mapX,y=c.mapY;
    const group=tileGroups.get(x+','+y)||[c];
    const idx=group.indexOf(c);
    const radius=group.length>1?Math.min(10,4+group.length*2):0;
    const angle=group.length>1?(Math.PI*2*idx)/group.length:0;
    const ox=group.length>1?Math.cos(angle)*radius:0,oy=group.length>1?Math.sin(angle)*radius:0;
    const markerSize=Math.max(14,Math.min(22,TILE*0.65));
    const label=(c.name||('#'+c.memberNumber))+' (#'+c.memberNumber+') — '+minimapStatusLabel(c)+' — ['+x+','+y+']';
    mh+='<button class="map-lg-marker '+cls+'" style="left:'+(x*TILE+(TILE/2)+ox)+'px;top:'+(y*TILE+(TILE/2)+oy)+'px;width:'+markerSize+'px;height:'+markerSize+'px;font-size:'+(Math.max(7,markerSize*0.4))+'px" title="'+esc(label)+'" onclick="_showMapPlayerPopup('+c.memberNumber+',event.clientX,event.clientY)" aria-label="'+esc(label)+'">'+esc(minimapMarkerLabel(c))+'</button>';
  }
  markersEl.innerHTML=mh;
}
function renderRoster(chars){
  _rosterChars=chars||[];
  const countEl=document.getElementById('roster-count');
  if(countEl)countEl.textContent=_rosterChars.length?'('+_rosterChars.length+')':'';
  filterRoster();
}
function filterRoster(){
  const q=(document.getElementById('roster-search')?.value||'').toLowerCase();
  const noLatex=document.getElementById('pf-no-latex')?.checked;
  const enforced=document.getElementById('pf-enforced')?.checked;
  const restrained=document.getElementById('pf-restrained')?.checked;
  const trusted=document.getElementById('pf-trusted')?.checked;
  const watched=document.getElementById('pf-watch')?.checked;
  const banned=document.getElementById('pf-banned')?.checked;
  const chars=_rosterChars.filter(c=>{
    if(q && !((c.name||'').toLowerCase().includes(q)||String(c.memberNumber).includes(q)))return false;
    if(noLatex && c.hasLatex)return false;
    if(enforced && !c.isEnforced)return false;
    if(restrained && !c.isRestrained)return false;
    if(trusted && !c.isTrusted)return false;
    if(watched && !_watchSet.has(c.memberNumber))return false;
    if(banned && !_banSet.has(c.memberNumber))return false;
    return true;
  });
  const w=document.getElementById('roster-wrap');
  if(!chars||!chars.length){w.innerHTML='<div class="empty">'+(q||noLatex||enforced||restrained||trusted||watched||banned?'No matching players':'No players in room')+'</div>';updateRosterBulkToolbar();return;}
  let h='<table><thead><tr><th style="width:20px"><input type="checkbox" id="roster-chk-all" onclick="toggleAllCheckboxes(\\'roster-chk\\',this.checked);updateRosterBulkToolbar()"></th><th>Member #</th><th>Name</th><th>Latex</th><th>Keys</th><th>Status</th>'+(IS_VIEWER?'':'<th></th>')+(IS_VOP_CONFIGURED&&!IS_VIEWER?'<th style="width:1%;white-space:nowrap">VOP</th>':'')+'</tr></thead><tbody>';
  const keyBadge={bronze:'<span class="badge badge-bronze" title="Bronze Key">&#x1F511; Bronze</span>',silver:'<span class="badge badge-silver" title="Silver Key">&#x1F511; Silver</span>',gold:'<span class="badge badge-gold" title="Gold Key">&#x1F511; Gold</span>'};
  for(const c of chars){
    const lb=c.hasLatex?'<span class="badge badge-ok">&#x2713; Latex</span>':'<span class="badge badge-warn">&#x26A0; No Latex</span>';
    let sb;
    if(c.isRestrained){sb='<span class="badge badge-danger">&#x1F517; Detained</span>';}
    else if(c.isEnforced){const{text}=fmtCd(c.kickAt);sb='<span class="badge badge-danger">&#x23F3; '+text+'</span>';}
    else if(c.hasLatex){sb='<span class="badge badge-ok">Compliant</span>';}
    else{sb='<span class="badge badge-neutral">Exempt</span>';}
    const trusted=c.isTrusted?'<span class="badge badge-silver" title="Trusted Inmate">&#x1F3C5; Trusted</span> ':'';
    const kb=(c.keys&&c.keys.length)?c.keys.map(k=>keyBadge[k]||'').join(' '):'<span style="color:#555">—</span>';
    let vopBadge='';
    if(c.vopStatus==='escaped'){vopBadge=' <span class="badge" style="color:#ff2222;border-color:#cc1111;font-size:.65em" title="VOP: Escaped">&#x1F534; Escaped</span>';}
    else if(c.vopStatus==='incarcerated'){vopBadge=' <span class="badge" style="color:#3399ff;border-color:#1166cc;font-size:.65em" title="VOP: Incarcerated">&#x1F535; Incarcerated</span>';}
    let actions='';
    if(!IS_VIEWER){
      if(c.isRestrained){actions+='<button class="btn btn-primary btn-sm" style="margin-right:2px" onclick="pardonPlayer('+c.memberNumber+')" title="Release">&#x1F513;</button>';}
      else{actions+='<button class="btn btn-danger btn-sm" style="margin-right:2px" onclick="detainPlayer('+c.memberNumber+')" title="Detain">&#x1F517;</button>';}
      actions+='<button class="btn btn-sm" style="border-color:#e67e22;color:#e67e22;padding:2px 6px;margin-right:2px" onclick="warnPlayer('+c.memberNumber+')" title="Warn">&#x26A0;</button>';
      actions+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777;padding:2px 6px;margin-right:2px" onclick="quickTempAllowlist('+c.memberNumber+')" title="30-min temp allowlist">&#x23F1;</button>';
      actions+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777;padding:2px 6px" onclick="kickPlayer('+c.memberNumber+')" title="Kick">&#x1F462;</button>';
    }
    const vopCell=IS_VOP_CONFIGURED&&!IS_VIEWER?'<td style="white-space:nowrap"><button class="btn btn-sm" style="border-color:#8800cc;color:#bb55ff;padding:2px 6px;font-size:.72em" onclick="vopRosterBtn('+c.memberNumber+',this)" title="Check or add to VOP">&#x26D3; VOP</button></td>':'';
    h+='<tr><td><input type="checkbox" class="roster-chk" value="'+c.memberNumber+'" onchange="updateRosterBulkToolbar()"></td><td style="cursor:pointer" onclick="openPlayerModal('+c.memberNumber+')">'+dispMn(c.memberNumber)+'</td><td>'+esc(c.name)+vopBadge+'</td><td>'+lb+'</td><td>'+kb+'</td><td>'+trusted+sb+'</td>'+(IS_VIEWER?'':'<td style="white-space:nowrap">'+actions+'</td>')+vopCell+'</tr>';
  }
  w.innerHTML=h+'</tbody></table>';
  updateRosterBulkToolbar();
}
function clearPlayerFilters(){
  ['pf-no-latex','pf-enforced','pf-restrained','pf-trusted','pf-watch','pf-banned'].forEach(id=>{const el=document.getElementById(id);if(el)el.checked=false;});
  filterRoster();
}
function updateRosterBulkToolbar(){
  const checked=[...document.querySelectorAll('.roster-chk:checked')];
  const toolbar=document.getElementById('roster-bulk-toolbar');
  const countEl=document.getElementById('roster-bulk-count');
  if(toolbar){toolbar.classList.toggle('visible',checked.length>0);}
  if(countEl)countEl.textContent=String(checked.length);
}
async function batchRosterAllowlist(){
  const mns=[...document.querySelectorAll('.roster-chk:checked')].map(el=>parseInt(el.value,10));
  if(!mns.length)return;
  if(!confirm('Add '+mns.length+' player(s) to the allowlist?'))return;
  for(const mn of mns)await api('POST','/api/allowlist/add',{memberNumber:mn});
  setMsg('al-msg','ok',mns.length+' player(s) added to allowlist.');await loadStatus();
}
async function batchRosterBan(){
  const mns=[...document.querySelectorAll('.roster-chk:checked')].map(el=>parseInt(el.value,10));
  if(!mns.length)return;
  const reason=prompt('Ban reason (optional):');
  if(reason===null)return;
  if(!confirm('Ban '+mns.length+' player(s)?'))return;
  for(const mn of mns)await api('POST','/api/banlist/add',{memberNumber:mn,reason:reason||undefined});
  setMsg('bl-msg','ok',mns.length+' player(s) banned.');await loadStatus();
}
async function batchRosterPardon(){
  const mns=[...document.querySelectorAll('.roster-chk:checked')].map(el=>parseInt(el.value,10));
  if(!mns.length)return;
  if(!confirm('Clear offenses for '+mns.length+' player(s)?'))return;
  for(const mn of mns)await api('POST','/api/offenses/clear',{memberNumber:mn});
  setMsg('off-msg','ok','Offenses cleared for '+mns.length+' player(s).');
}
function renderAllowlist(list){
  document.getElementById('al-count').textContent=list?'('+list.length+')':'';
  const w=document.getElementById('al-table');
  if(!list||!list.length){w.innerHTML='<div class="empty">No members allowlisted</div>';return;}
  let h='<table><thead><tr><th style="width:20px"><input type="checkbox" id="al-chk-all" onclick="toggleAllCheckboxes(\\'al-chk\\',this.checked)"></th><th>Member #</th><th></th></tr></thead><tbody>';
  for(const n of list)h+='<tr><td><input type="checkbox" class="al-chk" value="'+n+'"></td><td style="cursor:pointer" onclick="openPlayerModal('+n+')">'+dispMn(n)+'</td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="allowlistRemove('+n+')">Remove</button></td></tr>';
  h+='</tbody></table><div style="margin-top:8px;display:flex;gap:6px;align-items:center"><button class="btn btn-danger btn-sm" onclick="batchRemoveAllowlist()">&#x2715; Remove Selected</button></div>';
  w.innerHTML=h;
}
function renderBanList(list){
  _banSet=new Set((list||[]).map(e=>typeof e==='number'?e:e.memberNumber));
  document.getElementById('bl-count').textContent=list?'('+list.length+')':'';
  const w=document.getElementById('bl-table');
  if(!list||!list.length){w.innerHTML='<div class="empty">No members banned</div>';return;}
  let h='<table><thead><tr><th style="width:20px"><input type="checkbox" id="bl-chk-all" onclick="toggleAllCheckboxes(\\'bl-chk\\',this.checked)"></th><th>Member #</th><th>Reason</th><th>Expires</th><th></th></tr></thead><tbody>';
  const now=Date.now();
  for(const e of list){
    const mn=typeof e==='number'?e:e.memberNumber;
    const reason=typeof e==='object'&&e.reason?esc(e.reason):'';
    let expCol='<span style="color:#555">—</span>';
    if(typeof e==='object'&&e.expires_at){
      const rem=e.expires_at-now;
      if(rem<=0){expCol='<span style="color:#22dd66;font-size:.72em">Expired</span>';}
      else{
        const hh=Math.floor(rem/3600000),mm=Math.floor((rem%3600000)/60000),dd=Math.floor(rem/86400000);
        const label=dd>0?dd+'d '+hh%24+'h':hh>0?hh+'h '+mm+'m':mm+'m';
        const cls=rem<3600000?'red':rem<86400000?'yellow':'';
        expCol='<span class="countdown '+(cls)+'" data-kickat="'+e.expires_at+'" style="font-size:.78em">'+label+'</span>';
      }
    }
    h+='<tr><td><input type="checkbox" class="bl-chk" value="'+mn+'"></td><td style="cursor:pointer" onclick="openPlayerModal('+mn+')">'+dispMn(mn)+'</td><td style="color:#777;font-size:.82em">'+reason+'</td><td>'+expCol+'</td><td style="text-align:right"><button class="btn btn-primary btn-sm" onclick="banlistRemoveNum('+mn+')">Unban</button></td></tr>';
  }
  h+='</tbody></table><div style="margin-top:8px;display:flex;gap:6px;align-items:center"><button class="btn btn-primary btn-sm" onclick="batchUnbanBanlist()">Unban Selected</button></div>';
  w.innerHTML=h;
}
let _eventsCache=[];
function renderEvents(events){
  _eventsCache=events||[];
  // Rebuild event type dropdown if needed
  const typeFilter=document.getElementById('evt-type-filter');
  if(typeFilter){
    const known=new Set([...[...typeFilter.options].map(o=>o.value).filter(Boolean),..._eventsCache.map(e=>e.action)]);
    const cur=typeFilter.value;
    typeFilter.innerHTML='<option value="">All types</option>';
    for(const t of [...known].sort())typeFilter.innerHTML+='<option value="'+esc(t)+'"'+(cur===t?' selected':'')+'>'+esc(t)+'</option>';
  }
  applyEventFilters();
}
function applyEventFilters(){
  const q=(document.getElementById('evt-search')?.value||'').toLowerCase();
  const typeVal=document.getElementById('evt-type-filter')?.value||'';
  const mnVal=parseInt(document.getElementById('evt-mn-filter')?.value||'',10);
  const fromVal=document.getElementById('evt-from-filter')?.value;
  const toVal=document.getElementById('evt-to-filter')?.value;
  const fromTs=fromVal?new Date(fromVal).getTime():0;
  const toTs=toVal?new Date(toVal).getTime():Infinity;
  const filtered=_eventsCache.filter(e=>{
    if(typeVal&&e.action!==typeVal)return false;
    if(!isNaN(mnVal)&&mnVal>0&&e.memberNumber!==mnVal)return false;
    if(fromTs&&e.timestamp<fromTs)return false;
    if(toTs!==Infinity&&e.timestamp>toTs)return false;
    if(q){const row=(String(e.memberNumber||'')+' '+(e.playerName||'')+' '+e.action+' '+(e.warden||'')+' '+(e.reason||'')).toLowerCase();if(!row.includes(q))return false;}
    return true;
  });
  _renderEventsFiltered(filtered);
}
function clearEventFilters(){
  const ids=['evt-type-filter','evt-mn-filter','evt-from-filter','evt-to-filter','evt-search'];
  for(const id of ids){const el=document.getElementById(id);if(el)el.value='';}
  applyEventFilters();
}
function _renderEventsFiltered(events){
  const w=document.getElementById('evt-table');
  if(!events||!events.length){w.innerHTML='<div class="empty">No events</div>';return;}
  let h='<table><thead><tr><th>Time</th><th>Player</th><th>Member #</th><th>Action</th><th>Warden</th></tr></thead><tbody>';
  for(const e of [...events].reverse()){
    const d=new Date(e.timestamp);
    const ts=d.toLocaleString();
    const player=e.playerName?esc(e.playerName):'<span style="color:#555">—</span>';
    const wardenLabel=e.warden?(e.wardenMemberNumber?esc(e.warden)+' <span class="td-code" style="font-size:.78em">#'+e.wardenMemberNumber+'</span>':esc(e.warden)):'<span style="color:#555">—</span>';
    const action=labelAction(e.action)+(e.reason?' <span style="color:#555">('+esc(e.reason)+')</span>':'');
    h+='<tr><td style="color:#555;font-size:.78em;white-space:nowrap">'+ts+'</td><td>'+player+'</td><td style="cursor:pointer" onclick="openPlayerModal('+e.memberNumber+')">'+dispMn(e.memberNumber)+'</td><td>'+action+'</td><td>'+wardenLabel+'</td></tr>';
  }
  w.innerHTML=h+'</tbody></table>';
}
function renderSignLog(events){
  const w=document.getElementById('sign-table');
  const signs=(events||[]).filter(function(e){return e.action==='sign_placed';});
  if(!signs.length){w.innerHTML='<div class="empty">No wooden sign placements recorded</div>';return;}
  const re=/^Sign text: "(.*?)" \u2014 placed on (.+) \(#(\d+)\)$/;
  let h='<table><thead><tr><th>Time</th><th>Placer Name</th><th>Member ID</th><th>Sign Text</th><th>Placed On</th></tr></thead><tbody>';
  for(const e of [...signs].reverse()){
    const d=new Date(e.timestamp);const ts=d.toLocaleTimeString();
    const m=re.exec(e.reason||'');
    const signText=m?esc(m[1]):esc(e.reason||'');
    const targetName=m?esc(m[2]):'';const targetId=m?m[3]:'';
    h+='<tr><td style="color:#555;font-size:.78em;white-space:nowrap">'+ts+'</td><td>'+esc(e.playerName||'')+'</td><td style="cursor:pointer" onclick="openPlayerModal('+e.memberNumber+')">'+dispMn(e.memberNumber)+'</td><td>'+signText+'</td><td>'+targetName+(targetId?' (#'+targetId+')':'')+'</td></tr>';
  }
  w.innerHTML=h+'</tbody></table>';
}
function renderLogs(logs){
  if(!logs||!logs.length)return;
  const lb=document.getElementById('logbox');
  const atBot=lb.scrollHeight-lb.clientHeight-lb.scrollTop<40;
  let h='';
  for(const line of logs){
    let s='color:#777';
    if(/error|Error|ERROR|fail|FAIL/i.test(line))s='color:#ff2222';
    else if(/warn|WARN/i.test(line))s='color:#ffcc00';
    else if(/info|INFO|start|Start|listen/i.test(line))s='color:#ff6600';
    h+='<div style="'+s+'">'+line.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')+'</div>';
  }
  lb.innerHTML=h||'(no logs)';if(atBot)lb.scrollTop=lb.scrollHeight;
}
function setMsg(id,cls,text){const el=document.getElementById(id);el.className='msg '+cls;el.textContent=text;setTimeout(()=>{el.textContent='';el.className='msg';},5000);}
/* ── Last-refresh timestamp ── */
var _lastRefreshTs=0;
var _cachedStatus=null;
var _mapLgLayoutKey='';
function updateRefreshBar(fetching){
  const lbl=document.getElementById('metrics-updated');
  if(!lbl)return;
  if(fetching){lbl.textContent='fetching…';return;}
  _lastRefreshTs=Date.now();
  lbl.textContent='updated just now';
}
setInterval(function(){
  if(!_lastRefreshTs)return;
  const el=document.getElementById('metrics-updated');if(!el)return;
  const s=Math.round((Date.now()-_lastRefreshTs)/1000);
  el.textContent='updated '+(s<60?s+'s ago':Math.floor(s/60)+'m ago');
},3000);
async function loadStatus(){
  updateRefreshBar(true);
  try{
  const s=await api('GET','/api/status');
  updateRefreshBar(false);
  if(!s){document.getElementById('stxt').textContent='ERROR';document.getElementById('stxt').className='stxt off';return;}
  if(s.ok===false){
    const st=document.getElementById('stxt');st.className='stxt off';st.textContent='ERROR';
    document.getElementById('smeta').textContent=s.error||'';return;
  }
  const on=s.active;
  document.getElementById('dot').className='dot '+(on?'on':'off');
  const st=document.getElementById('stxt');st.className='stxt '+(on?'on':'off');st.textContent=on?'ONLINE':'OFFLINE';
  const hp=document.getElementById('header-status-pill');
  const ht=document.getElementById('header-status-text');
  if(hp&&ht){hp.classList.remove('online','offline');hp.classList.add(on?'online':'offline');ht.textContent=on?'Bot Online':'Bot Offline';}
  document.getElementById('smeta').textContent=s.serviceStatus||'';
  document.getElementById('b-start').disabled=on;
  document.getElementById('b-stop').disabled=!on;
  document.getElementById('b-restart').disabled=!on;
  // Update sticky ops bar
  const sobDot=document.getElementById('sob-dot');const sobStatus=document.getElementById('sob-status');const sobUptime=document.getElementById('sob-uptime');
  const sobStart=document.getElementById('sob-start');const sobStop=document.getElementById('sob-stop');const sobRestart=document.getElementById('sob-restart');const sobLdBtn=document.getElementById('sob-ld-btn');
  if(sobDot){sobDot.className='sob-dot '+(on?'on':'off');}
  if(sobStatus){sobStatus.className='sob-status '+(on?'on':'off');sobStatus.textContent=on?'ONLINE':'OFFLINE';}
  if(sobStart)sobStart.disabled=on;if(sobStop)sobStop.disabled=!on;if(sobRestart)sobRestart.disabled=!on;
  if(sobLdBtn)sobLdBtn.disabled=false;
  const g=s.gameStats;
  const minimap=s.minimap||null;
  // Merge static config.json values with live runtime config (runtime overrides static).
  const cfg=Object.assign({},s.config||{},(g&&g.config)?g.config:{});
  // cell_assignments is persisted to config.json on every change and is always
  // freshly read from disk on each /api/status call.  The bot's status file is
  // only flushed every ~5 s, so g.config.cell_assignments can be stale right
  // after an assign/unassign operation.  Restore the authoritative value so the
  // table updates immediately without waiting for the next bot status flush.
  if(s.config&&s.config.cell_assignments!=null)cfg.cell_assignments=s.config.cell_assignments;
  if(g){
    document.getElementById('sp').textContent=g.players??'—';
    const enfCount=g.enforcements?g.enforcements.length:0;
    document.getElementById('se').textContent=enfCount||'—';
    document.getElementById('sa').textContent=cfg&&cfg.allowlist?cfg.allowlist.length:'—';
    document.getElementById('sk').textContent=cfg?cfg.kick_minutes:'—';
    document.getElementById('sei').textContent=cfg&&cfg.escaped_inmates!=null?cfg.escaped_inmates:'—';
    document.getElementById('sq').textContent=typeof g.queueDepth==='number'?String(g.queueDepth):'—';
    if(g.startedAt)document.getElementById('uptime').textContent='Uptime: '+fmtUptime(Date.now()-g.startedAt);
    if(g.startedAt&&sobUptime)sobUptime.textContent='up '+fmtUptime(Date.now()-g.startedAt);
    renderEnforce(g.enforcements);renderRoster(g.characters);
    renderMinimap(minimap,g.characters||[]);
    if(g.events){renderEvents(g.events);renderSignLog(g.events);if(!_shiftSummaryShown)maybeShowShiftSummary(g.events);if(_activeTab==='reports')renderEnforcementTimeline(g.events);}else{renderSignLog([]);}
    if(g.tempAllowlist)renderTempAllowlist(g.tempAllowlist);
    // Update lockdown state
    const ldActive=g.lockdownActive??false;
    const ldDot=document.getElementById('ld-dot'),ldStxt=document.getElementById('ld-stxt'),ldBtn=document.getElementById('ld-btn');
    ldDot.className='dot '+(ldActive?'off':'on');
    ldStxt.className='stxt '+(ldActive?'off':'on');
    ldStxt.textContent=ldActive?'LOCKDOWN ACTIVE':'NORMAL OPERATIONS';
    ldBtn.textContent=ldActive?'\uD83D\uDD13 Lift Lockdown':'\uD83D\uDD12 Activate Lockdown';
    ldBtn.className='btn '+(ldActive?'btn-restart':'btn-danger');
    ldBtn.dataset.lockdownActive=String(ldActive);
    ldBtn.disabled=false;
    const qaLdBtn=document.getElementById('qa-ld-btn');
    if(qaLdBtn){qaLdBtn.textContent=ldActive?'\uD83D\uDD13 Lift Lockdown':'\uD83D\uDD12 Activate Lockdown';qaLdBtn.className='btn '+(ldActive?'btn-restart':'btn-danger');qaLdBtn.disabled=false;}
    if(sobLdBtn){sobLdBtn.textContent=ldActive?'\uD83D\uDD13 Lift Lockdown':'\uD83D\uDD12 Lockdown';sobLdBtn.className='btn btn-sm '+(ldActive?'btn-restart':'');}
    // Dashboard badge: active enforcements
    setTabBadge('dashboard',enfCount);
    const ap=document.getElementById('header-alert-pill');
    const ac=document.getElementById('header-alert-count');
    if(ap&&ac){
      ac.textContent=String(enfCount);
      ap.style.display=enfCount>0?'inline-flex':'none';
    }
  }else{
    document.getElementById('sp').textContent='—';document.getElementById('se').textContent='—';
    document.getElementById('sei').textContent='—';
    document.getElementById('uptime').textContent='';
    renderMinimap(minimap,[]);
    const ap=document.getElementById('header-alert-pill');if(ap)ap.style.display='none';
  }
  if(cfg){
    const ki=document.getElementById('cfg-kick'),wi=document.getElementById('cfg-warn'),ji=document.getElementById('cfg-join'),ai=document.getElementById('cfg-autoban');
    if(!ki.dataset.dirty){ki.value=cfg.kick_minutes??'';wi.value=cfg.warn_minutes??'';ji.value=cfg.join_delay_seconds??'';}
    if(!ai.dataset.dirty)ai.value=cfg.auto_ban_offenses??2;
    const rmi=document.getElementById('cfg-restrain-minutes'),tmi=document.getElementById('cfg-trust-multiplier');
    if(rmi&&!rmi.dataset.dirty)rmi.value=cfg.restrain_minutes??0;
    if(tmi&&!tmi.dataset.dirty)tmi.value=cfg.trust_multiplier??2;
    const wdChk=document.getElementById('cfg-warden-duty');
    if(wdChk)wdChk.checked=!!cfg.warden_duty_announcements;
    const wonEl=document.getElementById('cfg-warden-on-msg'),woffEl=document.getElementById('cfg-warden-off-msg');
    if(wonEl&&!wonEl.dataset.dirty)wonEl.value=cfg.warden_on_duty_message||'';
    if(woffEl&&!woffEl.dataset.dirty)woffEl.value=cfg.warden_off_duty_message||'';
    // Schedule override badge
    const schedOverrideBadge=document.getElementById('sched-override-badge');
    const schedNextWindow=document.getElementById('sched-next-window');
    if(schedOverrideBadge){
      const ov=g&&g.scheduleOverride!==undefined?g.scheduleOverride:null;
      if(ov){schedOverrideBadge.style.display='block';schedOverrideBadge.textContent='\u26A0 Override active: room is forced '+ov+'. Use /bot schedule override clear to remove.';}
      else{schedOverrideBadge.style.display='none';}
    }
    if(schedNextWindow){
      const sched=cfg.schedule;
      if(sched&&sched.enabled&&Array.isArray(sched.windows)&&sched.windows.length){
        const nw=calcNextSchedWindow(sched.windows);
        if(nw){schedNextWindow.style.display='block';schedNextWindow.textContent=nw;}
        else{schedNextWindow.style.display='none';}
      } else{schedNextWindow.style.display='none';}
    }
    renderAllowlist(cfg.allowlist||[]);
    renderBanList(cfg.ban_list||[]);
    renderTrustedMembers(cfg.trusted_members||[]);
    if(cfg.offense_tiers!==undefined && !_tiersDirty)renderTierEditor(cfg.offense_tiers||[]);
    if(cfg.announcements!==undefined && !_annsDirty)renderAnnouncementsEditor(cfg.announcements||[]);
    if(cfg.chat_filters!==undefined && !_filtersDirty)renderFiltersEditor(cfg.chat_filters||[]);
    var featMap={'feat-cell-capacity':'cell_capacity_enabled','feat-door-enforcement':'door_enforcement_enabled','feat-warden-dm':'warden_dm_relay_enabled','feat-inmate-profile':'inmate_profile_enabled','feat-release-poll':'release_poll_enabled','feat-heatmap':'heatmap_enabled','feat-identity-lookup':'identity_lookup_enabled','feat-chat-monitor':'chat_monitor_enabled'};
    Object.entries(featMap).forEach(function(pair){var id=pair[0],key=pair[1];var el=document.getElementById(id);if(el&&!el.dataset.dirty)el.checked=!!cfg[key];});
    var fqh=document.getElementById('feat-quiet-hours');if(fqh&&!fqh.dataset.dirty&&cfg.quiet_hours)fqh.checked=!!cfg.quiet_hours.enabled;
    var qsEl=document.getElementById('feat-quiet-start'),qeEl=document.getElementById('feat-quiet-end');
    if(qsEl&&!qsEl.dataset.dirty&&cfg.quiet_hours)qsEl.value=cfg.quiet_hours.start||'22:00';
    if(qeEl&&!qeEl.dataset.dirty&&cfg.quiet_hours)qeEl.value=cfg.quiet_hours.end||'08:00';
    var pmwEl=document.getElementById('feat-poll-min-wardens'),pdEl=document.getElementById('feat-poll-duration');
    if(pmwEl&&!pmwEl.dataset.dirty)pmwEl.value=String(cfg.release_poll_min_wardens??1);
    if(pdEl&&!pdEl.dataset.dirty)pdEl.value=String(cfg.release_poll_duration_minutes??5);
    var iuEl=document.getElementById('feat-identity-url');
    if(iuEl&&!iuEl.dataset.dirty)iuEl.value=cfg.identity_lookup_url||'';
    // Parole / good-time fields
    var pmEl=document.getElementById('feat-parole-minutes');
    if(pmEl&&!pmEl.dataset.dirty)pmEl.value=String(cfg.parole_threshold_minutes??0);
    var grmEl=document.getElementById('feat-goodtime-reward-minutes');
    if(grmEl&&!grmEl.dataset.dirty)grmEl.value=String(cfg.good_time_reward_minutes??0);
    var grhEl=document.getElementById('feat-goodtime-reward-hours');
    if(grhEl&&!grhEl.dataset.dirty)grhEl.value=String(cfg.good_time_reward_hours??2);
    // Messages subtab
    var mcaEl=document.getElementById('msg-cell-assigned');
    if(mcaEl&&!mcaEl.dataset.dirty)mcaEl.value=cfg.cell_assigned_message||'';
    var mcvEl=document.getElementById('msg-cell-violation-warn');
    if(mcvEl&&!mcvEl.dataset.dirty)mcvEl.value=cfg.cell_violation_warn_message||'';
    var mcrEl=document.getElementById('msg-cell-return');
    if(mcrEl&&!mcrEl.dataset.dirty)mcrEl.value=cfg.cell_return_message||'';
    var mcrjEl=document.getElementById('msg-cell-rejoin');
    if(mcrjEl&&!mcrjEl.dataset.dirty)mcrjEl.value=cfg.cell_rejoin_message||'';
    var chatMonSection=document.getElementById('chat-monitor-section');
    if(chatMonSection)chatMonSection.style.display=cfg.chat_monitor_enabled?'':'none';
    if(cfg.cell_zones!==undefined && !_cellZonesEditorDirty)renderCellZones(cfg.cell_zones||[], cfg.cell_assignments||{});
    // Rejoin teleport settings
    const rejoinEnabledEl=document.getElementById('cell-rejoin-enabled');
    const rejoinSecsEl=document.getElementById('cell-rejoin-secs');
    const rejoinDelayRow=document.getElementById('cell-rejoin-delay-row');
    if(rejoinEnabledEl&&!rejoinEnabledEl.dataset.dirty){
      const secs=cfg.cell_join_relocate_seconds!==undefined?Number(cfg.cell_join_relocate_seconds):10;
      const enabled=secs>0;
      rejoinEnabledEl.checked=enabled;
      if(rejoinSecsEl&&!rejoinSecsEl.dataset.dirty)rejoinSecsEl.value=String(enabled?secs:10);
      if(rejoinDelayRow)rejoinDelayRow.style.display=enabled?'flex':'none';
    }
    // Cell door lock
    const cdlEl=document.getElementById('cell-door-lock-enabled');
    if(cdlEl&&!cdlEl.dataset.dirty)cdlEl.checked=!!cfg.cell_door_lock_enabled;
    // Cell return timer
    const crtEl=document.getElementById('cell-return-minutes');
    if(crtEl&&!crtEl.dataset.dirty)crtEl.value=String(cfg.cell_return_minutes!==undefined?Number(cfg.cell_return_minutes):2);
    const go=document.getElementById('cfg-guard-outfit'),io=document.getElementById('cfg-inmate-outfit'),ro=document.getElementById('cfg-restrain-outfit');
    if(!go.dataset.dirty)go.value=cfg.guard_outfit||'';
    if(!io.dataset.dirty)io.value=cfg.inmate_outfit||'';
    if(!ro.dataset.dirty)ro.value=cfg.restrain_outfit||'';
    if(document.activeElement.id!=='cfg-restrain-mode'){const rm=cfg.restrain_mode;document.getElementById('cfg-restrain-mode').value=rm==='none'?'none':rm==='restrain'||rm===true?'restrain':'kick';}
    const kw=document.getElementById('cfg-keywords');
    if(!kw.dataset.dirty)kw.value=(cfg.approved_keywords||[]).join(', ');
    const at=document.getElementById('cfg-announce-text');
    if(!at.dataset.dirty)at.value=cfg.join_announcement||'';
    document.getElementById('cfg-announce-enabled').checked=!!cfg.join_announcement_enabled;
    const mc=document.getElementById('cfg-map-code');
    if(!mc.dataset.dirty)mc.value=cfg.map_code||'';
    const hk=cfg.housekeeping||{};
    const hko=document.getElementById('hk-offenses');
    const hka=document.getElementById('hk-archive');
    const hkb=document.getElementById('hk-bans');
    if(hko&&!hko.dataset.dirty)hko.value=String(hk.clear_offenses_after_days??0);
    if(hka&&!hka.dataset.dirty)hka.value=String(hk.archive_events_after_days??0);
    if(hkb&&!hkb.dataset.dirty)hkb.value=String(hk.max_ban_age_days??0);
    // Schedule UI fields
    const sched=cfg.schedule||{};
    const schedEnabledEl=document.getElementById('sched-enabled');
    const schedTzEl=document.getElementById('sched-tz');
    if(schedEnabledEl&&!schedEnabledEl.dataset.dirty)schedEnabledEl.checked=!!sched.enabled;
    if(schedTzEl&&!schedTzEl.dataset.dirty)schedTzEl.value=sched.timezone||'UTC';
    if(Array.isArray(sched.windows)&&!document.querySelector('[id^=sched-win-]')){
      sched.windows.forEach(w=>addSchedWindow(w.days,w.open,w.close));
    }
  }
  if(s.roomConfig){
    const rc=s.roomConfig;
    const rn=document.getElementById('cfg-room-name'),rd=document.getElementById('cfg-room-description');
    if(!rn.dataset.dirty)rn.value=rc.room_name||'';
    if(!rd.dataset.dirty)rd.value=rc.room_description||'';
    document.getElementById('cfg-room-private').checked=!!rc.room_private;
    document.getElementById('cfg-room-locked').checked=!!rc.room_locked;
  }
  _cachedStatus=s;
  if(_activeTab==='map')renderFullscreenMap(s);
  }catch(e){updateRefreshBar(false);const st=document.getElementById('stxt');st.className='stxt off';st.textContent='ERROR';document.getElementById('smeta').textContent=String(e);const hp=document.getElementById('header-status-pill');const ht=document.getElementById('header-status-text');if(hp&&ht){hp.classList.remove('online');hp.classList.add('offline');ht.textContent='Status Error';}}
}
async function loadLogs(){const s=await api('GET','/api/logs');if(s&&s.logs)renderLogs(s.logs);}
async function ctl(action){
  const msg=document.getElementById('cmsg');msg.className='msg info';
  msg.textContent={start:'Starting bot...',stop:'Stopping bot...',restart:'Restarting bot...'}[action];
  const r=await api('POST','/api/bot/'+action,{});if(!r)return;
  if(r.ok){msg.className='msg ok';msg.textContent=action[0].toUpperCase()+action.slice(1)+' command sent.';setTimeout(loadStatus,2500);}
  else{msg.className='msg err';msg.textContent='Error: '+(r.error||'unknown');}
}
async function allowlistAdd(){
  const input=document.getElementById('al-input');const mn=parseInt(input.value,10);
  if(!mn||mn<1){setMsg('al-msg','err','Enter a valid member number.');return;}
  const r=await api('POST','/api/allowlist/add',{memberNumber:mn});if(!r)return;
  if(r.ok){input.value='';setMsg('al-msg','ok','#'+mn+' added to allowlist.');await loadStatus();}
  else setMsg('al-msg','err',r.error||'Failed to add.');
}
async function allowlistRemove(mn){
  const r=await api('POST','/api/allowlist/remove',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('al-msg','ok','#'+mn+' removed from allowlist.');await loadStatus();}
  else setMsg('al-msg','err',r.error||'Failed to remove.');
}
async function saveSettings(){
  const kick=parseFloat(document.getElementById('cfg-kick').value);
  const warn=parseFloat(document.getElementById('cfg-warn').value);
  const join=parseFloat(document.getElementById('cfg-join').value);
  const autoban=parseInt(document.getElementById('cfg-autoban').value,10);
  const restrainMin=parseFloat(document.getElementById('cfg-restrain-minutes').value||'0');
  const trustMul=parseFloat(document.getElementById('cfg-trust-multiplier').value||'2');
  const wardenDuty=document.getElementById('cfg-warden-duty').checked;
  const wardenOnMsg=document.getElementById('cfg-warden-on-msg').value;
  const wardenOffMsg=document.getElementById('cfg-warden-off-msg').value;
  if(isNaN(kick)||isNaN(warn)||isNaN(join)){setMsg('cfg-msg','err','Kick, warn, and join fields are required.');return;}
  if(warn>=kick){setMsg('cfg-msg','err','Warn time must be less than kick time.');return;}
  const body={kick_minutes:kick,warn_minutes:warn,join_delay_seconds:join,restrain_minutes:restrainMin,trust_multiplier:trustMul,warden_duty_announcements:wardenDuty,warden_on_duty_message:wardenOnMsg,warden_off_duty_message:wardenOffMsg};
  if(!isNaN(autoban)&&autoban>=1)body.auto_ban_offenses=autoban;
  const r=await api('POST','/api/config',body);if(!r)return;
  if(r.ok){setMsg('cfg-msg','ok','Settings saved and applied.');['cfg-kick','cfg-warn','cfg-join','cfg-autoban','cfg-restrain-minutes','cfg-trust-multiplier','cfg-warden-on-msg','cfg-warden-off-msg'].forEach(id=>delete document.getElementById(id).dataset.dirty);setSubtabDirty('enforcement',false);}
  else setMsg('cfg-msg','err',r.error||'Failed to save.');
}
async function banlistAdd(){
  const input=document.getElementById('bl-input');const mn=parseInt(input.value,10);
  const reason=document.getElementById('bl-reason').value.trim();
  const durEl=document.getElementById('bl-duration');const durVal=durEl?durEl.value.trim():'';
  const duration_minutes=durVal&&!isNaN(parseFloat(durVal))&&parseFloat(durVal)>0?parseFloat(durVal):undefined;
  if(!mn||mn<1){setMsg('bl-msg','err','Enter a valid member number.');return;}
  const durLabel=duration_minutes?(' for '+duration_minutes+' min'):'';
  if(!confirm('Ban member #'+mn+(reason?' with reason: "'+reason+'"':'')+durLabel+'?'))return;
  const body={memberNumber:mn,reason:reason||undefined};
  if(duration_minutes)body.duration_minutes=duration_minutes;
  const r=await api('POST','/api/banlist/add',body);if(!r)return;
  if(r.ok){input.value='';document.getElementById('bl-reason').value='';if(durEl)durEl.value='';setMsg('bl-msg','ok','#'+mn+' banned'+durLabel+'.');await loadStatus();}
  else setMsg('bl-msg','err',r.error||'Failed to ban.');
}
async function banlistRemove(){
  const input=document.getElementById('bl-input');const mn=parseInt(input.value,10);
  if(!mn||mn<1){setMsg('bl-msg','err','Enter a valid member number.');return;}
  const r=await api('POST','/api/banlist/remove',{memberNumber:mn});if(!r)return;
  if(r.ok){input.value='';setMsg('bl-msg','ok','#'+mn+' unbanned.');await loadStatus();}
  else setMsg('bl-msg','err',r.error||'Failed to unban.');
}
async function banlistRemoveNum(mn){
  const r=await api('POST','/api/banlist/remove',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('bl-msg','ok','#'+mn+' unbanned.');await loadStatus();}
  else setMsg('bl-msg','err',r.error||'Failed to unban.');
}
async function allowlistAddNum(mn){
  const r=await api('POST','/api/allowlist/add',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('al-msg','ok','#'+mn+' added to allowlist.');await loadStatus();}
  else setMsg('al-msg','err',r.error||'Failed to add.');
}
async function banlistAddNum(mn){
  if(!confirm('Ban member #'+mn+'?'))return;
  const r=await api('POST','/api/banlist/add',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('bl-msg','ok','#'+mn+' banned.');await loadStatus();}
  else setMsg('bl-msg','err',r.error||'Failed to ban.');
}
async function trustAddNum(mn){
  const r=await api('POST','/api/trust/add',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('tm-msg','ok','#'+mn+' trusted.');await loadStatus();}
  else setMsg('tm-msg','err',r.error||'Failed.');
}
async function saveOutfits(){
  const guard=document.getElementById('cfg-guard-outfit').value.trim();
  const inmate=document.getElementById('cfg-inmate-outfit').value.trim();
  const restrain=document.getElementById('cfg-restrain-outfit').value.trim();
  const modeVal=document.getElementById('cfg-restrain-mode').value; // "kick"|"restrain"|"none"
  const mode=modeVal==='none'?'none':modeVal==='restrain';
  const r=await api('POST','/api/config/outfits',{guard_outfit:guard,inmate_outfit:inmate,restrain_outfit:restrain,restrain_mode:mode});if(!r)return;
  if(r.ok){
    setMsg('outfit-msg','ok','Outfit codes saved.');
    delete document.getElementById('cfg-guard-outfit').dataset.dirty;
    delete document.getElementById('cfg-inmate-outfit').dataset.dirty;
    delete document.getElementById('cfg-restrain-outfit').dataset.dirty;
    setSubtabDirty('enforcement',false);
  }else setMsg('outfit-msg','err',r.error||'Failed to save.');
}
async function saveKeywords(){
  const raw=document.getElementById('cfg-keywords').value;
  const keywords=raw.split(',').map(k=>k.trim().toLowerCase()).filter(Boolean);
  const r=await api('POST','/api/config/keywords',{approved_keywords:keywords});if(!r)return;
  if(r.ok){setMsg('kw-msg','ok','Keywords saved.');delete document.getElementById('cfg-keywords').dataset.dirty;setSubtabDirty('enforcement',false);}
  else setMsg('kw-msg','err',r.error||'Failed to save.');
}
async function saveAnnouncement(){
  const text=document.getElementById('cfg-announce-text').value.trim();
  const enabled=document.getElementById('cfg-announce-enabled').checked;
  const r=await api('POST','/api/config/announcement',{join_announcement:text,join_announcement_enabled:enabled});if(!r)return;
  if(r.ok){setMsg('ann-msg','ok','Announcement saved.');delete document.getElementById('cfg-announce-text').dataset.dirty;setSubtabDirty('room',false);}
  else setMsg('ann-msg','err',r.error||'Failed to save.');
}
async function clearOffenses(){
  const raw=document.getElementById('off-input').value.trim();
  const mn=raw?parseInt(raw,10):undefined;
  if(raw&&(!mn||isNaN(mn))){setMsg('off-msg','err','Enter a valid member number or leave blank to clear all.');return;}
  const label=mn?'#'+mn:'all members';
  if(!confirm('Clear offences for '+label+'?'))return;
  const r=await api('POST','/api/offenses/clear',mn?{memberNumber:mn}:{});if(!r)return;
  if(r.ok)setMsg('off-msg','ok','Offences cleared for '+label+'.');
  else setMsg('off-msg','err',r.error||'Failed to clear offences.');
}
async function saveMapCode(){
  const code=document.getElementById('cfg-map-code').value.trim();
  if(!code){setMsg('map-code-msg','err','Paste a map code first.');return;}
  const r=await api('POST','/api/config/mapcode',{map_code:code});if(!r)return;
  if(r.ok){setMsg('map-code-msg','ok','Map code saved and applied.');delete document.getElementById('cfg-map-code').dataset.dirty;setSubtabDirty('room',false);}
  else setMsg('map-code-msg','err',r.error||'Failed to save.');
}
function copyMapCode(){
  const el=document.getElementById('cfg-map-code');
  if(!el.value){setMsg('map-code-msg','err','No map code to copy.');return;}
  navigator.clipboard.writeText(el.value).then(()=>setMsg('map-code-msg','ok','Copied!')).catch(()=>setMsg('map-code-msg','err','Copy failed.'));
}
async function saveRoomSettings(){
  const name=document.getElementById('cfg-room-name').value.trim();
  const desc=document.getElementById('cfg-room-description').value.trim();
  const priv=document.getElementById('cfg-room-private').checked;
  const locked=document.getElementById('cfg-room-locked').checked;
  if(!name){setMsg('room-msg','err','Room name is required.');return;}
  const r=await api('POST','/api/config/room',{room_name:name,room_description:desc,room_private:priv,room_locked:locked});if(!r)return;
  if(r.ok){
    setMsg('room-msg','ok','Room settings saved.');
    delete document.getElementById('cfg-room-name').dataset.dirty;
    delete document.getElementById('cfg-room-description').dataset.dirty;
    setSubtabDirty('room',false);
  }else setMsg('room-msg','err',r.error||'Failed to save.');
}
async function toggleLockdown(){
  const btn=document.getElementById('ld-btn');
  const activate=btn.dataset.lockdownActive!=='true';
  const r=await api('POST','/api/lockdown',{active:activate});if(!r)return;
  if(r.ok){setMsg('ld-msg','ok',activate?'Lockdown activated.':'Lockdown lifted.');setTimeout(loadStatus,800);}
  else setMsg('ld-msg','err',r.error||'Failed.');
}
function filterTable(tableId,searchId){
  const q=document.getElementById(searchId).value.toLowerCase();
  const rows=document.querySelectorAll('#'+tableId+' table tbody tr');
  rows.forEach(tr=>{tr.style.display=tr.textContent.toLowerCase().includes(q)?'':'none';});
}
let _notesCache={};
let _playersCache={};
function dispMn(mn){
  const e=_playersCache[mn];
  if(e&&(e.nickName||e.name)){
    const display=e.nickName||e.name;
    const tip=e.name+' (#'+mn+')';
    return '<span title="'+esc(tip)+'">'+esc(display)+' <span class="td-code" style="font-size:.78em;color:#777">#'+mn+'</span></span>';
  }
  return '<span class="td-code">#'+mn+'</span>';
}
function dispMnPlain(mn){
  const e=_playersCache[mn];
  return (e&&(e.nickName||e.name))?(e.nickName||e.name)+' (#'+mn+')':'#'+mn;
}
function renderNotes(notes){
  _notesCache=notes||{};
  const w=document.getElementById('note-table');
  const entries=Object.entries(_notesCache);
  if(!entries.length){w.innerHTML='<div class="empty">No notes</div>';return;}
  entries.sort((a,b)=>Number(a[0])-Number(b[0]));
  let h='<table><thead><tr><th>Member #</th><th>Note</th><th></th></tr></thead><tbody>';
  for(const [mn,note] of entries){
    h+='<tr><td class="td-code">#'+esc(mn)+'</td><td style="color:#ddd8d0;font-size:.82em">'+esc(String(note))+'</td><td style="text-align:right;white-space:nowrap"><button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="editNote('+Number(mn)+')">Edit</button> <button class="btn btn-danger btn-sm" onclick="deleteNote('+Number(mn)+')">&#x2715;</button></td></tr>';
  }
  w.innerHTML=h+'</tbody></table>';
}
async function loadNotes(){
  const r=await api('GET','/api/notes');
  if(r&&r.notes)renderNotes(r.notes);
}
async function saveNoteForm(){
  const mn=parseInt(document.getElementById('note-input-mn').value,10);
  const note=document.getElementById('note-input-text').value;
  if(!mn||mn<1){setMsg('note-msg','err','Enter a valid member number.');return;}
  const r=await api('POST','/api/notes',{memberNumber:mn,note});if(!r)return;
  if(r.ok){document.getElementById('note-input-mn').value='';document.getElementById('note-input-text').value='';setMsg('note-msg','ok','Note saved for #'+mn+'.');await loadNotes();}
  else setMsg('note-msg','err',r.error||'Failed to save note.');
}
function editNote(mn){
  document.getElementById('note-input-mn').value=mn;
  document.getElementById('note-input-text').value=_notesCache[mn]||'';
  document.getElementById('note-input-text').focus();
}
async function deleteNote(mn){
  if(!confirm('Delete note for #'+mn+'?'))return;
  const r=await api('POST','/api/notes',{memberNumber:mn,note:''});if(!r)return;
  if(r.ok){setMsg('note-msg','ok','Note deleted for #'+mn+'.');await loadNotes();}
  else setMsg('note-msg','err',r.error||'Failed to delete note.');
}

/* ── Known Players (auto-recorded by bot) ── */
async function loadPlayersData(){
  const r=await api('GET','/api/players');
  if(r&&r.players)_playersCache=r.players;
}
['cfg-kick','cfg-warn','cfg-join','cfg-autoban','cfg-restrain-minutes','cfg-trust-multiplier','cfg-warden-on-msg','cfg-warden-off-msg','cfg-guard-outfit','cfg-inmate-outfit','cfg-restrain-outfit','cfg-keywords'].forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('input',()=>{el.dataset.dirty='1';setSubtabDirty('enforcement',true);});});
['cfg-announce-text','cfg-room-name','cfg-room-description','cfg-map-code','sched-tz'].forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('input',()=>{el.dataset.dirty='1';setSubtabDirty('room',true);});});
['cfg-room-private','cfg-room-locked','cfg-announce-enabled','sched-enabled','hk-offenses','hk-archive','hk-bans'].forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('change',()=>{setSubtabDirty(id.startsWith('hk-')?'integrations':'room',true);});});
['cfg-import-text'].forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('input',()=>{setSubtabDirty('integrations',true);});});
/* ── Complex editor dirty tracking via event delegation ── */
['tier-rows','ann-rows','filter-rows'].forEach(function(cid){
  const c=document.getElementById(cid);
  if(!c)return;
  c.addEventListener('focusin',function(){
    if(cid==='tier-rows')_tiersDirty=true;
    else if(cid==='ann-rows')_annsDirty=true;
    else if(cid==='filter-rows')_filtersDirty=true;
  });
  c.addEventListener('change',function(){
    if(cid==='tier-rows')_tiersDirty=true;
    else if(cid==='ann-rows')_annsDirty=true;
    else if(cid==='filter-rows')_filtersDirty=true;
  });
});
['cell-add-name','cell-add-x','cell-add-y','cell-add-width','cell-add-height'].forEach(function(id){
  const el=document.getElementById(id);
  if(el)el.addEventListener('input',function(){_cellZonesEditorDirty=true;});
});

/* ── Temp Allowlist ── */
async function tempAllowlistAdd(){
  const mn=parseInt(document.getElementById('ta-input').value,10);
  const mins=parseFloat(document.getElementById('ta-mins').value);
  if(!mn||mn<1){setMsg('ta-msg','err','Enter a valid member number.');return;}
  if(!mins||mins<=0){setMsg('ta-msg','err','Enter a valid duration in minutes.');return;}
  const r=await api('POST','/api/allowlist/temp',{memberNumber:mn,minutes:mins});if(!r)return;
  if(r.ok){document.getElementById('ta-input').value='';document.getElementById('ta-mins').value='';setMsg('ta-msg','ok','#'+mn+' temp-exempted for '+mins+' min.');}
  else setMsg('ta-msg','err',r.error||'Failed.');
}
function renderTempAllowlist(list){
  document.getElementById('ta-count').textContent=list?'('+list.length+')':'';
  const w=document.getElementById('ta-table');
  if(!list||!list.length){w.innerHTML='<div class="empty">No active temp exemptions</div>';return;}
  let h='<table><thead><tr><th>Member #</th><th>Expires in</th></tr></thead><tbody>';
  for(const e of list){
    const ms=e.expiresAt-Date.now();
    const s=Math.max(0,Math.ceil(ms/1000));
    const exp=s>=60?Math.floor(s/60)+'m '+(s%60)+'s':s+'s';
    h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+e.memberNumber+')">'+dispMn(e.memberNumber)+'</td><td><span class="countdown '+(ms<60000?'red':ms<300000?'yellow':'green')+'" data-kickat="'+e.expiresAt+'">'+exp+'</span></td></tr>';
  }
  w.innerHTML=h+'</tbody></table>';
}

/* ── Trusted Members ── */
async function trustAdd(){
  const input=document.getElementById('tm-input');const mn=parseInt(input.value,10);
  if(!mn||mn<1){setMsg('tm-msg','err','Enter a valid member number.');return;}
  const r=await api('POST','/api/trust/add',{memberNumber:mn});if(!r)return;
  if(r.ok){input.value='';setMsg('tm-msg','ok','#'+mn+' added to trusted tier.');await loadStatus();}
  else setMsg('tm-msg','err',r.error||'Failed.');
}
async function trustRemove(mn){
  const r=await api('POST','/api/trust/remove',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('tm-msg','ok','#'+mn+' removed from trusted tier.');await loadStatus();}
  else setMsg('tm-msg','err',r.error||'Failed.');
}
function renderTrustedMembers(list){
  document.getElementById('tm-count').textContent=list?'('+list.length+')':'';
  const w=document.getElementById('tm-table');
  if(!list||!list.length){w.innerHTML='<div class="empty">No trusted members</div>';return;}
  let h='<table><thead><tr><th>Member #</th><th></th></tr></thead><tbody>';
  for(const n of list)h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+n+')">'+dispMn(n)+'</td><td style="text-align:right"><button class="btn btn-danger btn-sm" onclick="trustRemove('+n+')">Remove</button></td></tr>';
  w.innerHTML=h+'</tbody></table>';
}

/* ── Offense Tier Editor ── */
let _tierRowCount=0;
let _tiersDirty=false;
function renderTierEditor(tiers){
  _tierRowCount=0;
  const container=document.getElementById('tier-rows');
  container.innerHTML='';
  for(const t of tiers)addTierRow(t.at,t.action,t.message,t.within_minutes);
  _tiersDirty=false;
}
function addTierRow(at,action,message,withinMinutes){
  setSubtabDirty('enforcement',true);
  const id=++_tierRowCount;
  const div=document.createElement('div');div.className='tier-row';div.id='tier-row-'+id;
  div.innerHTML='<span style="color:#777;font-size:.68em;letter-spacing:1px;text-transform:uppercase">At offense</span><input type="number" min="1" max="99" step="1" value="'+(at||1)+'" id="tier-at-'+id+'" style="width:70px;background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.88em;outline:none;text-align:right"><select id="tier-action-'+id+'" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.88em;outline:none;cursor:pointer"><option value="kick"'+(action==='kick'?' selected':'')+'>kick</option><option value="detain"'+(action==='detain'?' selected':'')+'>detain</option><option value="ban"'+(action==='ban'?' selected':'')+'>ban</option></select><input type="text" id="tier-msg-'+id+'" value="'+esc(message||'')+'" placeholder="Custom message (optional)" style="flex:2;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none"><input type="number" min="1" max="10080" step="1" value="'+(withinMinutes||'')+'" id="tier-within-'+id+'" placeholder="Within min" title="Only fire if re-offense within N minutes (blank=always)" style="width:90px;background:#212121;border:1px solid #3a2000;color:#ffcc00;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none"><button class="btn btn-danger btn-sm" onclick="_tiersDirty=true;document.getElementById(\\'tier-row-'+id+'\\').remove()">&#x2715;</button>';
  document.getElementById('tier-rows').appendChild(div);
}
async function saveTiers(){
  const rows=document.querySelectorAll('[id^=tier-row-]');
  const tiers=[];
  for(const row of rows){
    const id=row.id.replace('tier-row-','');
    const at=parseInt(document.getElementById('tier-at-'+id).value,10);
    const action=document.getElementById('tier-action-'+id).value;
    const msg=document.getElementById('tier-msg-'+id)?.value?.trim()||undefined;
    const withinEl=document.getElementById('tier-within-'+id);
    const within=withinEl&&withinEl.value?parseInt(withinEl.value,10):undefined;
    if(!isNaN(at)&&at>=1)tiers.push({at,action,message:msg,...(within&&within>0?{within_minutes:within}:{})});
  }
  tiers.sort((a,b)=>a.at-b.at);
  // D4: Validate for duplicate "at" thresholds in offense tiers.
  const dups=tiers.filter((t,i)=>i>0&&tiers[i-1].at===t.at).map(t=>t.at);
  if(dups.length){setMsg('tier-msg','err','Duplicate tier threshold(s): at='+dups.join(', ')+'. Each tier must have a unique offense count.');return;}
  const r=await api('POST','/api/config/offense_tiers',{offense_tiers:tiers});if(!r)return;
  if(r.ok){setMsg('tier-msg','ok','Tiers saved.');setSubtabDirty('enforcement',false);_tiersDirty=false;}
  else setMsg('tier-msg','err',r.error||'Failed.');
}

/* ── Recurring Announcements Editor ── */
let _annRowCount=0;
let _annsDirty=false;
function renderAnnouncementsEditor(anns){
  _annRowCount=0;
  const container=document.getElementById('ann-rows');
  container.innerHTML='';
  for(const a of anns)addAnnouncementRow(a.text,a.interval_minutes,a.enabled);
  _annsDirty=false;
}
function addAnnouncementRow(text,interval,enabled){
  setSubtabDirty('room',true);
  const id=++_annRowCount;
  const div=document.createElement('div');div.className='editor-row';div.id='ann-row-'+id;
  div.innerHTML='<textarea rows="2" id="ann-text-'+id+'" placeholder="Announcement text…">'+esc(text||'')+'</textarea><input type="number" min="1" max="1440" step="1" value="'+(interval||15)+'" id="ann-interval-'+id+'" title="Interval in minutes"><span style="color:#777;font-size:.68em;white-space:nowrap">min</span><input type="checkbox" id="ann-enabled-'+id+'" title="Enabled"'+(enabled!==false?' checked':'')+'><button class="btn btn-danger btn-sm" style="flex-shrink:0" onclick="_annsDirty=true;document.getElementById(\\'ann-row-'+id+'\\').remove()">&#x2715;</button>';
  document.getElementById('ann-rows').appendChild(div);
}
async function saveAnnouncements(){
  const rows=document.querySelectorAll('[id^=ann-row-]');
  const announcements=[];
  for(const row of rows){
    const id=row.id.replace('ann-row-','');
    const text=document.getElementById('ann-text-'+id).value.trim();
    const interval=parseFloat(document.getElementById('ann-interval-'+id).value);
    const enabled=document.getElementById('ann-enabled-'+id).checked;
    if(text&&interval>0)announcements.push({text,interval_minutes:interval,enabled});
  }
  const r=await api('POST','/api/config/announcements',{announcements});if(!r)return;
  if(r.ok){setMsg('ann-sched-msg','ok','Announcements saved.');setSubtabDirty('room',false);_annsDirty=false;}
  else setMsg('ann-sched-msg','err',r.error||'Failed.');
}

/* ── Chat Filter Editor ── */
let _filterRowCount=0;
let _filtersDirty=false;
function renderFiltersEditor(filters){
  _filterRowCount=0;
  const container=document.getElementById('filter-rows');
  container.innerHTML='';
  for(const f of filters)addFilterRow(f.pattern,f.action,f.reason);
  _filtersDirty=false;
}
function addFilterRow(pattern,action,reason){
  setSubtabDirty('enforcement',true);
  const id=++_filterRowCount;
  const div=document.createElement('div');div.className='editor-row';div.id='filter-row-'+id;
  div.innerHTML='<input type="text" id="filter-pat-'+id+'" value="'+esc(pattern||'')+'" placeholder="Regex or phrase (case-insensitive)" style="flex:2"><select id="filter-action-'+id+'" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none;cursor:pointer;min-width:70px"><option value="warn"'+(action==='warn'?' selected':'')+'>warn</option><option value="kick"'+(action==='kick'?' selected':'')+'>kick</option><option value="ban"'+(action==='ban'?' selected':'')+'>ban</option></select><input type="text" id="filter-reason-'+id+'" value="'+esc(reason||'')+'" placeholder="Reason (optional)" style="flex:1"><button class="btn btn-danger btn-sm" style="flex-shrink:0" onclick="_filtersDirty=true;document.getElementById(\\'filter-row-'+id+'\\').remove()">&#x2715;</button>';
  document.getElementById('filter-rows').appendChild(div);
}
async function saveChatFilters(){
  const rows=document.querySelectorAll('[id^=filter-row-]');
  const chat_filters=[];
  const badPatterns=[];
  for(const row of rows){
    const id=row.id.replace('filter-row-','');
    const pattern=document.getElementById('filter-pat-'+id).value.trim();
    const action=document.getElementById('filter-action-'+id).value;
    const reason=document.getElementById('filter-reason-'+id).value.trim();
    if(pattern){
      // D4: Validate regex syntax before saving.
      try{new RegExp(pattern);}catch(e){badPatterns.push(pattern);}
      chat_filters.push({pattern,action,reason:reason||undefined});
    }
  }
  if(badPatterns.length>0){
    setMsg('filter-msg','err','Invalid regex pattern(s): '+badPatterns.map(function(p){return '"'+p+'"';}).join(', ')+'. Fix before saving.');
    return;
  }
  const r=await api('POST','/api/config/chat_filters',{chat_filters});if(!r)return;
  if(r.ok){setMsg('filter-msg','ok','Chat filters saved.');setSubtabDirty('enforcement',false);_filtersDirty=false;}
  else setMsg('filter-msg','err',r.error||'Failed.');
}

/* ── Cell Zones ── */
let _cellZones=[];
let _cellZonesEditorDirty=false;
let _cellAssignments={};
let _vopCellOccupants={};
let _vopDbCells=[];
async function loadVopCellInmates(){
  const r=await api('GET','/api/vop/cell-inmates');
  if(r&&r.occupants)_vopCellOccupants=r.occupants;
  if(r&&r.cells)_vopDbCells=r.cells;
  _drawVopDbCellsTable();
  _drawCellZonesTable();
}
function _drawVopDbCellsTable(){
  const tbody=document.getElementById('vop-db-cells-body');
  if(!tbody)return;
  tbody.innerHTML='';
  if(!_vopDbCells||!_vopDbCells.length){
    tbody.innerHTML='<tr><td colspan="4" style="color:#555;padding:10px 8px;font-size:.78em">No cells found in VOP database.</td></tr>';
    return;
  }
  for(const cell of _vopDbCells){
    const inmates=_vopCellOccupants[cell.cell_number]||[];
    const inmateHtml=inmates.length
      ?inmates.map(function(inm){
          var label=esc(inm.name);
          if(inm.barcode)label+=' <span style="color:#888">#'+esc(inm.barcode)+'</span>';
          if(inm.threat_level&&inm.threat_level!=='none'&&inm.threat_level!=='')label+=' <span style="color:#e07060;font-size:.78em">['+esc(inm.threat_level)+']</span>';
          return '<span style="color:#ff9944">'+label+'</span>';
        }).join('<br>')
      :'<span style="color:#555">—</span>';
    const occColor=cell.occupied>=cell.capacity?'#f66':'#ccc';
    const tr=document.createElement('tr');
    tr.style.borderBottom='1px solid #1a0f00';
    tr.innerHTML=
      '<td style="padding:6px 8px;color:var(--accent);font-weight:600">'+esc(cell.cell_number)+'</td>'+
      '<td style="padding:6px 8px;color:#aaa">'+esc(cell.block||'—')+'</td>'+
      '<td style="padding:6px 8px;text-align:center;color:'+occColor+'">'+cell.occupied+' / '+cell.capacity+'</td>'+
      '<td style="padding:6px 8px">'+inmateHtml+'</td>';
    tbody.appendChild(tr);
  }
}
function renderCellZones(zones,assignments){
  _cellZones=zones.map(z=>Object.assign({},z));
  _cellAssignments=assignments||{};
  _cellZonesEditorDirty=false;
  _drawCellZonesTable();
}
function _drawCellZonesTable(){
  const tbody=document.getElementById('cell-zones-body');
  if(!tbody)return;
  tbody.innerHTML='';
  if(!_cellZones.length){
    tbody.innerHTML='<tr id="cell-zones-empty"><td colspan="9" style="color:#555;padding:10px 8px;font-size:.78em">No cell zones defined.</td></tr>';
    return;
  }
  // Build inmate lookup keyed by lowercased cell_number AND block name, so zones can match either.
  // _vopDbCells provides the block name for each cell_number.
  const byKey={};
  function _addToKey(k,entry){var lk=(k||'').trim().toLowerCase();if(!lk)return;if(!byKey[lk])byKey[lk]=[];byKey[lk].push(entry);}
  // Config-based assignments (memberNumber -> cellId)
  for(const [mn,cellId] of Object.entries(_cellAssignments)){
    const char=_rosterChars.find(c=>String(c.memberNumber)===String(mn));
    const entry={label:char?(char.name||('#'+mn)):('#'+mn),source:'config'};
    _addToKey(String(cellId),entry);
  }
  // VOP DB occupants: index by cell_number AND by the matching block name
  for(const [cellNumber,inmates] of Object.entries(_vopCellOccupants)){
    // Find block name for this cell_number from the cells list
    const vopCell=_vopDbCells.find(function(c){return c.cell_number===cellNumber;});
    for(const inm of inmates){
      const label=inm.name+(inm.barcode?(' #'+inm.barcode):'')+(inm.threat_level&&inm.threat_level!=='none'&&inm.threat_level!==''?' ['+inm.threat_level+']':'');
      const entry={label,source:'vop'};
      _addToKey(cellNumber,entry);
      if(vopCell&&vopCell.block)_addToKey(vopCell.block,entry);
    }
  }
  _cellZones.forEach((z,i)=>{
    const cellKey=((z.id||z.name||'').trim().toLowerCase());
    const entries=(byKey[cellKey]||[]);
    // Deduplicate by label
    const seen=new Set();
    const unique=entries.filter(e=>{if(seen.has(e.label))return false;seen.add(e.label);return true;});
    const inmateHtml=unique.length
      ?unique.map(e=>'<span style="color:'+(e.source==='vop'?'#ff9944':'#ffcc44')+'">'+esc(e.label)+'</span>').join(', ')
      :'<span style="color:#555">—</span>';
    // "In cell?" — check if any config-assigned member is within zone bounds
    const zoneId=z.id||z.name||'';
    const assignedMns=Object.entries(_cellAssignments).filter(function(e){return String(e[1])===zoneId||String(e[1]).toLowerCase()===zoneId.toLowerCase();}).map(function(e){return parseInt(e[0],10);});
    let inCellHtml='<span style="color:#555">—</span>';
    if(assignedMns.length){
      const zx=Number(z.x),zy=Number(z.y),zw=Number(z.width||1),zh=Number(z.height||1);
      const anyInside=assignedMns.some(function(mn){const ch=_rosterChars.find(function(c){return String(c.memberNumber)===String(mn);});if(!ch||ch.mapX==null||ch.mapY==null)return false;const cx=Number(ch.mapX),cy=Number(ch.mapY);return cx>=zx&&cx<zx+zw&&cy>=zy&&cy<zy+zh;});
      inCellHtml=anyInside?'<span title="Assigned inmate is in zone" style="color:#22dd66;font-size:1.1em">&#x25CF;</span>':'<span title="Assigned inmate not in zone" style="color:#555;font-size:1.1em">&#x25CF;</span>';
    }
    // Assign controls
    const hasAssignment=assignedMns.length>0;
    const assignHtml='<input id="ca-input-'+i+'" type="number" placeholder="#MN" min="1" step="1" style="width:70px;background:#1a0a00;border:1px solid #3a2000;color:#ddd8d0;padding:2px 6px;font-size:.75em;font-family:inherit;outline:none;margin-right:4px">'+
      '<button class="btn btn-sm" style="padding:2px 8px;font-size:.7em;margin-right:4px" onclick="cellAssignRow('+i+')">Assign</button>'+
      (hasAssignment?'<button class="btn btn-sm" style="padding:2px 8px;font-size:.7em;border-color:#600;color:#f66" onclick="cellUnassignRow('+i+')">Unassign</button>':'');
    const tr=document.createElement('tr');
    tr.style.borderBottom='1px solid #1a0f00';
    tr.innerHTML=
      '<td style="padding:6px 8px;color:var(--accent)">'+(z.name||z.id)+'</td>'+
      '<td style="padding:6px 8px;text-align:center;color:#ccc">'+z.x+'</td>'+
      '<td style="padding:6px 8px;text-align:center;color:#ccc">'+z.y+'</td>'+
      '<td style="padding:6px 8px;text-align:center;color:#ccc">'+(z.width||1)+'</td>'+
      '<td style="padding:6px 8px;text-align:center;color:#ccc">'+(z.height||1)+'</td>'+
      '<td style="padding:6px 8px">'+inmateHtml+'</td>'+
      '<td style="padding:6px 8px;text-align:center">'+inCellHtml+'</td>'+
      '<td style="padding:6px 8px;white-space:nowrap">'+assignHtml+'</td>'+
      '<td style="padding:6px 8px;text-align:center"><button class="btn btn-sm" style="padding:3px 10px;font-size:.7em;margin-right:4px" onclick="cellZoneEdit('+i+')">Edit</button><button class="btn btn-sm" style="border-color:#600;color:#f66;padding:3px 10px;font-size:.7em" onclick="cellZoneRemove('+i+')">Remove</button></td>';
    tbody.appendChild(tr);
  });
}
function cellZoneRemove(i){
  _cellZonesEditorDirty=true;
  if(_cellZonesEditIdx===i)cellZoneCancelEdit();
  else if(_cellZonesEditIdx>i)_cellZonesEditIdx--;
  _cellZones.splice(i,1);
  _drawCellZonesTable();
}
let _cellZonesEditIdx=-1;
function _doorTilesToStr(tiles){if(!tiles||!tiles.length)return'';return tiles.map(t=>t.x+','+t.y).join(' ');}
function _parseDoorTiles(str){if(!str||!str.trim())return[];return str.trim().split(/\s+/).map(function(p){var parts=p.split(',');var x=parseInt(parts[0],10),y=parseInt(parts[1],10);return isNaN(x)||isNaN(y)?null:{x,y};}).filter(Boolean);}
function cellZoneEdit(i){
  const z=_cellZones[i];
  if(!z)return;
  _cellZonesEditIdx=i;
  document.getElementById('cell-add-name').value=z.name||z.id||'';
  document.getElementById('cell-add-x').value=String(z.x??0);
  document.getElementById('cell-add-y').value=String(z.y??0);
  document.getElementById('cell-add-width').value=String(z.width??1);
  document.getElementById('cell-add-height').value=String(z.height??1);
  document.getElementById('cell-add-door-tiles').value=_doorTilesToStr(z.door_tiles);
  const title=document.getElementById('cell-zone-form-title');
  if(title)title.textContent='Edit Cell Zone — '+(z.name||z.id);
  const addBtn=document.getElementById('cell-zone-add-btn');
  if(addBtn){addBtn.textContent='✓ Update';addBtn.classList.remove('btn-primary');addBtn.style.borderColor='#2a7a2a';addBtn.style.color='#6f6';}
  const cancelBtn=document.getElementById('cell-zone-cancel-btn');
  if(cancelBtn)cancelBtn.style.display='';
  document.getElementById('cell-add-name').focus();
  setMsg('cell-add-msg','info','Editing — change values then click Update.');
}
function cellZoneCancelEdit(){
  _cellZonesEditIdx=-1;
  document.getElementById('cell-add-name').value='';
  document.getElementById('cell-add-x').value='0';
  document.getElementById('cell-add-y').value='0';
  document.getElementById('cell-add-width').value='1';
  document.getElementById('cell-add-height').value='1';
  document.getElementById('cell-add-door-tiles').value='';
  const title=document.getElementById('cell-zone-form-title');
  if(title)title.textContent='Add Cell Zone';
  const addBtn=document.getElementById('cell-zone-add-btn');
  if(addBtn){addBtn.textContent='+ Add';addBtn.classList.add('btn-primary');addBtn.style.borderColor='';addBtn.style.color='';}
  const cancelBtn=document.getElementById('cell-zone-cancel-btn');
  if(cancelBtn)cancelBtn.style.display='none';
  setMsg('cell-add-msg','','');
}
async function cellAssignRow(i){
  const z=_cellZones[i];if(!z)return;
  const cellId=z.id||z.name||'';
  const el=document.getElementById('ca-input-'+i);
  const mn=parseInt(el?el.value:'',10);
  if(!mn||mn<1){alert('Enter a valid member number.');return;}
  const r=await api('POST','/api/config/cell_assign',{cellId,memberNumber:mn});
  if(r&&r.ok){if(el)el.value='';await loadStatus();}
  else alert((r&&r.error)||'Assignment failed.');
}
async function cellUnassignRow(i){
  const z=_cellZones[i];if(!z)return;
  const cellId=z.id||z.name||'';
  const r=await api('POST','/api/config/cell_assign',{cellId,memberNumber:null});
  if(r&&r.ok)await loadStatus();
  else alert((r&&r.error)||'Unassign failed.');
}
function cellZoneAdd(){
  const name=document.getElementById('cell-add-name').value.trim();
  const x=parseInt(document.getElementById('cell-add-x').value,10);
  const y=parseInt(document.getElementById('cell-add-y').value,10);
  const width=parseInt(document.getElementById('cell-add-width').value,10)||1;
  const height=parseInt(document.getElementById('cell-add-height').value,10)||1;
  const door_tiles=_parseDoorTiles(document.getElementById('cell-add-door-tiles')?.value||'');
  if(!name){setMsg('cell-add-msg','err','Name is required.');return;}
  if(isNaN(x)||isNaN(y)){setMsg('cell-add-msg','err','X and Y must be numbers.');return;}
  const id=name.toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9\-_]/g,'');
  if(_cellZonesEditIdx>=0){
    // Update existing zone
    const updated=Object.assign({},_cellZones[_cellZonesEditIdx],{id,name,x,y,width,height});
    if(door_tiles.length)updated.door_tiles=door_tiles;else delete updated.door_tiles;
    _cellZones[_cellZonesEditIdx]=updated;
    _cellZonesEditorDirty=true;
    _drawCellZonesTable();
    cellZoneCancelEdit();
    setMsg('cell-add-msg','ok','Updated. Click Save Cell Zones to persist.');
    return;
  }
  if(_cellZones.some(z=>z.id===id)){setMsg('cell-add-msg','err','A zone with that name/id already exists.');return;}
  const newZone={id,name,x,y,width,height};
  if(door_tiles.length)newZone.door_tiles=door_tiles;
  _cellZones.push(newZone);
  _cellZonesEditorDirty=true;
  _drawCellZonesTable();
  document.getElementById('cell-add-name').value='';
  document.getElementById('cell-add-x').value='0';
  document.getElementById('cell-add-y').value='0';
  document.getElementById('cell-add-width').value='1';
  document.getElementById('cell-add-height').value='1';
  document.getElementById('cell-add-door-tiles').value='';
  setMsg('cell-add-msg','ok','Added. Click Save Cell Zones to persist.');
}
function setCellZonesDirty(){_cellZonesEditorDirty=true;setSubtabDirty('cells',true);}
async function saveCellZones(){
  const enabled=document.getElementById('cell-rejoin-enabled')?.checked||false;
  const secs=enabled?Math.max(1,parseInt(document.getElementById('cell-rejoin-secs')?.value||'10',10)||10):0;
  const cell_door_lock_enabled=document.getElementById('cell-door-lock-enabled')?.checked||false;
  const cell_return_minutes=parseInt(document.getElementById('cell-return-minutes')?.value||'2',10)||0;
  const r=await api('POST','/api/config/cell_zones',{cell_zones:_cellZones,cell_join_relocate_seconds:secs,cell_door_lock_enabled,cell_return_minutes});if(!r)return;
  if(r.ok){setMsg('cell-zones-msg','ok','Cell zones saved.');setSubtabDirty('cells',false);_cellZonesEditorDirty=false;}
  else setMsg('cell-zones-msg','err',r.error||'Failed.');
}
function cellRejoinToggle(){
  const enabled=document.getElementById('cell-rejoin-enabled')?.checked||false;
  const row=document.getElementById('cell-rejoin-delay-row');
  if(row)row.style.display=enabled?'flex':'none';
}

/* ── VOP rooms sync ── */
let _vopRooms=[];
async function loadVopRooms(){
  const r=await api('GET','/api/vop/rooms');
  if(!r||!r.rooms){return;}
  _vopRooms=r.rooms||[];
  const sel=document.getElementById('cell-vop-select');
  if(!sel)return;
  sel.innerHTML='<option value="">— choose a VOP cell —</option>';
  _vopRooms.forEach(room=>{
    const opt=document.createElement('option');
    opt.value=String(room.id);
    const label=room.block?room.name+' ('+room.block+')':room.name;
    opt.textContent=label;
    sel.appendChild(opt);
  });
  const row=document.getElementById('cell-vop-row');
  if(row)row.style.display=_vopRooms.length?'block':'none';
}
function cellVopSelectChange(){
  const sel=document.getElementById('cell-vop-select');
  if(!sel||!sel.value)return;
  const room=_vopRooms.find(r=>String(r.id)===sel.value);
  if(!room)return;
  const nameInput=document.getElementById('cell-add-name');
  if(nameInput)nameInput.value=room.name;
}

/* ── Global Player Search ── */
function globalSearch(q){
  q=q.toLowerCase().trim();
  const tables=['roster-wrap','al-table','bl-table','tm-table','evt-table','note-table'];
  for(const id of tables){
    const rows=document.querySelectorAll('#'+id+' table tbody tr');
    rows.forEach(tr=>{tr.style.display=(!q||tr.textContent.toLowerCase().includes(q))?'':'none';});
  }
  const rs=document.getElementById('roster-search');if(rs){rs.value=q;filterRoster();}
}
function globalSearchClear(){
  const el=document.getElementById('global-search');if(el)el.value='';
  globalSearch('');
}

/* ── Batch Operations ── */
function toggleAllCheckboxes(cls,checked){
  document.querySelectorAll('.'+cls).forEach(el=>el.checked=checked);
}
async function batchRemoveAllowlist(){
  const checked=[...document.querySelectorAll('.al-chk:checked')].map(el=>parseInt(el.value,10));
  if(!checked.length){setMsg('al-msg','info','Select members first.');return;}
  if(!confirm('Remove '+checked.length+' member(s) from allowlist?'))return;
  for(const mn of checked)await api('POST','/api/allowlist/remove',{memberNumber:mn});
  setMsg('al-msg','ok',checked.length+' member(s) removed.');await loadStatus();
}
async function batchUnbanBanlist(){
  const checked=[...document.querySelectorAll('.bl-chk:checked')].map(el=>parseInt(el.value,10));
  if(!checked.length){setMsg('bl-msg','info','Select members first.');return;}
  if(!confirm('Unban '+checked.length+' member(s)?'))return;
  for(const mn of checked)await api('POST','/api/banlist/remove',{memberNumber:mn});
  setMsg('bl-msg','ok',checked.length+' member(s) unbanned.');await loadStatus();
}

/* ── Player Profile Modal ── */
let _profileMn=0;
async function openPlayerModal(mn){
  _profileMn=mn;
  const p=_playersCache[mn];
  const displayName=p&&(p.nickName||p.name)?(p.nickName||p.name)+' (#'+mn+')':'PLAYER #'+mn;
  document.getElementById('profile-title').textContent=displayName;
  document.getElementById('profile-content').innerHTML='<div class="empty">Loading…</div>';
  document.getElementById('profile-note-editor').style.display='none';
  document.getElementById('profile-modal').classList.add('open');
  const r=await api('GET','/api/player/'+mn);
  if(!r){document.getElementById('profile-content').innerHTML='<div class="empty" style="color:#ff2222">Failed to load profile.</div>';return;}
  if(r.name||r.nickName){_playersCache[mn]=_playersCache[mn]||{};if(r.name)_playersCache[mn].name=r.name;if(r.nickName)_playersCache[mn].nickName=r.nickName;}
  const fmtExpiry=ts=>{const ms=ts-Date.now();if(ms<=0)return'Expired';const s=Math.max(0,Math.ceil(ms/1000));return s>=60?Math.floor(s/60)+'m '+(s%60)+'s':s+'s';};
  const fmtElapsed=ts=>{const s=Math.round((Date.now()-ts)/1000);return s>=60?Math.floor(s/60)+'m '+(s%60)+'s':s+'s';};
  let h='';
  if(r.name){
    h+='<div class="profile-row"><span class="profile-label">Name</span><strong style="color:#ff6600">'+esc(r.nickName||r.name)+'</strong>'+(r.nickName&&r.name?' <span style="color:#555;font-size:.82em">('+esc(r.name)+')</span>':'')+'</div>';
  }
  h+='<div class="profile-row"><span class="profile-label">Offenses</span><strong style="color:#ff6600;font-size:1.1em">'+r.offenseCount+'</strong></div>';
  // Reputation score indicator
  if(r.reputationScore!=null){
    const rep=r.reputationScore;
    const repCls=rep<=0?'badge-ok':rep<=30?'badge-warn':'badge-danger';
    const repLabel=rep<=0?'&#x1F7E2; Good Standing':rep<=30?'&#x1F7E1; Caution':'&#x1F534; High Risk';
    h+='<div class="profile-row"><span class="profile-label">Reputation</span><span class="badge '+repCls+'">'+repLabel+'</span> <span style="color:#555;font-size:.72em">(score: '+rep+')</span></div>';
  }
  h+='<div class="profile-row"><span class="profile-label">Banned</span>'+(r.isBanned?'<span class="badge badge-danger">&#x26D4; BANNED'+(r.banReason?' — '+esc(r.banReason):'')+' </span>':'<span class="badge badge-ok">No</span>')+'</div>';
  h+='<div class="profile-row"><span class="profile-label">Allowlisted</span>'+(r.isAllowlisted?'<span class="badge badge-ok">&#x2713; Yes</span>':'<span style="color:#555">No</span>')+'</div>';
  h+='<div class="profile-row"><span class="profile-label">Trusted Inmate</span>'+(r.isTrusted?'<span class="badge badge-silver">&#x1F3C5; Yes</span>':'<span style="color:#555">No</span>')+'</div>';
  h+='<div class="profile-row"><span class="profile-label">Temp Exempt</span>'+(r.isTempAllowlisted?'<span class="badge badge-warn">&#x23F0; '+fmtExpiry(r.tempAllowlistExpiry)+'</span>':'<span style="color:#555">No</span>')+'</div>';
  h+='<div class="profile-row"><span class="profile-label">Restrained</span>'+(r.isRestrained?'<span class="badge badge-danger">&#x1F517; '+fmtElapsed(r.restrainedAt)+' ago</span>':'<span style="color:#555">No</span>')+'</div>';
  h+='<div class="profile-row"><span class="profile-label">Note</span><span style="color:#ddd8d0">'+(r.note?esc(r.note):'<span style="color:#555">—</span>')+'</span>'+(IS_VIEWER?'':' <button class="btn btn-sm btn-primary" style="margin-left:8px;padding:2px 8px;font-size:.68em" onclick="openNoteEditor('+mn+','+JSON.stringify(esc(r.note||''))+')">&#x270F; Edit</button>')+'</div>';
  // Tags
  const existingTags=r.tags||[];
  let tagsHtml=existingTags.map(function(t){return '<span class="tag-badge'+(IS_VIEWER?'':' removable')+'" '+(IS_VIEWER?'':'onclick="removePlayerTag('+mn+',\\''+esc(t)+'\\')" title="Click to remove"')+'>'+esc(t)+'</span>';}).join('');
  if(!IS_VIEWER)tagsHtml+='<input type="text" id="profile-tag-input-'+mn+'" placeholder="+ add tag" style="background:transparent;border:none;border-bottom:1px solid #3a2000;color:#ff6600;font-size:.65em;padding:2px 4px;width:80px;outline:none;font-family:inherit" onkeydown="if(event.key===\\'Enter\\'||event.key===\\',\\'){addPlayerTag('+mn+',this.value.trim());this.value=\\'\\';event.preventDefault();}"><span style="color:#555;font-size:.62em;margin-left:4px">↵ to add</span>';
  h+='<div class="profile-row"><span class="profile-label">Tags</span><span style="display:flex;flex-wrap:wrap;align-items:center;gap:2px">'+tagsHtml+'</span></div>';
  // Offense expiry
  if(r.offenseExpiresAt){
    const expMs=r.offenseExpiresAt-Date.now();
    const expLabel=expMs<=0?'Soon':'~'+Math.ceil(expMs/86400000)+'d';
    h+='<div class="profile-row"><span class="profile-label">Offense Expiry</span><span style="color:#ffcc00;font-size:.82em">'+expLabel+' ('+new Date(r.offenseExpiresAt).toLocaleDateString()+')</span></div>';
  }
  if(IS_VOP_CONFIGURED){
    const iv=r.vopInmate;
    if(iv){
      const statusCls=iv.status==='incarcerated'?'badge-ok':(iv.status==='escaped'?'badge-danger':'badge-warn');
      const statusLabel=esc(iv.status||'In System');
      const threatBadge=iv.threat_level?'<span class="badge badge-warn" style="margin-left:4px">&#x26A0; '+esc(iv.threat_level)+'</span>':'';
      const vopLink=VOP_BASE_URL?'<a href="'+VOP_BASE_URL+'/inmate.php?id='+iv.id+'" target="_blank" rel="noopener" class="btn btn-sm" style="border-color:#8800cc;color:#bb55ff;padding:2px 8px;font-size:.68em;text-decoration:none;display:inline-flex;align-items:center">&#x26D3; View in VOP &#x2197;</a>':'';
      h+='<div class="profile-row" style="border-top:1px solid #3a2000;margin-top:8px;padding-top:8px"><span class="profile-label" style="color:#bb55ff">VOP Record</span><div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span class="badge '+statusCls+'">&#x26D3; '+statusLabel+'</span>'+threatBadge+'<span style="color:#555;font-size:.72em">Barcode: '+esc(iv.barcode)+'</span>'+vopLink+'</div></div>';
      if(iv.sentence){h+='<div class="profile-row"><span class="profile-label" style="color:#bb55ff">Sentence</span><span style="color:#ddd8d0;font-size:.82em">'+esc(iv.sentence)+'</span></div>';}
      if(iv.prior_incarcerations){h+='<div class="profile-row"><span class="profile-label" style="color:#bb55ff">Prior Incarcerations</span><span style="color:#ff6600;font-weight:700">'+iv.prior_incarcerations+'</span></div>';}
      if(iv.info){h+='<div class="profile-row"><span class="profile-label" style="color:#bb55ff">Notes</span><span style="color:#ddd8d0;font-size:.78em">'+esc(iv.info)+'</span></div>';}
    }else{
      h+='<div class="profile-row" style="border-top:1px solid #3a2000;margin-top:8px;padding-top:8px"><span class="profile-label" style="color:#bb55ff">VOP Record</span><span style="color:#555">Not in VOP system</span>'+(IS_VIEWER?'':' <button class="btn btn-sm" style="border-color:#8800cc;color:#bb55ff;margin-left:8px;padding:2px 8px;font-size:.68em" onclick="addToVop('+mn+')">&#x26D3; Add to VOP</button>')+'</div>';
    }
  }
  if(!IS_VIEWER){
    h+='<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:10px;padding-top:8px;border-top:1px solid #3a2000">';
    if(!r.isAllowlisted) h+='<button class="btn btn-primary btn-sm" onclick="allowlistAddNum('+mn+')">&#x2713; Allowlist</button>';
    if(!r.isBanned)      h+='<button class="btn btn-danger btn-sm" onclick="banlistAddNum('+mn+')">&#x26D4; Ban</button>';
    if(r.isBanned)       h+='<button class="btn btn-primary btn-sm" onclick="banlistRemoveNum('+mn+')">&#x21A9; Unban</button>';
    if(!r.isTrusted)     h+='<button class="btn btn-primary btn-sm" onclick="trustAddNum('+mn+')">&#x1F3C5; Trust</button>';
    if(r.isTrusted)      h+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="trustRemove('+mn+')">Remove Trust</button>';
    if(r.isRestrained)   h+='<button class="btn btn-primary btn-sm" onclick="pardonPlayer('+mn+')">&#x1F513; Unrestrain</button>';
    h+='<button class="btn btn-sm btn-primary" onclick="openWhisperEditor('+mn+')" style="border-color:#3399ff;color:#3399ff">&#x2709; Whisper</button>';
    h+='</div>';
    if(_cellZones&&_cellZones.length){
      const currentAssign=Object.entries(_cellAssignments||{}).find(function(e){return String(e[1])===String(mn)||String(e[0])===String(mn);});
      const assignedCell=Object.entries(_cellAssignments||{}).find(function(e){return String(e[0])===String(mn);})?.[1]||'';
      h+='<div style="margin-top:6px;display:flex;gap:6px;align-items:center;flex-wrap:wrap">';
      h+='<span style="color:#777;font-size:.68em;letter-spacing:1px;text-transform:uppercase">Cell:</span>';
      h+='<select id="modal-cell-select" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:4px 8px;font-family:inherit;font-size:.78em;flex:1">';
      h+='<option value="">— unassigned —</option>';
      for(const z of _cellZones){const zid=z.id||z.name||'';h+='<option value="'+esc(zid)+'"'+(assignedCell===zid?' selected':'')+'>'+esc(z.name||z.id||'')+'</option>';}
      h+='</select>';
      h+='<button class="btn btn-sm btn-primary" onclick="cellAssignFromModal('+mn+')">&#x1F4CD; Assign</button>';
      if(assignedCell)h+='<button class="btn btn-sm" style="border-color:#600;color:#f66" onclick="cellUnassign(\\\''+esc(assignedCell)+'\\\')">&#x2715; Unassign</button>';
      h+='</div>';
    }
    h+='<div style="margin-top:8px;display:flex;gap:6px;align-items:center"><input type="text" id="dm-modal-text" placeholder="Message to relay to player\u2026" style="flex:1;background:#212121;border:1px solid #3a2000;color:#ddd8d0;padding:7px 10px;font-size:.82em;outline:none;font-family:inherit"><button class="btn btn-sm" style="border-color:#5544aa;color:#9988cc;white-space:nowrap" onclick="sendWardenDm('+mn+')">&#x1F4E8; DM</button></div>';
    h+='<div id="profile-whisper-editor" style="display:none;margin-top:8px"><textarea id="profile-whisper-text" class="outfit-input" style="min-height:52px" placeholder="Message to whisper…"></textarea><div style="display:flex;gap:8px;margin-top:6px"><button class="btn btn-primary btn-sm" onclick="sendProfileWhisper('+mn+')">&#x2709; Send Whisper</button><button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="document.getElementById(\\'profile-whisper-editor\\').style.display=\\'none\\'">Cancel</button></div><div class="msg" id="profile-whisper-msg"></div></div>';
  // Quick Note section
  const existingNote=r.note||'';
  h+='<div style="margin-top:8px;border-top:1px solid #3a2000;padding-top:8px">';
  h+='<div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:4px">&#x1F4DD; Quick Note</div>';
  h+='<div style="display:flex;gap:6px;align-items:flex-start"><textarea id="modal-note-text" class="outfit-input" style="flex:1;min-height:38px;font-size:.72em" placeholder="Warden note\u2026">'+esc(existingNote)+'</textarea><button class="btn btn-sm btn-primary" style="align-self:flex-start;white-space:nowrap" onclick="saveModalNote('+mn+')">&#x2713; Save</button></div>';
  h+='<div class="msg" id="modal-note-msg"></div>';
  h+='</div>';
  }
  if(r.recentEvents&&r.recentEvents.length){
    h+='<div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-top:8px">30-Day Trend</div>';
    h+='<canvas id="player-sparkline" width="460" height="60" style="width:100%;max-width:460px;border:1px solid #3a2000;background:#0d0d0d;margin-bottom:6px"></canvas>';
    h+='<div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-top:2px">Recent Events</div>';
    h+='<div style="max-height:200px;overflow-y:auto">';
    for(const e of [...r.recentEvents].reverse()){
      const ts=new Date(e.timestamp).toLocaleString();
      h+='<div style="font-size:.72em;border-bottom:1px solid #212121;padding:4px 0"><span style="color:#555">'+ts+'</span> — '+labelAction(e.action)+(e.reason?' <span style="color:#555">('+esc(e.reason)+')</span>':'')+'</div>';
    }
    h+='</div>';
    h+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777;margin-top:6px" onclick="loadMoreProfileHistory('+mn+','+r.recentEvents[0].timestamp+')">&#x2B06; Load older history</button>';
    h+='<div id="profile-history-more"></div>';
  }else{
    h+='<div style="margin-top:8px;border-top:1px solid #3a2000;padding-top:8px"><div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:6px">Event History</div>';
    h+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="loadPlayerHistory('+mn+')">&#x1F4CB; Load History</button>';
    h+='<div id="profile-history-more"></div></div>';
  }
  document.getElementById('profile-content').innerHTML=h;
  // Draw player sparkline after DOM is updated
  if(r.recentEvents&&r.recentEvents.length){
    requestAnimationFrame(function(){drawPlayerSparkline(r.recentEvents,document.getElementById('player-sparkline'));});
  }
}
async function loadPlayerHistory(mn){
  const r=await api('GET','/api/player/'+mn+'/history?limit=20');
  const el=document.getElementById('profile-history-more');
  if(!r||!r.events||!r.events.length){if(el)el.innerHTML='<div class="empty">No events.</div>';return;}
  let h='<div style="max-height:240px;overflow-y:auto;margin-top:6px">';
  for(const e of [...r.events].reverse()){
    const ts=new Date(e.timestamp).toLocaleString();
    h+='<div style="font-size:.72em;border-bottom:1px solid #212121;padding:4px 0"><span style="color:#555">'+ts+'</span> — '+labelAction(e.action)+(e.reason?' <span style="color:#555">('+esc(e.reason)+')</span>':'')+'</div>';
  }
  h+='</div>';
  if(r.hasMore)h+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777;margin-top:4px" onclick="loadMoreProfileHistory('+mn+','+r.nextBefore+')">&#x2B06; Load more</button>';
  if(el)el.innerHTML=h;
}
async function loadMoreProfileHistory(mn,before){  const r=await api('GET','/api/player/'+mn+'/history?before='+before+'&limit=50');
  const el=document.getElementById('profile-history-more');
  if(!r||!r.events||!r.events.length){if(el)el.innerHTML='<div class="empty">No older events.</div>';return;}
  let h='<div style="max-height:300px;overflow-y:auto">';
  for(const e of [...r.events].reverse()){
    const ts=new Date(e.timestamp).toLocaleString();
    h+='<div style="font-size:.72em;border-bottom:1px solid #212121;padding:4px 0"><span style="color:#555">'+ts+'</span> — '+labelAction(e.action)+(e.reason?' <span style="color:#555">('+esc(e.reason)+')</span>':'')+'</div>';
  }
  h+='</div>';
  if(r.hasMore) h+='<button class="btn btn-sm" style="border-color:#3a2000;color:#777;margin-top:6px" onclick="loadMoreProfileHistory('+mn+','+r.nextBefore+')">&#x2B06; Load more</button>';
  if(el)el.innerHTML=h;
}
function openNoteEditor(mn,currentNote){
  _profileMn=mn;
  document.getElementById('profile-note-text').value=currentNote||'';
  document.getElementById('profile-note-editor').style.display='block';
  document.getElementById('profile-note-msg').textContent='';
}
async function saveProfileNote(){
  const note=document.getElementById('profile-note-text').value;
  const r=await api('POST','/api/player/'+_profileMn+'/note',{note});if(!r)return;
  if(r.ok){setMsg('profile-note-msg','ok','Note saved.');document.getElementById('profile-note-editor').style.display='none';openPlayerModal(_profileMn);}
  else setMsg('profile-note-msg','err',r.error||'Failed.');
}
async function saveModalNote(mn){
  const text=document.getElementById('modal-note-text')?.value||'';
  const r=await api('POST','/api/player/'+mn+'/note',{note:text});if(!r)return;
  if(r.ok)setMsg('modal-note-msg','ok','Note saved.');
  else setMsg('modal-note-msg','err',r.error||'Failed.');
}
function closePlayerModal(evt){
  if(evt&&evt.target&&evt.target.id!=='profile-modal')return;
  document.getElementById('profile-modal').classList.remove('open');
}
document.addEventListener('keydown',e=>{if(e.key==='Escape'){closePlayerModal({target:document.getElementById('profile-modal')});closeQaDraw();}});

/* ── Pardon (Unrestrain) ── */
async function pardonPlayer(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  if(!confirm('Unrestrain member #'+mn+'?'))return;
  const r=await api('POST','/api/player/'+mn+'/pardon',{});if(!r)return;
  if(r.ok){setMsg('profile-note-msg','ok','Unrestrain command sent.');setTimeout(()=>openPlayerModal(mn),1500);}
  else setMsg('profile-note-msg','err',r.error||'Failed.');
}
async function detainPlayer(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  if(!confirm('Detain member #'+mn+'?'))return;
  const r=await api('POST','/api/player/'+mn+'/restrain',{});if(!r)return;
  if(r.ok){setMsg('profile-note-msg','ok','Detain command sent.');setTimeout(loadStatus,1200);}
  else setMsg('profile-note-msg','err','Failed to detain: '+(r.error||'Unknown error'));
}
async function kickPlayer(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  if(!confirm('Kick member #'+mn+' from the room?'))return;
  const r=await api('POST','/api/player/'+mn+'/kick',{});if(!r)return;
  if(r.ok){setTimeout(loadStatus,1200);}
  else alert('Failed to kick: '+(r.error||'Unknown error'));
}
async function warnPlayer(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  const reason=prompt('Warn member #'+mn+' — reason (optional):','');
  if(reason===null)return; // cancelled
  const r=await api('POST','/api/player/'+mn+'/warn',{reason:reason||'Admin panel warning'});if(!r)return;
  if(!r.ok)alert('Failed to warn: '+(r.error||'Unknown error'));
}
async function quickTempAllowlist(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  if(!confirm('Add member #'+mn+' to temp allowlist for 30 minutes?'))return;
  const r=await api('POST','/api/allowlist/temp',{memberNumber:mn,minutes:30});if(!r)return;
  if(r.ok){setTimeout(loadStatus,1200);}
  else alert('Failed: '+(r.error||'Unknown error'));
}

/* ── Whisper from Profile Modal ── */
function openWhisperEditor(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  const ed=document.getElementById('profile-whisper-editor');
  if(ed){ed.style.display=ed.style.display==='none'?'block':'none';}
}
async function sendProfileWhisper(mn){
  if(IS_VIEWER){setMsg('profile-whisper-msg','err','Read-only access.');return;}
  const text=document.getElementById('profile-whisper-text')?.value?.trim();
  if(!text){setMsg('profile-whisper-msg','err','Enter a message.');return;}
  const r=await api('POST','/api/player/'+mn+'/whisper',{text});if(!r)return;
  if(r.ok){setMsg('profile-whisper-msg','ok','Whisper sent.');document.getElementById('profile-whisper-text').value='';document.getElementById('profile-whisper-editor').style.display='none';}
  else setMsg('profile-whisper-msg','err',r.error||'Failed.');
}

/* ── VOP Integration ── */
async function vopRosterBtn(mn,btn){
  if(!IS_VOP_CONFIGURED)return;
  const name=(_playersCache[mn]&&(_playersCache[mn].nickName||_playersCache[mn].name))||'';
  if(btn){btn.disabled=true;btn.textContent='…';}
  try{
    const r=await api('GET','/api/vop/inmate/'+mn);
    if(!r){if(btn){btn.disabled=false;btn.innerHTML='&#x26D3; VOP';}alert('VOP lookup failed.');return;}
    if(r.found&&r.inmate){
      if(btn){btn.disabled=false;btn.style.borderColor='#22dd66';btn.style.color='#22dd66';btn.innerHTML='&#x26D3; View';}
      if(VOP_BASE_URL)window.open(VOP_BASE_URL+'/inmate.php?id='+r.inmate.id,'_blank','noopener');
    }else{
      if(btn){btn.disabled=false;btn.innerHTML='&#x26D3; VOP';}
      if(!confirm('Player #'+mn+(name?' ('+name+')':'')+' is not in VOP.\\nAdd them now?'))return;
      await addToVopInternal(mn,name,btn);
    }
  }catch(e){if(btn){btn.disabled=false;btn.innerHTML='&#x26D3; VOP';}alert('VOP error: '+e);}
}
async function addToVop(mn){
  if(IS_VIEWER){alert('Read-only access.');return;}
  if(!IS_VOP_CONFIGURED){alert('VOP is not configured.');return;}
  const name=(_playersCache[mn]&&(_playersCache[mn].nickName||_playersCache[mn].name))||'';
  if(!confirm('Add player #'+mn+(name?' ('+name+')':'')+' to VOP?'))return;
  await addToVopInternal(mn,name,null);
}
async function addToVopInternal(mn,name,btn){
  const r2=await api('POST','/api/vop/intake',{bcId:mn,playerName:name||''});
  if(!r2||!r2.ok){
    const msg=(r2&&r2.error)||'Failed to add to VOP.';
    if(btn){btn.disabled=false;btn.innerHTML='&#x26D3; VOP';}
    alert(msg);return;
  }
  if(btn){btn.style.borderColor='#22dd66';btn.style.color='#22dd66';btn.innerHTML='&#x26D3; View';}
  const opened=VOP_BASE_URL&&r2.inmateId?window.open(VOP_BASE_URL+'/inmate.php?id='+r2.inmateId,'_blank','noopener'):null;
  if(!opened)alert((r2.created?'Added to VOP!':'Already in VOP.')+(r2.barcode?' Barcode: '+r2.barcode:''));
  if(_profileMn===mn)openPlayerModal(mn);
}

/* ── Player 30-day Sparkline ── */
function drawPlayerSparkline(events,canvas){
  if(!canvas)return;
  const W=canvas.offsetWidth||460,H=60;
  canvas.width=W;canvas.height=H;
  const ctx=canvas.getContext('2d');
  ctx.clearRect(0,0,W,H);
  const now=Date.now(),dayMs=86400000,days=30;
  const counts=new Array(days).fill(0);
  const enfActions=new Set(['kick','tie_up','auto_ban','detain','ban_add']);
  for(const e of events){
    if(!enfActions.has(e.action))continue;
    const daysAgo=Math.floor((now-e.timestamp)/dayMs);
    if(daysAgo>=0&&daysAgo<days)counts[days-1-daysAgo]++;
  }
  const max=Math.max(1,...counts);
  const bw=Math.floor(W/days)-1;
  counts.forEach((c,i)=>{
    const x=i*(bw+1);
    const h2=Math.max(2,Math.round((c/max)*(H-6)));
    const alpha=c===0?0.15:0.3+0.7*(c/max);
    ctx.fillStyle='rgba(255,102,0,'+alpha.toFixed(2)+')';
    ctx.fillRect(x,H-h2,bw,h2);
  });
  ctx.fillStyle='#555';ctx.font='8px monospace';ctx.fillText('30d enforcement',2,H-2);
}

/* ── Watch List ── */
async function loadWatchList(){
  const r=await api('GET','/api/watchlist');if(!r)return;
  const list=r.watchList||[];
  _watchSet=new Set(list.map(entry=>typeof entry==='number'?entry:entry.mn));
  document.getElementById('wl-count').textContent=list.length?'('+list.length+')':'';
  setTabBadge('players',list.length);
  const t=document.getElementById('wl-table');
  if(!list.length){t.innerHTML='<div class="empty">No members on watch list</div>';filterRoster();return;}
  const now=Date.now();
  let h='<table><thead><tr><th>Member #</th><th>Name</th><th>Reason</th><th>Added By</th><th>Expires</th><th></th></tr></thead><tbody>';
  for(const entry of list){
    var mn=typeof entry==='number'?entry:entry.mn;
    var expiresAt=typeof entry==='object'&&entry.expiresAt?entry.expiresAt:null;
    var reason=typeof entry==='object'&&entry.reason?entry.reason:'';
    var addedBy=typeof entry==='object'&&entry.addedBy?entry.addedBy:'';
    var expCol='<span style="color:#555">Permanent</span>';
    if(expiresAt){var rem=expiresAt-now;if(rem<=0){expCol='<span style="color:#e05050">Expired</span>';}else{var h2=Math.floor(rem/3600000);var m2=Math.floor((rem%3600000)/60000);expCol='<span style="color:#ffcc00">'+h2+'h '+m2+'m</span>';}}
    const p=_playersCache[mn];const n=p&&(p.nickName||p.name)||'';
    h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+mn+')">'+dispMn(mn)+'</td><td>'+esc(n)+'</td><td style="color:#aaa;font-size:.8em">'+esc(reason)+'</td><td style="color:#555;font-size:.8em">'+esc(addedBy)+'</td><td>'+expCol+'</td><td><button class="btn btn-danger btn-sm" onclick="watchlistRemoveMn('+mn+')">&#x2715; Remove</button></td></tr>';
  }
  t.innerHTML=h+'</tbody></table>';
  filterRoster();
}
async function watchlistAdd(){
  const mn=parseInt(document.getElementById('wl-input').value,10);
  if(!mn||mn<1){setMsg('wl-msg','err','Invalid member number.');return;}
  const hoursEl=document.getElementById('wl-hours');
  const reasonEl=document.getElementById('wl-reason');
  const hours=hoursEl&&hoursEl.value?parseFloat(hoursEl.value):null;
  const expiresAt=hours&&hours>0?Date.now()+hours*3600*1000:undefined;
  const reason=reasonEl&&reasonEl.value.trim()||undefined;
  const r=await api('POST','/api/watchlist/add',{memberNumber:mn,expiresAt,reason});if(!r)return;
  if(r.ok){setMsg('wl-msg','ok','#'+mn+' added to watch list'+(expiresAt?' for '+hours+'h':' (permanent)')+'.');document.getElementById('wl-input').value='';if(hoursEl)hoursEl.value='';if(reasonEl)reasonEl.value='';loadWatchList();}
  else setMsg('wl-msg','err',r.error||'Failed.');
}
async function watchlistRemove(){
  const mn=parseInt(document.getElementById('wl-input').value,10);
  if(!mn||mn<1){setMsg('wl-msg','err','Invalid member number.');return;}
  await watchlistRemoveMn(mn);
}
async function watchlistRemoveMn(mn){
  const r=await api('POST','/api/watchlist/remove',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('wl-msg','ok','#'+mn+' removed.');loadWatchList();}
  else setMsg('wl-msg','err',r.error||'Failed.');
}

/* ── Release Queue ── */
async function loadReleaseQueue(){
  const r=await api('GET','/api/release-queue');if(!r)return;
  const queue=(r.queue||[]).filter(e=>e.status==='pending');
  // Update badge count
  const badge=document.getElementById('rq-badge');
  if(badge){if(queue.length>0){badge.textContent=String(queue.length);badge.style.display='inline';}else{badge.style.display='none';}}
  const t=document.getElementById('rq-table');
  if(!queue.length){t.innerHTML='<div class="empty">No pending release requests</div>';return;}
  let h='<table><thead><tr><th>Member #</th><th>Name</th><th>Requested</th><th></th></tr></thead><tbody>';
  for(const e of queue){
    const ts=new Date(e.requestedAt).toLocaleString();
    h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+e.memberNumber+')">'+dispMn(e.memberNumber)+'</td><td>'+esc(e.name)+'</td><td style="color:#555;font-size:.78em">'+ts+'</td><td style="white-space:nowrap">';
    if(!IS_VIEWER){h+='<button class="btn btn-primary btn-sm" style="margin-right:4px" onclick="releaseApprove('+e.memberNumber+')">&#x2713; Approve</button><button class="btn btn-danger btn-sm" onclick="releaseDeny('+e.memberNumber+')">&#x2715; Deny</button>';}
    h+='</td></tr>';
  }
  t.innerHTML=h+'</tbody></table>';
}
async function releaseApprove(mn){await releaseRespond(mn,'approve');}
async function releaseDeny(mn){await releaseRespond(mn,'deny');}
async function releaseRespond(mn,action){
  const r=await api('POST','/api/release-queue/respond',{memberNumber:mn,action});if(!r)return;
  if(r.ok){setMsg('rq-msg',action==='approve'?'ok':'info','Request '+(action==='approve'?'approved':'denied')+'.');loadReleaseQueue();}
  else setMsg('rq-msg','err',r.error||'Failed.');
}

/* ── Advanced Statistics ── */
async function loadAdvancedStats(){
  const r=await api('GET','/api/stats/advanced');if(!r)return;
  // Trend chart
  const tCtx=document.getElementById('trend-chart');
  if(tCtx&&r.trend){
    const ctx=tCtx.getContext('2d');
    const W=tCtx.offsetWidth||600,H=200;
    tCtx.width=W;tCtx.height=H;
    ctx.clearRect(0,0,W,H);
    const days=r.trend;
    const maxVal=Math.max(1,...days.map(d=>d.kicks+d.ties+d.bans));
    const bw=Math.floor(W/days.length)-2;
    days.forEach((d,i)=>{
      const x=i*(bw+2);
      const totalH=Math.round(((d.kicks+d.ties+d.bans)/maxVal)*(H-20));
      const kh=Math.round((d.kicks/maxVal)*(H-20));
      const th=Math.round((d.ties/maxVal)*(H-20));
      const bh=totalH-kh-th;
      ctx.fillStyle='#ff2222';ctx.fillRect(x,H-20-kh,bw,kh);
      ctx.fillStyle='#ffcc00';ctx.fillRect(x,H-20-kh-th,bw,th);
      ctx.fillStyle='#ff6600';ctx.fillRect(x,H-20-kh-th-bh,bw,bh);
    });
    ctx.fillStyle='#555';ctx.font='9px monospace';
    ctx.fillText('kicks=red ties=yellow bans=orange',4,H-4);
  }
  // Heatmap
  const hmCtx=document.getElementById('heatmap-chart');
  if(hmCtx&&r.heatmap){
    const ctx=hmCtx.getContext('2d');
    const W=hmCtx.offsetWidth||600,H=200;
    hmCtx.width=W;hmCtx.height=H;
    ctx.clearRect(0,0,W,H);
    const days=7,hours=24;
    const cw=Math.floor(W/hours),ch=Math.floor((H-16)/days);
    const flat=r.heatmap.flat();
    const maxV=Math.max(1,...flat);
    const dayNames=['Su','Mo','Tu','We','Th','Fr','Sa'];
    for(let d=0;d<days;d++){
      ctx.fillStyle='#555';ctx.font='9px monospace';
      ctx.fillText(dayNames[d]||'',0,16+d*ch+ch/2);
      for(let h=0;h<hours;h++){
        const v=r.heatmap[d][h]||0;
        const alpha=v/maxV;
        ctx.fillStyle='rgba(255,102,0,'+alpha.toFixed(2)+')';
        ctx.fillRect(16+h*cw,16+d*ch,cw-1,ch-1);
      }
    }
    ctx.fillStyle='#555';ctx.font='9px monospace';
    [0,6,12,18,23].forEach(h=>{ctx.fillText(String(h).padStart(2,'0'),16+h*cw,12);});
  }
  // Top offenders
  const to=document.getElementById('top-offenders-table');
  if(r.topOffenders&&r.topOffenders.length){
    let h='<table><thead><tr><th>Member #</th><th>Name</th><th>Offenses</th></tr></thead><tbody>';
    for(const o of r.topOffenders)h+='<tr><td style="cursor:pointer" onclick="openPlayerModal('+o.memberNumber+')">'+dispMn(o.memberNumber)+'</td><td>'+esc(o.name)+'</td><td style="color:#ff2222;font-weight:900">'+o.count+'</td></tr>';
    to.innerHTML=h+'</tbody></table>';
  }else if(to){to.innerHTML='<div class="empty">No offense data</div>';}
  // Warden activity
  const wa=document.getElementById('warden-activity-table');
  if(r.wardenActivity&&Object.keys(r.wardenActivity).length){
    const entries=Object.entries(r.wardenActivity).sort(([,a],[,b])=>b-a).slice(0,15);
    let h='<table><thead><tr><th>Warden</th><th>Actions</th></tr></thead><tbody>';
    for(const [w,c] of entries)h+='<tr><td>'+esc(w)+'</td><td style="color:#22dd66;font-weight:900">'+c+'</td></tr>';
    wa.innerHTML=h+'</tbody></table>';
  }else if(wa){wa.innerHTML='<div class="empty">No warden activity</div>';}
}

/* ── Warden Shifts ── */
async function loadShiftStats(){
  const r=await api('GET','/api/stats/shifts');if(!r)return;
  const t=document.getElementById('shifts-table');
  const shifts=r.shifts||{};
  const entries=Object.entries(shifts).sort(([,a],[,b])=>b.actions-a.actions);
  if(!entries.length){t.innerHTML='<div class="empty">No shift data</div>';return;}
  let h='<table><thead><tr><th>Warden</th><th>Actions (30d)</th><th>Last Active</th></tr></thead><tbody>';
  for(const [w,s] of entries){const ts=s.lastSeen?new Date(s.lastSeen).toLocaleString():'—';h+='<tr><td>'+esc(w)+'</td><td style="color:#22dd66;font-weight:900">'+s.actions+'</td><td style="color:#555;font-size:.78em">'+ts+'</td></tr>';}
  t.innerHTML=h+'</tbody></table>';
}

/* ── Bulk Import ── */
async function bulkImport(){
  const type=document.getElementById('bulk-type').value;
  const text=document.getElementById('bulk-text').value.trim();
  if(!text){setMsg('bulk-msg','err','Paste member numbers first.');return;}
  const entries=[];
  for(const line of text.split(/[\\n,]+/)){
    const parts=line.trim().split(/[\\s,;]+/);
    const mn=parseInt(parts[0]||'',10);
    if(isNaN(mn)||mn<1)continue;
    const reason=parts.slice(1).join(' ').trim()||undefined;
    entries.push({memberNumber:mn,reason});
  }
  if(!entries.length){setMsg('bulk-msg','err','No valid member numbers found.');return;}
  setMsg('bulk-msg','info','Importing '+entries.length+' entries…');
  const r=await api('POST','/api/bulk/import',{type,entries});if(!r)return;
  if(r.ok){setMsg('bulk-msg','ok','Added '+r.added+', skipped '+r.skipped+' (already present).');await loadStatus();}
  else setMsg('bulk-msg','err',r.error||'Failed.');
}

/* ── Room Schedule ── */
/** Compute a human-readable "Next: opens/closes in Xh Ym" string. */
function calcNextSchedWindow(windows){
  const dayNames=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
  const now=new Date();
  const nowMin=now.getUTCDay()*24*60+now.getUTCHours()*60+now.getUTCMinutes();
  let bestDiff=Infinity,bestLabel='';
  for(const w of windows){
    for(const d of w.days){
      const [oh,om]=w.open.split(':').map(Number);
      const [ch,cm]=w.close.split(':').map(Number);
      const openMin=d*24*60+oh*60+om;
      const closeMin=d*24*60+ch*60+cm;
      const weekMin=7*24*60;
      // Time until next open
      let diffOpen=(openMin-nowMin+weekMin)%weekMin;
      if(diffOpen===0)diffOpen=weekMin;
      if(diffOpen<bestDiff){bestDiff=diffOpen;bestLabel='\u23F0 Next open: '+dayNames[d]+' '+w.open+' UTC (in '+fmtMinutes(diffOpen)+')';}
    }
  }
  return bestLabel||null;
}
function fmtMinutes(mins){
  const h=Math.floor(mins/60),m=mins%60;
  return h>0?(h+'h '+(m>0?m+'m':'')).trim():m+'m';
}
let _schedWindowCount=0;
function addSchedWindow(days,open,close){
  setSubtabDirty('room',true);
  const id=++_schedWindowCount;
  const dayBtns=['Su','Mo','Tu','We','Th','Fr','Sa'];
  const selDays=days||[];
  const div=document.createElement('div');div.className='editor-row';div.id='sched-win-'+id;
  let dbs=dayBtns.map((d,i)=>'<button type="button" id="sched-d-'+id+'-'+i+'" class="btn btn-sm" style="padding:2px 6px;border-color:'+(selDays.includes(i)?'#ff6600':'#3a2000')+';color:'+(selDays.includes(i)?'#ff6600':'#555')+'" onclick="toggleSchedDay('+id+','+i+')">'+d+'</button>').join('');
  div.innerHTML=dbs+'<input type="time" id="sched-open-'+id+'" value="'+(open||'18:00')+'" onchange="setSubtabDirty(\\'room\\',true)" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none"><span style="color:#555;padding:0 4px">–</span><input type="time" id="sched-close-'+id+'" value="'+(close||'02:00')+'" onchange="setSubtabDirty(\\'room\\',true)" style="background:#212121;border:1px solid #3a2000;color:#ff6600;padding:5px 8px;font-family:inherit;font-size:.78em;outline:none"><button class="btn btn-danger btn-sm" style="margin-left:6px" onclick="setSubtabDirty(\\'room\\',true);document.getElementById(\\'sched-win-'+id+'\\').remove()">&#x2715;</button>';
  document.getElementById('sched-windows').appendChild(div);
}
function toggleSchedDay(winId,day){
  setSubtabDirty('room',true);
  const btn=document.getElementById('sched-d-'+winId+'-'+day);
  const isOn=btn.style.color==='rgb(255, 102, 0)'||btn.style.color==='#ff6600';
  btn.style.borderColor=isOn?'#3a2000':'#ff6600';btn.style.color=isOn?'#555':'#ff6600';
}
function getSchedDays(winId){
  const days=[];
  for(let i=0;i<7;i++){const btn=document.getElementById('sched-d-'+winId+'-'+i);if(btn&&(btn.style.color==='rgb(255, 102, 0)'||btn.style.color==='#ff6600'))days.push(i);}
  return days;
}
async function saveSchedule(){
  const enabled=document.getElementById('sched-enabled').checked;
  const timezone=document.getElementById('sched-tz').value.trim()||'UTC';
  const windows=[];
  document.querySelectorAll('[id^=sched-win-]').forEach(el=>{
    const id=el.id.replace('sched-win-','');
    const days=getSchedDays(id);
    const open=document.getElementById('sched-open-'+id)?.value||'18:00';
    const close=document.getElementById('sched-close-'+id)?.value||'02:00';
    if(days.length)windows.push({days,open,close});
  });
  // D4: Check for overlapping schedule windows on the same day.
  const overlapErrors=[];
  const toMins=t=>{const[h,m]=t.split(':').map(Number);return h*60+m;};
  for(let i=0;i<windows.length;i++){
    for(let j=i+1;j<windows.length;j++){
      const a=windows[i],b=windows[j];
      const sharedDays=a.days.filter(d=>b.days.includes(d));
      if(!sharedDays.length)continue;
      const aO=toMins(a.open),aC=toMins(a.close),bO=toMins(b.open),bC=toMins(b.close);
      // Treat wrap-around windows (close < open) as spanning midnight
      const overlaps=(aO<aC&&bO<bC)?((aO<bC)&&(bO<aC)):true;
      if(overlaps)overlapErrors.push('Windows '+(i+1)+' and '+(j+1)+' overlap on day(s) '+sharedDays.join(','));
    }
  }
  if(overlapErrors.length){setMsg('sched-msg','err','⚠️ Overlapping windows: '+overlapErrors.join('; '));return;}
  const r=await api('POST','/api/config/schedule',{enabled,timezone,windows});if(!r)return;
  if(r.ok){setMsg('sched-msg','ok','Schedule saved.');setSubtabDirty('room',false);}
  else setMsg('sched-msg','err',r.error||'Failed.');
}

/* ── Housekeeping ── */
async function saveHousekeeping(){
  const d={
    clear_offenses_after_days:parseInt(document.getElementById('hk-offenses').value,10)||0,
    archive_events_after_days:parseInt(document.getElementById('hk-archive').value,10)||0,
    max_ban_age_days:parseInt(document.getElementById('hk-bans').value,10)||0,
  };
  const r=await api('POST','/api/config/housekeeping',d);if(!r)return;
  if(r.ok){setMsg('hk-msg','ok','Housekeeping config saved.');setSubtabDirty('integrations',false);}
  else setMsg('hk-msg','err',r.error||'Failed.');
}

(function initSse(){
  function connect(){
    const es=new EventSource('/api/events/stream');
    es.onmessage=function(ev){
      try{
        const msg=JSON.parse(ev.data);
        if(msg.type==='new_events'&&Array.isArray(msg.events)){
          const newTs=msg.events.map(e=>e.timestamp);
          const merged=[..._eventsCache.filter(e=>!newTs.includes(e.timestamp)),...msg.events];
          merged.sort((a,b)=>a.timestamp-b.timestamp);
          renderEvents(merged);
          // Push to live activity feed
          for(const ev of msg.events)addLiveFeedEntry(ev);
          // Show shift summary on first batch if not shown yet
          if(!_shiftSummaryShown&&merged.length)maybeShowShiftSummary(merged);
          // Refresh release queue when a release_request comes in
          if(msg.events.some(e=>e.action==='release_request'))loadReleaseQueue();
          // Unread dot on Reports tab when not on Reports
          if(_activeTab!=='reports'){
            const newCount=msg.events.filter(e=>e.timestamp>_lastReportsVisit).length;
            if(newCount>0){
              _unreadEventCount+=newCount;
              document.querySelectorAll('.tab-btn[data-tab="reports"]').forEach(function(b){b.classList.add('has-unread');});
              setTabBadge('reports',_unreadEventCount);
            }
          }
        }
      }catch{}
    };
    es.onerror=function(){es.close();setTimeout(connect,5000);};
  }
  connect();
})();

/* ── Test Discord Webhook ── */
async function testWebhook(){
  const r=await api('POST','/api/discord/test-webhook',{});if(!r)return;
  // Update both possible webhook message elements
  const msg1=document.getElementById('webhook-msg');
  const msg2=document.getElementById('webhook-msg-integrations');
  if(r.ok){if(msg1)setMsg('webhook-msg','ok','Test embed sent!');if(msg2)setMsg('webhook-msg-integrations','ok','Test embed sent!');}
  else{if(msg1)setMsg('webhook-msg','err',r.error||'Failed.');if(msg2)setMsg('webhook-msg-integrations','err',r.error||'Failed.');}
}

/* ── Broadcast ── */
async function sendBroadcast(){
  if(IS_VIEWER){setMsg('broadcast-msg','err','Read-only access.');return;}
  const text=document.getElementById('broadcast-text')?.value?.trim();
  if(!text){setMsg('broadcast-msg','err','Enter a message.');return;}
  const r=await api('POST','/api/bot/broadcast',{text});if(!r)return;
  if(r.ok){setMsg('broadcast-msg','ok','Broadcast sent.');document.getElementById('broadcast-text').value='';}
  else setMsg('broadcast-msg','err',r.error||'Failed.');
}

/* ── Config Import (two-step: preview diff then confirm) ── */
let _importParsedCache=null;
async function previewConfigDiff(){
  if(IS_VIEWER){setMsg('cfg-import-msg','err','Read-only access.');return;}
  const text=document.getElementById('cfg-import-text')?.value?.trim();
  if(!text){setMsg('cfg-import-msg','err','Paste exported JSON first.');return;}
  let parsed;
  try{parsed=JSON.parse(text);}catch(e){setMsg('cfg-import-msg','err','Invalid JSON: '+e.message);return;}
  if(typeof parsed!=='object'||parsed===null||Array.isArray(parsed)){setMsg('cfg-import-msg','err','Expected a JSON object.');return;}
  setMsg('cfg-import-msg','info','Computing diff…');
  const r=await api('POST','/api/config/diff',parsed);
  if(!r||r.error){setMsg('cfg-import-msg','err',(r&&r.error)||'Failed to compute diff.');return;}
  _importParsedCache=parsed;
  const diffs=(r.diff||[]).filter(function(d){return d.status!=='unchanged';});
  const dv=document.getElementById('cfg-diff-viewer');
  if(dv){
    if(!diffs.length){dv.style.display='';dv.innerHTML='<div class="empty" style="color:#22dd66">No changes — imported config is identical to current.</div>';setMsg('cfg-import-msg','','');}
    else{
      let h='<table style="width:100%;font-size:.72em;border-collapse:collapse"><thead><tr><th style="color:#777;text-align:left;padding:3px 6px;border-bottom:1px solid #3a2000">Key</th><th style="color:#777;text-align:left;padding:3px 6px;border-bottom:1px solid #3a2000">Status</th><th style="color:#777;text-align:left;padding:3px 6px;border-bottom:1px solid #3a2000">Current</th><th style="color:#777;text-align:left;padding:3px 6px;border-bottom:1px solid #3a2000">Incoming</th></tr></thead><tbody>';
      for(const d of diffs){
        const valStyle=(v)=>{if(v===undefined)return'<span style="color:#555">—</span>';const s=JSON.stringify(v);return s.length>60?'<code style="color:#ddd8d0;word-break:break-all">'+esc(s.slice(0,80)+'…')+'</code>':'<code style="color:#ddd8d0">'+esc(s)+'</code>';};
        const statusCol=d.status==='added'?'<span style="color:#22dd66">added</span>':d.status==='removed'?'<span style="color:#ff2222">removed</span>':'<span style="color:#ffcc00">changed</span>';
        h+='<tr><td style="padding:3px 6px;border-bottom:1px solid #2a1800;color:#ff6600">'+esc(d.key)+'</td><td style="padding:3px 6px;border-bottom:1px solid #2a1800">'+statusCol+'</td><td style="padding:3px 6px;border-bottom:1px solid #2a1800;color:#e05050">'+valStyle(d.from)+'</td><td style="padding:3px 6px;border-bottom:1px solid #2a1800;color:#22dd66">'+valStyle(d.to)+'</td></tr>';
      }
      h+='</tbody></table>';
      dv.style.display='';dv.innerHTML=h;
      setMsg('cfg-import-msg','info',diffs.length+' change(s) detected. Click "Confirm Import" to apply.');
    }
    const confirmBtn=document.getElementById('cfg-import-confirm-btn');
    if(confirmBtn)confirmBtn.style.display=diffs.length?'':'none';
  }
}
async function importConfig(){
  if(IS_VIEWER){setMsg('cfg-import-msg','err','Read-only access.');return;}
  const parsed=_importParsedCache;
  if(!parsed){setMsg('cfg-import-msg','err','Preview the diff first.');return;}
  if(!confirm('This will overwrite the active VoidPrison config with '+Object.keys(parsed).length+' keys. Continue?'))return;
  const r=await api('POST','/api/config/import',parsed);if(!r)return;
  if(r.ok){
    setMsg('cfg-import-msg','ok','Config imported and applied.');
    document.getElementById('cfg-import-text').value='';
    _importParsedCache=null;
    const dv=document.getElementById('cfg-diff-viewer');if(dv){dv.style.display='none';}
    const confirmBtn=document.getElementById('cfg-import-confirm-btn');if(confirmBtn)confirmBtn.style.display='none';
    setSubtabDirty('integrations',false);
    await loadStatus();
  }else setMsg('cfg-import-msg','err',r.error||'Failed.');
}

/* ── Theme Manager ── */
const THEMES={
  voidprison:{name:'VoidPrison',group:'Classic',description:'Default prison console colours.','--accent':'#ff6600','--accent-dim':'#3a2000','--bg-dark':'#0d0d0d','--bg-surface':'#181818','--border-main':'#3a2000','--text-main':'#ddd8d0','--text-dim':'#555','--btn-primary-bg':'#3a2000','--btn-primary-text':'#ff6600','--badge-ok':'#1a3a1a','--badge-ok-text':'#22dd66','--badge-danger':'#2a0000','--badge-danger-text':'#ff2222','--swatch':'#ff6600'},
  slate:{name:'Slate',group:'Dark',description:'Cool blue operations view.','--accent':'#4a9eff','--accent-dim':'#0d1e33','--bg-dark':'#0a0f1a','--bg-surface':'#111827','--border-main':'#1e3a5f','--text-main':'#d0dce8','--text-dim':'#4a6080','--btn-primary-bg':'#0d1e33','--btn-primary-text':'#4a9eff','--badge-ok':'#0d2a1a','--badge-ok-text':'#22dd88','--badge-danger':'#2a0d0d','--badge-danger-text':'#ff4444','--swatch':'#4a9eff'},
  emerald:{name:'Emerald',group:'Dark',description:'High-contrast green console.','--accent':'#22dd66','--accent-dim':'#0a2a1a','--bg-dark':'#080f0a','--bg-surface':'#0f1f14','--border-main':'#0d3a1a','--text-main':'#c8e8d0','--text-dim':'#3a5a40','--btn-primary-bg':'#0a2a1a','--btn-primary-text':'#22dd66','--badge-ok':'#0a2a1a','--badge-ok-text':'#44ff88','--badge-danger':'#2a0a0a','--badge-danger-text':'#ff4444','--swatch':'#22dd66'},
  crimson:{name:'Crimson',group:'Dark',description:'Alert-heavy red command palette.','--accent':'#ff2244','--accent-dim':'#2a0010','--bg-dark':'#0d0508','--bg-surface':'#1a0a10','--border-main':'#3a0010','--text-main':'#e8d0d4','--text-dim':'#5a2a30','--btn-primary-bg':'#2a0010','--btn-primary-text':'#ff2244','--badge-ok':'#0a2a10','--badge-ok-text':'#22dd44','--badge-danger':'#2a0010','--badge-danger-text':'#ff2244','--swatch':'#ff2244'},
  monochrome:{name:'Monochrome',group:'Dark',description:'Muted grayscale focus mode.','--accent':'#aaaaaa','--accent-dim':'#2a2a2a','--bg-dark':'#0a0a0a','--bg-surface':'#161616','--border-main':'#2a2a2a','--text-main':'#cccccc','--text-dim':'#555555','--btn-primary-bg':'#2a2a2a','--btn-primary-text':'#cccccc','--badge-ok':'#1a2a1a','--badge-ok-text':'#88cc88','--badge-danger':'#2a1a1a','--badge-danger-text':'#cc6666','--swatch':'#aaaaaa'},
  obsidian:{name:'Obsidian',group:'Dark',description:'Purple low-light monitoring theme.','--accent':'#b28cff','--accent-dim':'#24143d','--bg-dark':'#07060d','--bg-surface':'#120f1f','--border-main':'#2e1c4f','--text-main':'#e2d9ff','--text-dim':'#6d6190','--btn-primary-bg':'#24143d','--btn-primary-text':'#c7adff','--badge-ok':'#102417','--badge-ok-text':'#55dd88','--badge-danger':'#2c0f1f','--badge-danger-text':'#ff5c8f','--swatch':'#b28cff'},
  arctic:{name:'Arctic',group:'Dark',description:'Icy blue dark theme.','--accent':'#6ecbff','--accent-dim':'#143247','--bg-dark':'#061018','--bg-surface':'#0d1a27','--border-main':'#1b425c','--text-main':'#d8edff','--text-dim':'#6a8ea8','--btn-primary-bg':'#143247','--btn-primary-text':'#8ed7ff','--badge-ok':'#113020','--badge-ok-text':'#51da95','--badge-danger':'#2c1116','--badge-danger-text':'#ff6b7a','--swatch':'#6ecbff'},
  synthwave:{name:'Synthwave',group:'Dark',description:'Neon magenta operator view.','--accent':'#ff66cc','--accent-dim':'#3a1444','--bg-dark':'#0a0614','--bg-surface':'#171027','--border-main':'#5a1f66','--text-main':'#f1ddff','--text-dim':'#8b6aa3','--btn-primary-bg':'#3a1444','--btn-primary-text':'#ff85d9','--badge-ok':'#123122','--badge-ok-text':'#63e6a7','--badge-danger':'#3a1020','--badge-danger-text':'#ff5f95','--swatch':'#ff66cc'},
  daylight:{name:'Daylight',group:'Light',description:'Clean daylight review mode.','--accent':'#2f6fb2','--accent-dim':'#adc8e2','--bg-dark':'#edf3fa','--bg-surface':'#ffffff','--bg-black':'#deebf7','--bg-input':'#f7fbff','--line-subtle':'#d3deea','--text-main':'#14212e','--text-dim':'#5e7286','--text-muted':'#4c6176','--hover-soft':'rgba(47,111,178,.08)','--overlay-strong':'rgba(15,23,42,.35)','--overlay-soft':'rgba(15,23,42,.28)','--border-main':'#adc8e2','--btn-primary-bg':'#deebf7','--btn-primary-text':'#2f6fb2','--badge-ok':'#dff5e8','--badge-ok-text':'#0d7d46','--badge-danger':'#fbe2e8','--badge-danger-text':'#b4233b','--swatch':'#8db9e8'},
  ivory:{name:'Ivory',group:'Light',description:'Warm paper-like admin view.','--accent':'#9b6a1b','--accent-dim':'#dbc9a4','--bg-dark':'#f6f1e7','--bg-surface':'#fffdf8','--bg-black':'#f0e5d1','--bg-input':'#fff8eb','--line-subtle':'#e6dcc8','--text-main':'#2f2415','--text-dim':'#7a664a','--text-muted':'#69583f','--hover-soft':'rgba(155,106,27,.08)','--overlay-strong':'rgba(40,30,10,.30)','--overlay-soft':'rgba(40,30,10,.24)','--border-main':'#dbc9a4','--btn-primary-bg':'#f0e5d1','--btn-primary-text':'#9b6a1b','--badge-ok':'#e8f1df','--badge-ok-text':'#326b2f','--badge-danger':'#f7e0dc','--badge-danger-text':'#9a2f2f','--swatch':'#d9b97f'},
};
var _activeTheme='voidprison';
function applyTheme(key,opts){
  const t=THEMES[key];if(!t)return;
  const options=opts||{};
  _activeTheme=key;
  const root=document.documentElement;
  for(const [k,v] of Object.entries(t)){if(k.startsWith('--'))root.style.setProperty(k,v);}
  document.querySelectorAll('.theme-card').forEach(function(s){s.classList.toggle('active',s.dataset.themeKey===key);});
  const lbl=document.getElementById('theme-name-label');if(lbl)lbl.textContent=t.name;
  mergeUiPrefs({theme:key},{persist:options.persist!==false});
}
function setDefaultTabPref(tab){
  if(UI_TABS.indexOf(tab)<0)return;
  mergeUiPrefs({defaultTab:tab},{persist:true});
}
function setDensity(mode){
  if(mode!=='compact'&&mode!=='comfortable')return;
  mergeUiPrefs({density:mode},{persist:true});
}
function resetAppearancePrefs(){
  const bar=document.getElementById('stats-bar');
  if(bar)bar.classList.add('open');
  mergeUiPrefs({theme:'voidprison',layoutPreset:'classic',defaultTab:'dashboard',metricsOpen:true,density:'comfortable'},{persist:true});
  applyTheme('voidprison',{persist:false});
}
(function initTheme(){
  const layouts=document.getElementById('layout-preset-options');
  if(layouts){
    layouts.innerHTML='<div class="appearance-grid">'+Object.entries(LAYOUT_PRESETS).map(function(entry){
      const key=entry[0],layout=entry[1];
      return '<button type="button" class="layout-card'+(key===_uiPrefs.layoutPreset?' active':'')+'" data-layout-key="'+esc(key)+'" onclick="setLayoutPreset(\\''+esc(key)+'\\')">'+
        '<div class="theme-card-head"><span class="theme-card-name">'+esc(layout.name)+'</span></div>'+
        '<div class="theme-card-desc">'+esc(layout.description)+'</div>'+
      '</button>';
    }).join('')+'</div>';
  }
  const groups=document.getElementById('theme-groups');
  if(groups){
    const grouped={};
    Object.entries(THEMES).forEach(function(entry){
      const key=entry[0],theme=entry[1];
      grouped[theme.group]=grouped[theme.group]||[];
      grouped[theme.group].push([key,theme]);
    });
    groups.innerHTML=Object.entries(grouped).map(function(entry){
      const groupName=entry[0],themes=entry[1];
      return '<div class="appearance-group" style="margin-bottom:12px">'+
        '<div class="appearance-group-title">'+esc(groupName)+'</div>'+
        '<div class="appearance-grid">'+themes.map(function(pair){
          const key=pair[0],t=pair[1];
          return '<button type="button" class="theme-card'+(key===_uiPrefs.theme?' active':'')+'" data-theme-key="'+esc(key)+'" onclick="applyTheme(\\''+esc(key)+'\\')">'+
            '<div class="theme-card-head"><span class="theme-card-name">'+esc(t.name)+'</span><span class="theme-card-dot" style="background:'+t['--swatch']+'"></span></div>'+
            '<div class="theme-card-desc">'+esc(t.description||'')+'</div>'+
            '<div class="theme-card-preview"><span class="theme-card-chip" style="background:'+t['--bg-dark']+'"></span><span class="theme-card-chip" style="background:'+t['--bg-surface']+'"></span><span class="theme-card-chip" style="background:'+t['--accent']+'"></span></div>'+
          '</button>';
        }).join('')+'</div></div>';
    }).join('');
  }
  syncAppearanceControls();
  applyTheme(THEMES[_uiPrefs.theme]?_uiPrefs.theme:'voidprison',{persist:false});
  // Restore sidebar state and load rooms (multi-room mode)
  restoreSidebarState();
  loadRooms();
  api('GET','/api/prefs').then(function(r){
    const rawPrefs=r&&r.prefs&&typeof r.prefs==='object'?r.prefs:{};
    const cachedPrefs=_uiPrefs;
    mergeUiPrefs(rawPrefs,{persist:false});
    applyTheme(THEMES[_uiPrefs.theme]?_uiPrefs.theme:'voidprison',{persist:false});
    const bar=document.getElementById('stats-bar');if(bar)bar.classList.toggle('open',!!_uiPrefs.metricsOpen);
    let storedTab;try{storedTab=localStorage.getItem('vop-admin-tab');}catch(e){}
    if(!location.hash.replace('#','')&&!storedTab&&_uiPrefs.defaultTab!==_activeTab)switchTab(_uiPrefs.defaultTab);
    const migrate={};
    ['theme','layoutPreset','defaultTab','metricsOpen','density'].forEach(function(key){
      if(rawPrefs[key]===undefined&&cachedPrefs[key]!==DEFAULT_UI_PREFS[key])migrate[key]=cachedPrefs[key];
    });
    if(Object.keys(migrate).length)mergeUiPrefs(migrate,{persist:true});
  }).catch(function(){
    const bar=document.getElementById('stats-bar');if(bar)bar.classList.toggle('open',!!_uiPrefs.metricsOpen);
    applyTheme(THEMES[_uiPrefs.theme]?_uiPrefs.theme:'voidprison',{persist:false});
  });
})();

/* ── Action Label Helper ── */
var _ACTION_MAP={
  kick:         {label:'⚡ Kick',         color:'#ff6600', bold:false, cat:'enforcement'},
  auto_ban:     {label:'🤖 Auto Ban',      color:'#ff2222', bold:true,  cat:'enforcement'},
  ban_add:      {label:'🚫 Ban',           color:'#ff2222', bold:false, cat:'enforcement'},
  ban_remove:   {label:'✅ Unban',         color:'#22dd66', bold:false, cat:'admin'},
  allowlist_add:{label:'✅ Allowlist Add', color:'#22dd66', bold:false, cat:'admin'},
  allowlist_remove:{label:'➖ Allowlist Remove',color:'#888',bold:false,cat:'admin'},
  warn:         {label:'⚠️ Warn',          color:'#ffcc00', bold:false, cat:'enforcement'},
  detain:       {label:'🔗 Detain',        color:'#ff6600', bold:false, cat:'enforcement'},
  tie_up:       {label:'🔗 Detain',        color:'#ff6600', bold:false, cat:'enforcement'},
  pardon:       {label:'🔓 Pardon',        color:'#22dd66', bold:false, cat:'admin'},
  release:      {label:'🔓 Release',       color:'#22dd66', bold:false, cat:'admin'},
  escaped_alert:{label:'🚨 Escape Alert',  color:'#ff2222', bold:true,  cat:'enforcement'},
  broadcast:    {label:'📢 Broadcast',     color:'#888',    bold:false, cat:'config'},
  settings_save:{label:'⚙️ Config Change', color:'#6699cc', bold:false, cat:'config'},
  outfit_save:  {label:'⚙️ Config Change', color:'#6699cc', bold:false, cat:'config'},
  keywords_save:{label:'⚙️ Config Change', color:'#6699cc', bold:false, cat:'config'},
  map_code_save:{label:'⚙️ Config Change', color:'#6699cc', bold:false, cat:'config'},
  offense:      {label:'📋 Offense',       color:'#ff6600', bold:false, cat:'enforcement'},
  sign_placed:  {label:'🪧 Sign Placed',   color:'#888',    bold:false, cat:'admin'},
};
function labelAction(action){
  var m=_ACTION_MAP[action];
  if(m)return '<span style="color:'+m.color+';font-weight:'+(m.bold?'700':'400')+'">'+m.label+'</span>';
  // Fallback: capitalise and show in muted orange
  var fallback=action?action.replace(/_/g,' ').replace(/\\b\\w/g,function(c){return c.toUpperCase();}):'—';
  return '<span style="color:#ff6600">'+esc(fallback)+'</span>';
}
function actionCategory(action){
  var m=_ACTION_MAP[action];return m?m.cat:'admin';
}

/* ── Live Activity Feed (Dashboard) ── */
var _liveFeedCount=0;
var _liveFeedFilter='all';
function setLiveFeedFilter(cat,btn){
  _liveFeedFilter=cat;
  document.querySelectorAll('.live-feed-pill').forEach(function(b){b.classList.toggle('active',b===btn);});
  var feed=document.getElementById('live-feed-list');
  if(!feed)return;
  feed.querySelectorAll('.live-feed-entry').forEach(function(row){
    row.style.display=_liveFeedEntryVisible(row)?'':'none';
  });
}
function _liveFeedEntryVisible(row){
  var f=_liveFeedFilter;
  if(f==='all')return true;
  if(f==='enforcement'||f==='config')return row.dataset.cat===f;
  // action-based filters: kick, ban, warn, detain, trust
  var actionSets={
    kick:['kick','auto_kick'],
    ban:['ban_add','auto_ban'],
    warn:['warn'],
    detain:['detain','tie_up'],
    trust:['trust_add','allowlist_add']
  };
  var actions=actionSets[f]||[];
  return actions.indexOf(row.dataset.action||'')>=0;
}
function addLiveFeedEntry(ev){
  const feed=document.getElementById('live-feed-list');if(!feed)return;
  const empty=feed.querySelector('.empty');if(empty)empty.remove();
  const d=document.createElement('div');
  d.className='live-feed-entry';
  d.dataset.cat=actionCategory(ev.action);
  d.dataset.action=ev.action||'';
  const ts=new Date(ev.timestamp).toLocaleTimeString();
  const playerLink=ev.memberNumber
    ?'<span style="cursor:pointer;color:#4a9eff" onclick="openPlayerModal('+ev.memberNumber+')">'+(ev.playerName?esc(ev.playerName)+' ':'')+'#'+ev.memberNumber+'</span>'
    :'';
  const reasonHtml=ev.reason?' <span style="color:#555">('+esc(ev.reason)+')</span>':'';
  // Undo button for kick / ban_add
  const undoHtml=(ev.action==='ban_add'||ev.action==='auto_ban')&&ev.memberNumber
    ?'<button onclick="undoFeedBan('+ev.memberNumber+',this)" style="margin-left:6px;background:transparent;border:1px solid #444;color:#888;padding:1px 6px;font-size:.65em;cursor:pointer;font-family:inherit">Unban</button>'
    :(ev.action==='kick'||ev.action==='detain'||ev.action==='tie_up')&&ev.memberNumber
      ?'<button onclick="undoFeedKick('+ev.memberNumber+',this)" style="margin-left:6px;background:transparent;border:1px solid #444;color:#888;padding:1px 6px;font-size:.65em;cursor:pointer;font-family:inherit">Pardon</button>'
      :'';
  d.style.cssText='padding:3px 0;border-bottom:1px solid #212121';
  d.innerHTML='<span style="color:#555">'+ts+'</span> '+labelAction(ev.action)+' '+playerLink+reasonHtml+undoHtml;
  if(!_liveFeedEntryVisible(d))d.style.display='none';
  feed.insertBefore(d,feed.firstChild);
  // Keep at most 150 entries
  while(feed.children.length>150)feed.removeChild(feed.lastChild);
  _liveFeedCount++;
}
async function undoFeedBan(mn,btn){
  if(btn)btn.disabled=true;
  const r=await api('POST','/api/banlist/remove',{memberNumber:mn});
  if(btn)btn.textContent=r&&r.ok?'✓ Unbanned':'✗ Failed';
}
async function undoFeedKick(mn,btn){
  if(btn)btn.disabled=true;
  const r=await api('POST','/api/allowlist/add',{memberNumber:mn});
  if(btn)btn.textContent=r&&r.ok?'✓ Pardoned':'✗ Failed';
}

/* ── Warden Shift Summary ── */
var _loginTs=Date.now();
var _shiftSummaryShown=false;
function maybeShowShiftSummary(events){
  if(_shiftSummaryShown)return;
  let lastVisit=0;
  try{lastVisit=parseInt(localStorage.getItem('vop-last-login-ts')||'0',10);}catch(e){}
  if(!lastVisit||!events||!events.length){
    // Store current login timestamp for next time
    try{localStorage.setItem('vop-last-login-ts',String(_loginTs));}catch(e){}
    _shiftSummaryShown=true;return;
  }
  const sinceEvents=events.filter(function(e){return e.timestamp>lastVisit;});
  if(!sinceEvents.length){_shiftSummaryShown=true;try{localStorage.setItem('vop-last-login-ts',String(_loginTs));}catch(e){}return;}
  const newOffenses=sinceEvents.filter(function(e){return e.action==='offense';}).length;
  const newBans=sinceEvents.filter(function(e){return e.action==='auto_ban'||e.action==='ban_add';}).length;
  const releases=sinceEvents.filter(function(e){return e.action==='release'||e.action==='pardon';}).length;
  const kicks=sinceEvents.filter(function(e){return e.action==='kick'||e.action==='tie_up';}).length;
  const card=document.getElementById('shift-summary-card');
  const body=document.getElementById('shift-summary-body');
  if(card&&body&&sinceEvents.length>0){
    const elapsed=Date.now()-lastVisit;
    const h=Math.floor(elapsed/3600000),m=Math.floor((elapsed%3600000)/60000);
    const ago=h>0?h+'h '+m+'m ago':m+'m ago';
    function sumBox(val,lbl,col){return '<div style="text-align:center;padding:8px 16px;background:#1a1a1a;border:1px solid #3a2000;border-radius:4px"><div style="font-size:1.3em;font-weight:700;color:'+(col||'#ff6600')+'">'+val+'</div><div style="font-size:.65em;color:#555;letter-spacing:1px">'+lbl+'</div></div>';}
    body.innerHTML='<div style="width:100%;color:#555;font-size:.68em;letter-spacing:1px;margin-bottom:6px">Since last visit ('+ago+'):</div>'+
      sumBox(sinceEvents.length,'TOTAL EVENTS')+
      (kicks?sumBox(kicks,'KICKS/TIES','#ffcc00'):'')+
      (newBans?sumBox(newBans,'BANS','#ff2222'):'')+
      (newOffenses?sumBox(newOffenses,'OFFENSES'):'')+
      (releases?sumBox(releases,'RELEASES','#22dd66'):'')+
      '<button class="btn btn-sm" style="align-self:center;border-color:#3a2000;color:#555;font-size:.65em" onclick="document.getElementById(\\'shift-summary-card\\').style.display=\\'none\\'">Dismiss</button>';
    card.style.display='';
  }
  _shiftSummaryShown=true;
  try{localStorage.setItem('vop-last-login-ts',String(_loginTs));}catch(e){}
}

/* ── CSV Allowlist Import ── */
async function csvAllowlistImport(){
  if(IS_VIEWER){setMsg('csv-import-msg','err','Read-only access.');return;}
  const text=document.getElementById('csv-import-text')?.value?.trim();
  if(!text){setMsg('csv-import-msg','err','Paste member numbers first.');return;}
  const entries=[];
  for(const line of text.split(/[\\n,]+/)){
    const parts=line.trim().split(/[\\s,;]+/);
    const mn=parseInt(parts[0]||'',10);
    if(isNaN(mn)||mn<1)continue;
    const reason=parts.slice(1).join(' ').trim()||undefined;
    entries.push({memberNumber:mn,reason});
  }
  if(!entries.length){setMsg('csv-import-msg','err','No valid member numbers found.');return;}
  setMsg('csv-import-msg','info','Importing '+entries.length+' member(s)…');
  const r=await api('POST','/api/bulk/import',{type:'allowlist',entries});if(!r)return;
  if(r.ok){
    setMsg('csv-import-msg','ok','Added '+r.added+', skipped '+r.skipped+' (already present).');
    document.getElementById('csv-import-text').value='';
    await loadStatus();
  }else setMsg('csv-import-msg','err',r.error||'Failed.');
}

/* ── Scheduled Messages ── */
async function loadScheduledMessages(){
  const r=await api('GET','/api/config/scheduled-messages');if(!r)return;
  const list=r.scheduledMessages||[];
  const el=document.getElementById('sched-msg-list');if(!el)return;
  if(!list.length){el.innerHTML='<div class="empty">No scheduled messages</div>';return;}
  const now=Date.now();
  let h='<table><thead><tr><th>Scheduled</th><th>Message</th><th>Status</th><th></th></tr></thead><tbody>';
  for(const m of list){
    const ts=new Date(m.sendAt).toLocaleString();
    const diff=m.sendAt-now;
    const status=m.sent?'<span class="badge badge-ok">&#x2713; Sent</span>':diff<0?'<span class="badge badge-warn">&#x23F0; Overdue</span>':'<span style="color:#555">Pending ('+Math.ceil(diff/60000)+'m)</span>';
    const txt=m.text.length>50?esc(m.text.slice(0,50))+'…':esc(m.text);
    h+='<tr><td style="font-size:.78em;color:#555;white-space:nowrap">'+ts+'</td><td style="color:#ddd8d0;font-size:.82em">'+txt+'</td><td>'+status+'</td><td>'+(IS_VIEWER?'':'<button class="btn btn-danger btn-sm" onclick="deleteScheduledMessage(\\''+m.id+'\\')">&#x2715;</button>')+'</td></tr>';
  }
  el.innerHTML=h+'</tbody></table>';
}
async function createScheduledMessage(){
  if(IS_VIEWER){setMsg('sched-msg-create-msg','err','Read-only access.');return;}
  const text=document.getElementById('sched-msg-text')?.value?.trim();
  const atVal=document.getElementById('sched-msg-at')?.value;
  if(!text){setMsg('sched-msg-create-msg','err','Enter a message.');return;}
  if(!atVal){setMsg('sched-msg-create-msg','err','Pick a date/time.');return;}
  const sendAt=new Date(atVal).getTime();
  if(isNaN(sendAt)||sendAt<=Date.now()){setMsg('sched-msg-create-msg','err','Date must be in the future.');return;}
  const r=await api('POST','/api/config/scheduled-messages',{text,sendAt});if(!r)return;
  if(r.ok){
    setMsg('sched-msg-create-msg','ok','Scheduled!');
    document.getElementById('sched-msg-text').value='';
    document.getElementById('sched-msg-at').value='';
    loadScheduledMessages();
  }else setMsg('sched-msg-create-msg','err',r.error||'Failed.');
}
async function deleteScheduledMessage(id){
  if(IS_VIEWER)return;
  if(!confirm('Delete this scheduled message?'))return;
  try{
    const res=await fetch('/api/config/scheduled-messages/'+encodeURIComponent(id),{method:'DELETE',headers:{'Content-Type':'application/json'}});
    const r=await res.json();
    if(r.ok)loadScheduledMessages();
    else setMsg('sched-msg-create-msg','err',r.error||'Failed.');
  }catch(e){setMsg('sched-msg-create-msg','err',String(e));}
}

/* ── Bot API Key Rotation ── */
async function rotateBotApiKey(){
  if(IS_VIEWER){setMsg('apikey-msg','err','Read-only access.');return;}
  if(!confirm('Generate a new bot_api_key? All external systems using the current key will need updating.'))return;
  const r=await api('POST','/api/config/rotate-bot-api-key',{});if(!r)return;
  if(r.ok){
    const newKey=r.bot_api_key||'(see config file)';
    setMsg('apikey-msg','ok','New key: '+newKey);
    setSubtabDirty('integrations',false);
  }else setMsg('apikey-msg','err',r.error||'Failed.');
}

/* ── Player Tag Helpers ── */
async function addPlayerTag(mn,tag){
  if(!tag||IS_VIEWER)return;
  const r=await api('GET','/api/player/'+mn+'/tags');
  const current=(r&&r.tags)||[];
  if(current.includes(tag))return;
  const r2=await api('POST','/api/player/'+mn+'/tags',{tags:[...current,tag]});
  if(r2&&r2.ok)openPlayerModal(mn);
}
async function removePlayerTag(mn,tag){
  if(IS_VIEWER)return;
  const r=await api('GET','/api/player/'+mn+'/tags');
  const current=(r&&r.tags)||[];
  const r2=await api('POST','/api/player/'+mn+'/tags',{tags:current.filter(function(t){return t!==tag;})});
  if(r2&&r2.ok)openPlayerModal(mn);
}

/* ── Appeals ── */
async function loadAppeals(){
  const el=document.getElementById('appeals-table');
  if(!el)return;
  const r=await api('GET','/api/appeals');
  if(!r||!r.appeals){el.innerHTML='<div class="empty">Failed to load appeals.</div>';return;}
  const appeals=r.appeals||[];
  const pending=appeals.filter(a=>a.status==='pending');
  const resolved=appeals.filter(a=>a.status!=='pending').slice(-20);
  if(!pending.length&&!resolved.length){el.innerHTML='<div class="empty">No appeals submitted yet.</div>';return;}
  let h='';
  if(pending.length){
    h+='<div style="color:#ff6600;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin-bottom:6px">Pending ('+pending.length+')</div>';
    h+='<table class="al-table" style="width:100%"><thead><tr><th>Time</th><th>Player</th><th>Reason</th><th></th></tr></thead><tbody>';
    for(const a of pending){
      const ts=new Date(a.timestamp).toLocaleString();
      h+='<tr>';
      h+='<td style="color:#555;font-size:.78em;white-space:nowrap">'+esc(ts)+'</td>';
      h+='<td style="cursor:pointer" onclick="openPlayerModal('+a.memberNumber+')">'+esc(a.playerName)+' (#'+a.memberNumber+')</td>';
      h+='<td style="font-size:.82em">'+esc(a.reason)+'</td>';
      h+='<td style="white-space:nowrap">'+(!IS_VIEWER?'<button class="btn btn-primary btn-sm" style="margin-right:4px" onclick="resolveAppeal(\\''+a.id+'\\'  ,\\'approve\\')">&#x2714; Approve</button><button class="btn btn-danger btn-sm" onclick="resolveAppeal(\\''+a.id+'\\'  ,\\'deny\\')">&#x2718; Deny</button>':'')+'</td>';
      h+='</tr>';
    }
    h+='</tbody></table>';
  }
  if(resolved.length){
    h+='<div style="color:#555;font-size:.68em;letter-spacing:2px;text-transform:uppercase;margin:12px 0 6px">Resolved (recent)</div>';
    h+='<table class="al-table" style="width:100%"><thead><tr><th>Time</th><th>Player</th><th>Status</th><th>Resolved by</th></tr></thead><tbody>';
    for(const a of resolved.slice().reverse()){
      const ts=new Date(a.timestamp).toLocaleString();
      const sc=a.status==='approved'?'color:#44ff44':'color:#ff4444';
      h+='<tr><td style="color:#555;font-size:.78em;white-space:nowrap">'+esc(ts)+'</td><td>'+esc(a.playerName)+'</td><td style="'+sc+'">'+esc(a.status)+'</td><td style="color:#777;font-size:.78em">'+esc(a.resolvedBy||'—')+'</td></tr>';
    }
    h+='</tbody></table>';
  }
  el.innerHTML=h;
}
async function resolveAppeal(id,action){
  if(IS_VIEWER){alert('Read-only access.');return;}
  const label=action==='approve'?'approve (release player)':'deny';
  if(!confirm('Are you sure you want to '+label+' this appeal?'))return;
  const r=await api('POST','/api/appeals/'+id+'/'+action,{});if(!r)return;
  if(r.ok)loadAppeals();
  else alert('Failed: '+(r.error||'Unknown error'));
}

async function loadFeedback(){
  const el=document.getElementById('feedback-table');
  if(!el)return;
  const r=await api('GET','/api/feedback');
  if(!r||!r.feedback){el.innerHTML='<div class="empty">Failed to load feedback.</div>';return;}
  const entries=(r.feedback||[]).filter(function(e){return !e.dismissed;}).slice().reverse();
  const dismissed=(r.feedback||[]).filter(function(e){return !!e.dismissed;}).slice().reverse().slice(0,10);
  if(!entries.length&&!dismissed.length){el.innerHTML='<div class="empty">No feedback submitted yet.</div>';return;}
  let h='';
  if(entries.length){
    h+='<table class="al-table" style="width:100%"><thead><tr><th>Time</th><th>Player</th><th>Feedback</th><th></th></tr></thead><tbody>';
    for(const fb of entries){
      const ts=new Date(fb.timestamp).toLocaleString();
      h+='<tr>';
      h+='<td style="color:#555;font-size:.78em;white-space:nowrap">'+esc(ts)+'</td>';
      h+='<td style="cursor:pointer;white-space:nowrap" onclick="openPlayerModal('+fb.memberNumber+')">'+esc(fb.playerName)+' (#'+fb.memberNumber+')</td>';
      h+='<td style="font-size:.82em;word-break:break-word">'+esc(fb.text)+'</td>';
      h+='<td style="white-space:nowrap">'+(!IS_VIEWER?'<button class="btn btn-sm" style="border-color:#3a2000;color:#777" onclick="dismissFeedback(\\''+esc(fb.id)+'\\')">&#x2715; Dismiss</button>':'')+'</td>';
      h+='</tr>';
    }
    h+='</tbody></table>';
  } else {
    h+='<div class="empty">All feedback has been dismissed.</div>';
  }
  if(dismissed.length){
    h+='<details style="margin-top:10px"><summary style="color:#555;font-size:.72em;cursor:pointer;letter-spacing:1px">Dismissed (last '+dismissed.length+')</summary>';
    h+='<table class="al-table" style="width:100%;margin-top:6px"><thead><tr><th>Time</th><th>Player</th><th>Feedback</th></tr></thead><tbody>';
    for(const fb of dismissed){
      const ts=new Date(fb.timestamp).toLocaleString();
      h+='<tr style="opacity:.5"><td style="color:#555;font-size:.78em;white-space:nowrap">'+esc(ts)+'</td><td>'+esc(fb.playerName)+' (#'+fb.memberNumber+')</td><td style="font-size:.82em">'+esc(fb.text)+'</td></tr>';
    }
    h+='</tbody></table></details>';
  }
  el.innerHTML=h;
  // Update badge: count of undismissed entries
  setTabBadge('reports',entries.length);
}
async function dismissFeedback(id){
  if(IS_VIEWER){setMsg('feedback-msg','err','Read-only access.');return;}
  const r=await api('POST','/api/feedback/'+id+'/dismiss',{});if(!r)return;
  if(r.ok)loadFeedback();
  else setMsg('feedback-msg','err',r.error||'Failed to dismiss.');
}

/* ── Enforcement Timeline (D1) ── */
function renderEnforcementTimeline(events){
  const canvas=document.getElementById('timeline-chart');
  if(!canvas)return;
  const ctx=canvas.getContext('2d');
  if(!ctx)return;
  const W=canvas.width,H=canvas.height;
  ctx.clearRect(0,0,W,H);
  const now=Date.now();
  const HOURS=24;
  const buckets=new Array(HOURS).fill(0);
  const enfActions=new Set(['kick','tie_up','auto_ban','manual_warn','chat_filter','detain']);
  for(const e of (events||[])){
    const age=now-e.timestamp;
    if(age<0||age>HOURS*3600_000)continue;
    if(!enfActions.has(e.action))continue;
    const hIdx=Math.floor(age/3600_000);
    if(hIdx>=0&&hIdx<HOURS)buckets[HOURS-1-hIdx]++;
  }
  const maxV=Math.max(1,...buckets);
  const bW=W/HOURS;
  ctx.fillStyle='#1a0500';
  ctx.fillRect(0,0,W,H);
  for(let i=0;i<HOURS;i++){
    const v=buckets[i];
    const bH=Math.max(2,(v/maxV)*(H-20));
    const x=i*bW;
    const hue=v===0?'#2a1000':v<3?'#7a3000':'#ff6600';
    ctx.fillStyle=hue;
    ctx.fillRect(x+1,H-bH-2,bW-2,bH);
    // Hour label every 4 hours
    if(i%4===0){
      ctx.fillStyle='#555';
      ctx.font='10px monospace';
      const hourLabel=new Date(now-(HOURS-1-i)*3600_000).getUTCHours()+'h';
      ctx.fillText(hourLabel,x+2,H-2);
    }
    if(v>0){
      ctx.fillStyle='#ff9b2f';
      ctx.font='9px monospace';
      ctx.fillText(String(v),x+2,H-bH-4);
    }
  }
}

/* ── Shift Notes ── */
async function loadShiftNotes(){
  const el=document.getElementById('shift-notes-list');
  if(!el)return;
  const r=await api('GET','/api/shift-notes');
  if(!r||!r.notes){el.innerHTML='<div class="empty">Failed to load shift notes.</div>';return;}
  const notes=(r.notes||[]).slice().reverse();
  if(!notes.length){el.innerHTML='<div class="empty">No shift notes yet. Leave a note for the next warden.</div>';return;}
  let h='';
  for(const n of notes){
    const ts=new Date(n.timestamp).toLocaleString();
    h+='<div style="border:1px solid #3a2000;padding:10px 14px;margin-bottom:8px;background:#1a0800">';
    h+='<div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">';
    h+='<div><div style="color:#ff6600;font-size:.72em;margin-bottom:4px">'+esc(n.warden)+' &bull; '+esc(ts)+'</div>';
    h+='<div style="white-space:pre-wrap;font-size:.88em">'+esc(n.text)+'</div></div>';
    if(!IS_VIEWER)h+='<button class="btn btn-sm" style="border-color:#cc2200;color:#cc2200;padding:2px 6px;flex-shrink:0" onclick="deleteShiftNote(\\''+n.id+'\\')">&#x2715;</button>';
    h+='</div></div>';
  }
  el.innerHTML=h;
}
async function addShiftNote(){
  if(IS_VIEWER){setMsg('shift-note-msg','err','Read-only access.');return;}
  const text=document.getElementById('shift-note-text')?.value?.trim();
  if(!text){setMsg('shift-note-msg','err','Enter a note.');return;}
  const r=await api('POST','/api/shift-notes',{text});if(!r)return;
  if(r.ok){
    document.getElementById('shift-note-text').value='';
    setMsg('shift-note-msg','ok','Note saved.');
    loadShiftNotes();
  }else setMsg('shift-note-msg','err',r.error||'Failed.');
}
async function deleteShiftNote(id){
  if(IS_VIEWER)return;
  if(!confirm('Delete this shift note?'))return;
  try{
    const res=await fetch('/api/shift-notes/'+id,{method:'DELETE'});
    const r=await res.json();
    if(r.ok)loadShiftNotes();
    else alert('Failed: '+(r.error||'Unknown error'));
  }catch(e){alert('Error: '+e);}
}

let _eventsOldestTs=null;
async function loadOlderEvents(){
  const btn=document.getElementById('evt-load-older');
  const msgEl=document.getElementById('evt-older-msg');
  const before=_eventsOldestTs||(_eventsCache.length?_eventsCache[0].timestamp:Date.now());
  btn.disabled=true;msgEl.textContent='Loading…';
  const r=await api('GET','/api/events?before='+before+'&limit=100');
  btn.disabled=false;
  if(!r||r.ok===false){msgEl.textContent='Failed to load.';return;}
  if(!r.events||!r.events.length){msgEl.textContent='No older events.';return;}
  const merged=[...r.events,..._eventsCache];
  merged.sort((a,b)=>a.timestamp-b.timestamp);
  _eventsCache=merged;
  _eventsOldestTs=r.nextBefore;
  applyEventFilters();
  msgEl.textContent=r.hasMore?'Loaded '+r.events.length+' older events. More available.':'All events loaded ('+merged.length+' total).';
}

/* ── Warden Activity Leaderboard ── */
async function loadWardenLeaderboard(){
  const wrap=document.getElementById('warden-lb-wrap');
  if(!wrap)return;
  wrap.innerHTML='<div class="empty">Loading\u2026</div>';
  try{
    const r=await api('GET','/api/stats/advanced');
    if(!r||!r.wardenActivity){wrap.innerHTML='<div class="empty">No data</div>';return;}
    const sevenDaysAgo=Date.now()-7*24*3600*1000;
    // Filter events to last 7 days using full events cache if available
    const activity=r.wardenActivity||{};
    if(!Object.keys(activity).length){wrap.innerHTML='<div class="empty">No warden activity recorded</div>';return;}
    const sorted=Object.entries(activity).sort(function(a,b){return b[1]-a[1];});
    const max=sorted[0]?sorted[0][1]:1;
    let h='<table class="warden-lb-table"><thead><tr><th>#</th><th>Warden</th><th>Actions</th><th>Activity</th></tr></thead><tbody>';
    sorted.forEach(function(entry,i){
      const warden=entry[0],count=entry[1];
      const barW=Math.max(4,Math.round((count/max)*120));
      h+='<tr><td style="color:#555;width:28px">'+(i+1)+'</td>'+
        '<td style="color:#ff6600">'+esc(warden)+'</td>'+
        '<td style="font-weight:700">'+count+'</td>'+
        '<td><span class="warden-lb-bar" style="width:'+barW+'px"></span></td></tr>';
    });
    h+='</tbody></table>';
    wrap.innerHTML=h;
  }catch(e){wrap.innerHTML='<div class="empty" style="color:#ff2222">Failed to load</div>';}
}

loadStatus();loadLogs();loadNotes();loadPlayersData();loadWatchList();loadReleaseQueue();loadAdvancedStats();loadShiftStats();loadScheduledMessages();loadVopRooms();loadWardenLeaderboard();
setInterval(loadStatus,5000);setInterval(loadLogs,30000);setInterval(tickCd,1000);setInterval(loadNotes,30000);setInterval(loadPlayersData,30000);setInterval(loadReleaseQueue,15000);
setInterval(loadWardenLeaderboard,30000);
// Initialise map draw mode events and auto-refresh
_initMapDrawEvents();
setMapAutoRefresh();
/* Collapsible sections with localStorage persistence */
document.querySelectorAll('.admin-section').forEach(function(section){
  // Assign a stable ID based on the section-title text if the element has none
  if(!section.id){
    var titleEl=section.querySelector('.section-title');
    if(titleEl){
      var slug=titleEl.textContent.trim().toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'').slice(0,40);
      if(slug)section.id='sec-'+slug;
    }
  }
  // Restore persisted collapse state
  if(section.id){
    try{if(localStorage.getItem('sec-state-'+section.id)==='collapsed')section.classList.add('collapsed');}catch(e){}
  }
});
document.querySelectorAll('.section-title').forEach(function(title){
  var arrow=document.createElement('span');
  arrow.className='collapse-arrow';
  arrow.textContent='▼';
  var middle=document.createElement('span');
  middle.style.cssText='flex:1;text-align:center;';
  Array.from(title.childNodes).filter(function(n){
    var t=n.tagName?n.tagName.toLowerCase():'';
    return t!=='button'&&t!=='a'&&t!=='div';
  }).forEach(function(n){middle.appendChild(n);});
  title.insertBefore(middle,title.firstChild);
  title.insertBefore(arrow,title.firstChild);
  title.addEventListener('click',function(e){
    if(e.target.closest('button,a'))return;
    var sec=title.closest('.admin-section');
    sec.classList.toggle('collapsed');
    if(sec.id){
      try{
        if(sec.classList.contains('collapsed'))localStorage.setItem('sec-state-'+sec.id,'collapsed');
        else localStorage.removeItem('sec-state-'+sec.id);
      }catch(e){}
    }
    if(!sec.classList.contains('collapsed')&&sec.dataset.onExpand){
      var cbName=sec.dataset.onExpand;if(typeof window[cbName]==='function')window[cbName]();
    }
  });
});
async function loadVopStats(){
  try{
    const s=await api('GET','/api/vop-stats');
    if(!s||s.error)return;
    const card=document.getElementById('vop-stats-card');
    card.style.display='';
    const inn=document.getElementById('vop-stats-inner');
    const by=s.by_status||{};
    function statBox(val,label,color){
      return '<div style="background:#1a1a1a;border:1px solid #3a2000;border-radius:6px;padding:10px 16px;min-width:100px;text-align:center"><div style="font-size:1.5rem;font-weight:700;color:'+(color||'#ff6600')+'">'+val+'</div><div style="font-size:0.7rem;color:#888;letter-spacing:1px;margin-top:2px">'+label+'</div></div>';
    }
    inn.innerHTML=statBox(s.total_inmates||0,'TOTAL INMATES')+statBox(by.incarcerated||0,'INCARCERATED')+statBox(by.escaped||0,'ESCAPED','#f87171')+statBox(s.recent_activity_24h||0,'EVENTS (24h)');
  }catch(e){}
}
async function loadVopWardens(){
  try{
    const s=await api('GET','/api/wardens');
    if(!s||!s.wardens||s.wardens.length===0)return;
    const card=document.getElementById('vop-wardens-card');
    card.style.display='';
    const list=document.getElementById('vop-wardens-list');
    list.innerHTML='<table class="data-table"><thead><tr><th>Username</th><th>Rank</th><th>BC#</th></tr></thead><tbody>'+
      s.wardens.map(function(w){return '<tr><td>'+esc(w.username)+'</td><td>'+esc(w.rank+(w.sub_rank?' ('+w.sub_rank+')':''))+'</td><td>'+(w.bc_number||'—')+'</td></tr>';}).join('')+'</tbody></table>';
  }catch(e){}
}
loadVopStats();
loadVopWardens();
setInterval(loadVopStats,30000);
setInterval(loadVopWardens,60000);
/* ── System tab ── */
var _sysTabTimer=null;
async function loadSystemTab(){
  // ── Status strip chips ──────────────────────────────────────
  function sysChip(id,dot,label,val,col){
    var el=document.getElementById(id);
    if(!el)return;
    el.innerHTML='<span style="width:8px;height:8px;border-radius:50%;background:'+dot+';box-shadow:0 0 4px '+dot+';display:inline-block;margin-right:5px"></span>'+
      '<span style="color:'+col+';font-weight:700;font-size:.9em">'+val+'</span>'+
      '<span style="color:#555;font-size:.62em;letter-spacing:1.5px;text-transform:uppercase;margin-left:6px">'+label+'</span>';
  }

  // ── Bot process status ──────────────────────────────────────
  var botOnline=false;
  var playerCount=0;
  try{
    const s=await api('GET','/api/status');
    const el=document.getElementById('sys-bot-body');
    if(el&&s){
      function sysRow(k,v){return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #2a1800;font-size:.82em"><span style="color:#888">'+k+'</span><span style="font-family:monospace;color:#ddd8d0">'+v+'</span></div>';}
      var gs=s.gameStats;var upSec=gs&&gs.startedAt?Math.floor((Date.now()-gs.startedAt)/1000):0;var h=Math.floor(upSec/3600);var m=Math.floor((upSec%3600)/60);
      playerCount=(gs&&gs.players)||0;
      botOnline=true;
      el.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span style="width:10px;height:10px;border-radius:50%;background:#22dd66;box-shadow:0 0 5px #22dd66;display:inline-block"></span><span style="color:#22dd66;font-weight:700;font-size:.85em">ONLINE</span></div>'+
        sysRow('Uptime',h+'h '+m+'m')+
        sysRow('Room',esc(String((s.roomConfig&&s.roomConfig.room_name)||'—')))+
        sysRow('Players',String(playerCount));
    }
    sysChip('sys-chip-bot',botOnline?'#22dd66':'#e05050','BOT',botOnline?'Online':'Offline',botOnline?'#22dd66':'#e05050');
    sysChip('sys-chip-players','#ff6600','Players',String(playerCount),'#ff6600');
  }catch(e){
    var el2=document.getElementById('sys-bot-body');if(el2)el2.innerHTML='<div class="empty">Bot status unavailable</div>';
    sysChip('sys-chip-bot','#e05050','BOT','Offline','#e05050');
  }

  // ── VOP application health ──────────────────────────────────
  var vopOnline=false;
  var activity24h=0;
  try{
    var t0vop=Date.now();
    const svop=await api('GET','/api/vop-stats');
    var vopLat=Date.now()-t0vop;
    var elvop=document.getElementById('sys-vop-body');
    if(elvop){
      function sysRowV(k,v){return '<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #2a1800;font-size:.82em"><span style="color:#888">'+k+'</span><span style="font-family:monospace;color:#ddd8d0">'+v+'</span></div>';}
      if(svop&&!svop.error){
        vopOnline=true;
        activity24h=svop.recent_activity_24h||0;
        var by=svop.by_status||{};
        var latCol=vopLat<200?'#22dd66':(vopLat<500?'#ffcc00':'#ff2222');
        elvop.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span style="width:10px;height:10px;border-radius:50%;background:#22dd66;box-shadow:0 0 5px #22dd66;display:inline-block"></span><span style="color:#22dd66;font-weight:700;font-size:.85em">ONLINE</span></div>'+
          sysRowV('API Latency','<span style="color:'+latCol+'">'+vopLat+'ms</span>')+
          sysRowV('Total Inmates',String(svop.total_inmates||0))+
          sysRowV('Incarcerated',String(by.incarcerated||0))+
          sysRowV('Escaped',String(by.escaped||0))+
          sysRowV('24h Activity',String(activity24h));
      }else{
        elvop.innerHTML='<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px"><span style="width:10px;height:10px;border-radius:50%;background:#e05050;box-shadow:0 0 5px #e05050;display:inline-block"></span><span style="color:#e05050;font-weight:700;font-size:.85em">UNREACHABLE</span></div><div style="font-size:.78em;color:#e05050;margin-top:6px">VOP API did not respond correctly.</div>';
      }
    }
    sysChip('sys-chip-vop',vopOnline?'#22dd66':'#e05050','VOP',vopOnline?'Online':'Offline',vopOnline?'#22dd66':'#e05050');
    sysChip('sys-chip-24h','#a040c0','24h Events',String(activity24h),'#a040c0');
  }catch(e){
    var elvop2=document.getElementById('sys-vop-body');if(elvop2)elvop2.innerHTML='<div class="empty">VOP unreachable</div>';
    sysChip('sys-chip-vop','#e05050','VOP','Offline','#e05050');
  }

  // ── VOP wardens (with online/away badges) ───────────────────
  try{
    const s=await api('GET','/api/wardens');
    const el=document.getElementById('sys-wardens-body');
    if(el&&s&&s.wardens&&s.wardens.length>0){
      var now=Date.now();
      el.innerHTML='<table class="data-table"><thead><tr><th></th><th>Username</th><th>Rank</th><th>BC#</th></tr></thead><tbody>'+
        s.wardens.map(function(w){
          var online=w.lastSeen&&(now-w.lastSeen)<600000;
          var dot='<span title="'+(online?'Online (active <10 min)':'Away')+'" style="display:inline-block;width:7px;height:7px;border-radius:50%;background:'+(online?'#22dd66':'#555')+';box-shadow:'+(online?'0 0 4px #22dd66':'none')+'"></span>';
          return '<tr><td style="width:16px;text-align:center">'+dot+'</td><td>'+esc(w.username)+'</td><td>'+esc(w.rank+(w.sub_rank?' ('+w.sub_rank+')':''))+'</td><td>'+(w.bc_number||'—')+'</td></tr>';
        }).join('')+'</tbody></table>';
    }else if(el){el.innerHTML='<div class="empty">No wardens or VOP not configured</div>';}
  }catch(e){var el4=document.getElementById('sys-wardens-body');if(el4)el4.innerHTML='<div class="empty">Wardens unavailable</div>';}

  // ── System shift summary ────────────────────────────────────
  // ── Recent events (limit 20, with Warden column + labelAction) ──
  try{
    const s=await api('GET','/api/events?limit=20');
    const el=document.getElementById('sys-events-body');
    var evts=s&&Array.isArray(s.events)?s.events:(Array.isArray(s)?s:[]);
    // Mini 24h trend sparkline
    var sparkEl=document.getElementById('sys-events-spark');
    if(sparkEl&&evts.length>0){
      var buckets=new Array(24).fill(0);
      var now2=Date.now();
      evts.forEach(function(ev){
        var age=now2-(ev.timestamp||0);
        var hr=Math.floor(age/3600000);
        if(hr>=0&&hr<24)buckets[hr]++;
      });
      var max=Math.max(1,...buckets);
      var bars=buckets.map(function(v,i){
        var pct=Math.round((v/max)*100);
        return '<div title="'+(23-i)+'h ago: '+v+' events" style="flex:1;height:'+pct+'%;background:'+(v>0?'#ff6600':'#2a1800')+';min-height:2px;align-self:flex-end"></div>';
      }).reverse().join('');
      sparkEl.innerHTML='<div style="display:flex;align-items:flex-end;gap:1px;height:36px;padding:0 2px">'+bars+'</div>';
    }
    if(el&&evts.length>0){
      el.innerHTML='<table class="data-table"><thead><tr><th>Time</th><th>Event</th><th>Member</th><th>Warden</th></tr></thead><tbody>'+
        evts.slice().reverse().map(function(ev){
          var t=new Date(ev.timestamp||0).toLocaleTimeString();
          var action=labelAction(ev.action||'')+(ev.reason?' <span style="color:#555;font-size:.9em">('+esc(ev.reason)+')</span>':'');
          var member=(ev.playerName||ev.memberNumber)
            ?'<span style="cursor:pointer;color:#4a9eff" onclick="openPlayerModal('+ev.memberNumber+')">'+(ev.playerName?esc(ev.playerName)+' ':'')+'#'+ev.memberNumber+'</span>'
            :'<span style="color:#555">—</span>';
          var warden=ev.warden?esc(ev.warden):'<span style="color:#555">—</span>';
          return '<tr><td style="font-family:monospace;font-size:.75em;white-space:nowrap">'+esc(t)+'</td><td>'+action+'</td><td>'+member+'</td><td>'+warden+'</td></tr>';
        }).join('')+'</tbody></table>';
    }else if(el){el.innerHTML='<div class="empty">No recent events</div>';}
  }catch(e){var el5=document.getElementById('sys-events-body');if(el5)el5.innerHTML='<div class="empty">Events unavailable</div>';}

  // ── System tab shift summary (since last visit) ─────────────
  try{
    var lastVisitSys=0;try{lastVisitSys=parseInt(localStorage.getItem('vop-last-login-ts')||'0',10);}catch(e2){}
    if(lastVisitSys){
      const se=await api('GET','/api/events?limit=200');
      var sevts=se&&Array.isArray(se.events)?se.events:(Array.isArray(se)?se:[]);
      var sinceEvts=sevts.filter(function(e){return e.timestamp>lastVisitSys;});
      var sysCard=document.getElementById('sys-shift-summary');
      if(sysCard&&sinceEvts.length>0){
        var elapsed=Date.now()-lastVisitSys;
        var hh=Math.floor(elapsed/3600000),mm=Math.floor((elapsed%3600000)/60000);
        var ago=hh>0?hh+'h '+mm+'m ago':mm+'m ago';
        function sumBoxS(val,lbl,col){return '<div style="text-align:center;padding:6px 14px;background:#1a1a1a;border:1px solid #3a2000;border-radius:4px"><div style="font-size:1.2em;font-weight:700;color:'+(col||'#ff6600')+'">'+val+'</div><div style="font-size:.62em;color:#555;letter-spacing:1px">'+lbl+'</div></div>';}
        var newKicks=sinceEvts.filter(function(e){return e.action==='kick'||e.action==='tie_up';}).length;
        var newBans=sinceEvts.filter(function(e){return e.action==='auto_ban'||e.action==='ban_add';}).length;
        sysCard.innerHTML='<div class="section-title" style="cursor:default">&#x1F465; Since Your Last Visit ('+ago+')</div>'+
          '<div style="display:flex;gap:10px;flex-wrap:wrap;padding:10px 16px">'+
          sumBoxS(sinceEvts.length,'TOTAL EVENTS')+
          (newKicks?sumBoxS(newKicks,'KICKS','#ffcc00'):'')+
          (newBans?sumBoxS(newBans,'BANS','#ff2222'):'')+
          '<button class="btn btn-sm" style="align-self:center;border-color:#3a2000;color:#555;font-size:.65em;margin-left:auto" onclick="this.closest(\\'#sys-shift-summary\\').style.display=\\'none\\'">Dismiss</button>'+
          '</div>';
        sysCard.style.display='';
      }
    }
  }catch(e){}

  // Auto-refresh when tab is active
  if(_sysTabTimer)clearTimeout(_sysTabTimer);
  _sysTabTimer=setTimeout(function(){if(_activeTab==='system')loadSystemTab();},30000);
}

// ── Commands tab ──────────────────────────────────────────────
var _allCommands=[];
async function loadCommands(){
  const r=await api('GET','/api/commands');
  if(!r||r.ok===false){document.getElementById('cmd-list').innerHTML='<div class="empty">Failed to load commands.</div>';return;}
  _allCommands=r.commands||[];
  filterCommands();
}
function filterCommands(){
  const q=(document.getElementById('cmd-search')?.value||'').toLowerCase().trim();
  const role=(document.getElementById('cmd-role-filter')?.value||'');
  const visible=_allCommands.filter(function(c){
    if(role&&c.role!==role)return false;
    if(!q)return true;
    return (c.command+' '+(c.args||'')+' '+(c.description||'')).toLowerCase().includes(q);
  });
  const el=document.getElementById('cmd-list');
  if(!el)return;
  if(!visible.length){el.innerHTML='<div class="empty">No matching commands.</div>';return;}
  // Group by category
  const groups={};
  const categoryOrder=[];
  for(const c of visible){
    const cat=c.role==='player'?'Player Commands':(c.category||'Admin');
    if(!groups[cat]){groups[cat]=[];categoryOrder.push(cat);}
    groups[cat].push(c);
  }
  let html='';
  for(const cat of categoryOrder){
    const cmds=groups[cat];
    html+='<div class="cmd-category"><div class="cmd-category-title">'+esc(cat)+' <span style="color:#555;font-weight:normal;font-size:.9em">('+cmds.length+')</span></div><div class="cmd-grid">';
    for(const c of cmds){
      const cmdText=esc(c.command)+(c.args?' <span class="cmd-card-args">'+esc(c.args)+'</span>':'');
      html+='<div class="cmd-card"><div class="cmd-card-command">'+cmdText+'</div><div class="cmd-card-desc">'+esc(c.description)+'</div><span class="cmd-card-role '+c.role+'">'+c.role+'</span></div>';
    }
    html+='</div></div>';
  }
  el.innerHTML=html;
}
/* ── Feature toggles ── */
var _featDirty=false;
function setFeatDirty(){_featDirty=true;var btn=document.getElementById('feat-save-btn');if(btn)btn.disabled=false;}
async function saveFeatures(){
  if(IS_VIEWER){setMsg('feat-msg','err','Read-only access.');return;}
  const body={
    cell_capacity_enabled:document.getElementById('feat-cell-capacity')?.checked??false,
    door_enforcement_enabled:document.getElementById('feat-door-enforcement')?.checked??true,
    warden_dm_relay_enabled:document.getElementById('feat-warden-dm')?.checked??false,
    inmate_profile_enabled:document.getElementById('feat-inmate-profile')?.checked??true,
    release_poll_enabled:document.getElementById('feat-release-poll')?.checked??false,
    release_poll_min_wardens:parseInt(document.getElementById('feat-poll-min-wardens')?.value||'1',10),
    release_poll_duration_minutes:parseInt(document.getElementById('feat-poll-duration')?.value||'5',10),
    quiet_hours:{
      enabled:document.getElementById('feat-quiet-hours')?.checked??false,
      start:document.getElementById('feat-quiet-start')?.value||'22:00',
      end:document.getElementById('feat-quiet-end')?.value||'08:00',
    },
    heatmap_enabled:document.getElementById('feat-heatmap')?.checked??false,
    identity_lookup_enabled:document.getElementById('feat-identity-lookup')?.checked??false,
    identity_lookup_url:document.getElementById('feat-identity-url')?.value?.trim()||'',
    chat_monitor_enabled:document.getElementById('feat-chat-monitor')?.checked??false,
    parole_threshold_minutes:parseInt(document.getElementById('feat-parole-minutes')?.value||'0',10)||0,
    good_time_reward_minutes:parseInt(document.getElementById('feat-goodtime-reward-minutes')?.value||'0',10)||0,
    good_time_reward_hours:parseInt(document.getElementById('feat-goodtime-reward-hours')?.value||'2',10)||2,
  };
  const r=await api('POST','/api/config/features',body);if(!r)return;
  if(r.ok){setMsg('feat-msg','ok','Feature settings saved.');_featDirty=false;var btn=document.getElementById('feat-save-btn');if(btn)btn.disabled=true;}
  else setMsg('feat-msg','err',r.error||'Failed to save.');
}
let _msgDirty=false;
function setMsgDirty(){_msgDirty=true;var btn=document.getElementById('msg-save-btn');if(btn)btn.disabled=false;setSubtabDirty('messages',true);}
async function saveMessages(){
  if(IS_VIEWER){setMsg('msg-cfg-msg','err','Read-only access.');return;}
  const body={
    cell_assigned_message:document.getElementById('msg-cell-assigned')?.value||'',
    cell_violation_warn_message:document.getElementById('msg-cell-violation-warn')?.value||'',
    cell_return_message:document.getElementById('msg-cell-return')?.value||'',
    cell_rejoin_message:document.getElementById('msg-cell-rejoin')?.value||'',
  };
  const r=await api('POST','/api/config/messages',body);if(!r)return;
  if(r.ok){setMsg('msg-cfg-msg','ok','Messages saved.');_msgDirty=false;var btn=document.getElementById('msg-save-btn');if(btn)btn.disabled=true;setSubtabDirty('messages',false);}
  else setMsg('msg-cfg-msg','err',r.error||'Failed to save.');
}
async function loadChatLog(){
  const r=await api('GET','/api/chat-log');if(!r)return;
  const list=document.getElementById('chat-log-list');if(!list)return;
  const msgs=r.chatLog||[];
  if(!msgs.length){list.innerHTML='<div style="color:#555">No chat messages captured yet</div>';return;}
  list.innerHTML=[...msgs].reverse().map(function(m){
    const ts=new Date(m.ts).toLocaleTimeString();
    return '<div style="padding:2px 0;border-bottom:1px solid #181818"><span style="color:#555;font-size:.85em">'+ts+'</span> <span style="color:#ff6600;cursor:pointer" onclick="openPlayerModal('+m.mn+')">'+esc(m.sender)+'</span>: <span style="color:#ddd8d0">'+esc(m.text)+'</span></div>';
  }).join('');
}
async function loadReturnRate(){
  const r=await api('GET','/api/analytics/return-rate');if(!r)return;
  const disp=document.getElementById('return-rate-display');
  const detail=document.getElementById('return-rate-detail');
  if(r.returnRate===null){if(disp)disp.textContent='N/A';if(detail)detail.textContent=r.message||'No data';return;}
  if(disp){disp.textContent=r.returnRate+'%';disp.style.color=r.returnRate>50?'#ff2222':r.returnRate>25?'#ffcc00':'#22dd66';}
  if(detail)detail.textContent=r.returnedCount+' of '+r.kickedCount+' kicked players returned (last '+r.windowDays+' days)';
}
/* ── Quick action bar ── */
function qaBarMn(){return parseInt(document.getElementById('qa-bar-mn')?.value||'0',10);}
async function qaBarKick(){
  const mn=qaBarMn();if(!mn){setMsg('qa-bar-msg','err','Enter member #');return;}
  if(!confirm('Kick #'+mn+'?'))return;
  const r=await api('POST','/api/player/'+mn+'/kick',{});if(!r)return;
  if(r.ok){setMsg('qa-bar-msg','ok','Kicked #'+mn);await loadStatus();}
  else setMsg('qa-bar-msg','err',r.error||'Failed');
}
async function qaBarDetain(){
  const mn=qaBarMn();if(!mn){setMsg('qa-bar-msg','err','Enter member #');return;}
  const reason=prompt('Detain reason (optional):','');
  if(reason===null)return;
  const r=await api('POST','/api/player/'+mn+'/restrain',{reason:reason||undefined});if(!r)return;
  if(r.ok){setMsg('qa-bar-msg','ok','Detained #'+mn);await loadStatus();}
  else setMsg('qa-bar-msg','err',r.error||'Failed');
}
async function qaBarWarn(){
  const mn=qaBarMn();if(!mn){setMsg('qa-bar-msg','err','Enter member #');return;}
  const r=await api('POST','/api/player/'+mn+'/warn',{});if(!r)return;
  if(r.ok)setMsg('qa-bar-msg','ok','Warned #'+mn);
  else setMsg('qa-bar-msg','err',r.error||'Failed');
}
async function qaBarAllow(){
  const mn=qaBarMn();if(!mn){setMsg('qa-bar-msg','err','Enter member #');return;}
  const r=await api('POST','/api/allowlist/add',{memberNumber:mn});if(!r)return;
  if(r.ok){setMsg('qa-bar-msg','ok','Allowlisted #'+mn);await loadStatus();}
  else setMsg('qa-bar-msg','err',r.error||'Failed');
}
async function qaBarBan(){
  const mn=qaBarMn();if(!mn){setMsg('qa-bar-msg','err','Enter member #');return;}
  const reason=prompt('Ban reason (optional):');
  if(reason===null)return;
  if(!confirm('Ban #'+mn+'?'))return;
  const r=await api('POST','/api/banlist/add',{memberNumber:mn,reason:reason||undefined});if(!r)return;
  if(r.ok){setMsg('qa-bar-msg','ok','Banned #'+mn);await loadStatus();}
  else setMsg('qa-bar-msg','err',r.error||'Failed');
}
/* ── Warden DM relay ── */
async function sendWardenDm(mn){
  if(IS_VIEWER)return;
  const input=document.getElementById('dm-modal-text');
  const text=input?.value?.trim();
  if(!text){alert('Enter a message.');return;}
  const r=await api('POST','/api/player/'+mn+'/dm',{text});
  if(r?.ok){input.value='';alert('Message delivered.');}
  else alert('Failed: '+(r?.error||'unknown'));
}
/* ── Command Palette (Ctrl+K) ── */
document.addEventListener('keydown',function(e){
  if((e.ctrlKey||e.metaKey)&&e.key==='k'){e.preventDefault();if(document.getElementById('cmd-palette-modal').style.display==='none')openCmdPalette();else closeCmdPalette();}
  if(e.key==='Escape')closeCmdPalette();
});
function openCmdPalette(){
  document.getElementById('cmd-palette-backdrop').style.display='';
  document.getElementById('cmd-palette-modal').style.display='';
  const input=document.getElementById('cmd-palette-input');
  input.value='';filterCmdPalette('');
  setTimeout(function(){input.focus();},50);
}
function closeCmdPalette(){
  document.getElementById('cmd-palette-backdrop').style.display='none';
  document.getElementById('cmd-palette-modal').style.display='none';
}
function filterCmdPalette(q){
  const lower=q.toLowerCase().trim();
  const cmds=typeof window._PALETTE_CMDS!=='undefined'?window._PALETTE_CMDS:[];
  const filtered=lower?cmds.filter(function(c){return c.toLowerCase().includes(lower);}):cmds;
  const res=document.getElementById('cmd-palette-results');
  if(!filtered.length){res.innerHTML='<div style="color:#555;font-size:.78em;padding:6px">No commands found</div>';return;}
  res.innerHTML=filtered.slice(0,30).map(function(c){return '<button onclick="cmdPaletteSelect(\\''+esc(c)+'\\\')" style="background:transparent;border:1px solid var(--accent-dim);color:var(--text-main);text-align:left;padding:8px 12px;cursor:pointer;font-family:monospace;font-size:.82em;display:block;width:100%;margin-bottom:2px">'+esc(c)+'</button>';}).join('');
}
function cmdPaletteSelect(cmd){
  closeCmdPalette();
  try{navigator.clipboard.writeText(cmd);}catch{}
  const gs=document.getElementById('global-search');
  if(gs){gs.value=cmd.replace('/bot ','');globalSearch(gs.value);}
}
(function buildPaletteCommands(){
  setTimeout(function(){
    const cards=document.querySelectorAll('.cmd-card-command');
    const cmds=[];
    cards.forEach(function(c){
      const arg=c.nextElementSibling;
      cmds.push(c.textContent+(arg&&arg.classList.contains('cmd-card-args')?' '+arg.textContent:''));
    });
    window._PALETTE_CMDS=cmds.length?cmds:['/bot help','/bot release','/bot status','/bot myinfo','/bot appeal','/bot dm','/bot poll'];
  },1000);
})();
/* ── Auto-load return rate on reports tab ── */
setTimeout(function(){if(typeof loadReturnRate==='function')loadReturnRate();},1500);
function copyCommandsMarkdown(){
  const q=(document.getElementById('cmd-search')?.value||'').toLowerCase().trim();
  const role=(document.getElementById('cmd-role-filter')?.value||'');
  const visible=_allCommands.filter(function(c){
    if(role&&c.role!==role)return false;
    if(!q)return true;
    return (c.command+' '+(c.args||'')+' '+(c.description||'')).toLowerCase().includes(q);
  });
  if(!visible.length){alert('No commands to copy.');return;}
  const nl=String.fromCharCode(10);
  const tick=String.fromCharCode(96);
  let md='| Command | Args | Description | Role |'+nl+'|---------|------|-------------|------|'+nl;
  for(const c of visible){
    md+='| '+tick+c.command+tick+' | '+(c.args?tick+c.args+tick:'')+' | '+c.description+' | '+c.role+' |'+nl;
  }
  navigator.clipboard.writeText(md).then(function(){
    const btn=document.querySelector('.cmd-copy-btn');
    if(btn){const orig=btn.textContent;btn.textContent='✓ Copied!';setTimeout(function(){btn.textContent=orig;},2000);}
  }).catch(function(){alert('Copy failed. Check clipboard permissions.');});
}

`;
}
