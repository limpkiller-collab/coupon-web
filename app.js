// app.js — 쿠폰함 화면·물리·이벤트. 로드 순서: config.js -> brands.js -> api.js -> app.js
/* ------------------------------------------------------------
   STATE
   ------------------------------------------------------------ */
var state = {
  tab:'hold',
  openId:null,
  openPanel:null,       // 'extend' | 'balance' | null
  extDraft:{},          // id -> YYYY-MM-DD
  balMode:{},           // id -> 'deduct' | 'set'
  balDraft:{},          // id -> 입력 중 문자열
  addPhoto:null,        // { src, bbox, source }
  aiBusy:false,
  aiDone:false,
  aiAccent:null,        // AI가 제시한 신규 브랜드 대표 컬러
  addAccent:null,       // 등록 시트에서 고른 커스텀 컬러 (#RRGGBB)
  addAccentCustom:false,
  bcMode:'crop',        // 'crop' | 'rebuild'
  aiBarcode:'',         // AI 인식이 돌려준 바코드 번호
  apiStatus:'loading',  // 'ready' | 'loading' | 'auth' | 'error'
  apiError:'',          // 마지막 API 오류 코드
  addId:'',             // 등록 시트의 쿠폰 ID (재시도해도 중복 저장되지 않게)
  saving:false,
  showPhoto:{}          // id -> 원본 사진 펼침
};
var COUPONS = [];
var sheetOpenEl = null;

/* ------------------------------------------------------------
   HELPERS
   ------------------------------------------------------------ */
function $(sel, root){ return (root || document).querySelector(sel); }
function $all(sel, root){ return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
function esc(s){
  return String(s == null ? '' : s)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;').replace(/'/g,'&#39;');
}
function fmtMoney(n){
  var v = Number(n) || 0;
  try { return new Intl.NumberFormat('ko-KR').format(v); }
  catch(e){ return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ','); }
}
function pad2(n){ return (n < 10 ? '0' : '') + n; }
function todayStart(){ var d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
function todayYMD(){ var d = new Date(); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
function parseYMD(s){
  var p = String(s || '').split('-');
  if (p.length !== 3) return null;
  var d = new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  return isNaN(d.getTime()) ? null : d;
}
function validYMD(s){ return /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !!parseYMD(s); }
function daysLeft(expiry){
  var d = parseYMD(expiry);
  if (!d) return 99999;
  return Math.round((d - todayStart()) / 86400000);
}
function prettyDate(s){ return validYMD(s) ? String(s).replace(/-/g, '.') : '—'; }
function addDaysYMD(ymd, n){
  var d = parseYMD(ymd) || todayStart();
  d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function addYearsYMD(ymd, n){
  var d = parseYMD(ymd) || todayStart();
  d.setFullYear(d.getFullYear() + n);
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function baseExpiryFor(ymd){
  if (validYMD(ymd) && daysLeft(ymd) >= 0) return ymd;
  return todayYMD();
}
function ddayFromDate(ymd){
  var d = daysLeft(ymd);
  if (d < 0) return { text:'만료', kind:'dead' };
  if (d === 0) return { text:'D-DAY', kind:'urgent' };
  return { text:'D-' + d, kind: d <= urgentDays() ? 'urgent' : 'calm' };
}
function ddayOf(c){
  if (c.status === 'used') return { text:'사용 완료', kind:'used' };
  return ddayFromDate(c.expiry);
}
function urgentDays(){ return (typeof APP_CONFIG !== 'undefined' && APP_CONFIG.EXPIRY_URGENT_DAYS) || 14; }
function toneOf(c){ return PASS_TONES[c.category] || PASS_TONES['기타']; }
function catColor(c){ return CAT_COLORS[c.category] || CAT_COLORS['기타']; }
function initialOf(s){ s = String(s || '').trim(); return s ? s.charAt(0) : '?'; }
function clampNum(v, lo, hi){ return Math.max(lo, Math.min(hi, v)); }
function digitsOnly(s){ return String(s || '').replace(/[^0-9]/g, ''); }

function findCoupon(id){ for (var i = 0; i < COUPONS.length; i++) if (COUPONS[i].id === id) return COUPONS[i]; return null; }
function remainingOf(c){
  if (c.status === 'used') return 0;
  if (c.isAmountCard) return clampNum(Number(c.balance) || 0, 0, Number(c.amount) || 0);
  return Number(c.amount) || 0;
}
function spentOf(c){
  if (c.status === 'used') return Number(c.amount) || 0;
  if (c.isAmountCard) return Math.max(0, (Number(c.amount) || 0) - (Number(c.balance) || 0));
  return 0;
}
function availableCoupons(){
  // 보유: 사용 가능 + 임박 통합 — D-day 오름차순(14일 이내 임박이 위로)
  return COUPONS.filter(function(c){ return c.status !== 'used' && daysLeft(c.expiry) >= 0; })
    .sort(function(a, b){ return daysLeft(a.expiry) - daysLeft(b.expiry); });
}
function urgentCoupons(){
  return availableCoupons().filter(function(c){ return daysLeft(c.expiry) <= urgentDays(); });
}
function expiredCoupons(){
  return COUPONS.filter(function(c){ return c.status !== 'used' && daysLeft(c.expiry) < 0; })
    .sort(function(a, b){ return String(b.expiry).localeCompare(String(a.expiry)); });
}
function usedCoupons(){
  return COUPONS.filter(function(c){ return c.status === 'used'; })
    .sort(function(a, b){ return String(b.usedAt || '').localeCompare(String(a.usedAt || '')); });
}
function getStats(){
  var avail = availableCoupons();
  var used = usedCoupons();
  var balanceTotal = 0;
  avail.forEach(function(c){ balanceTotal += remainingOf(c); });
  var usedTotal = 0;
  COUPONS.forEach(function(c){ usedTotal += spentOf(c); });
  var faceTotal = 0;
  COUPONS.forEach(function(c){ faceTotal += Number(c.amount) || 0; });
  return {
    totalCount: COUPONS.length,
    availCount: avail.length,
    urgentCount: urgentCoupons().length,
    usedCount: used.length,
    balanceTotal: balanceTotal,
    usedTotal: usedTotal,
    faceTotal: faceTotal,
    usagePct: faceTotal ? Math.round(usedTotal / faceTotal * 100) : 0
  };
}

// 금액이 0 이면 상품 교환권이다
function faceText(c){ return Number(c.amount) ? fmtMoney(c.amount) + '<small>원</small>' : '교환권'; }

/* ------------------------------------------------------------
   CODE 128 (ISO/IEC 15417) — 바코드 SVG 재구축
   ------------------------------------------------------------ */
// Code 128 symbol patterns (11 modules each; index 106 = 13-module Stop)
var C128_PATTERNS = [
  '11011001100','11001101100','11001100110','10010011000','10010001100','10001001100','10011001000','10011000100',
  '10001100100','11001001000','11001000100','11000100100','10110011100','10011011100','10011001110','10111001100',
  '10011101100','10011100110','11001110010','11001011100','11001001110','11011100100','11001110100','11101101110',
  '11101001100','11100101100','11100100110','11101100100','11100110100','11100110010','11011011000','11011000110',
  '11000110110','10100011000','10001011000','10001000110','10110001000','10001101000','10001100010','11010001000',
  '11000101000','11000100010','10110111000','10110001110','10001101110','10111011000','10111000110','10001110110',
  '11101110110','11010001110','11000101110','11011101000','11011100010','11011101110','11101011000','11101000110',
  '11100010110','11101101000','11101100010','11100011010','11101111010','11001000010','11110001010','10100110000',
  '10100001100','10010110000','10010000110','10000101100','10000100110','10110010000','10110000100','10011010000',
  '10011000010','10000110100','10000110010','11000010010','11001010000','11110111010','11000010100','10001111010',
  '10100111100','10010111100','10010011110','10111100100','10011110100','10011110010','11110100100','11110010100',
  '11110010010','11011011110','11011110110','11110110110','10101111000','10100011110','10001011110','10111101000',
  '10111100010','11110101000','11110100010','10111011110','10111101110','11101011110','11110101110','11010000100',
  '11010010000','11010011100','1100011101011'
];
function code128Values(text){
  var s = String(text || '').replace(/[\s-]/g, '');
  var vals, i;
  if (/^(\d\d)+$/.test(s)){
    vals = [105]; // Start C
    for (i = 0; i < s.length; i += 2) vals.push(Number(s.substr(i, 2)));
  } else {
    vals = [104]; // Start B
    for (i = 0; i < s.length; i++){
      var code = s.charCodeAt(i);
      vals.push((code < 32 || code > 126 ? 63 : code) - 32);
    }
  }
  var sum = vals[0];
  for (i = 1; i < vals.length; i++) sum += vals[i] * i;
  vals.push(sum % 103, 106); // checksum, stop
  return vals;
}
function code128Bits(text){
  var vals = code128Values(text);
  var bits = '0000000000';
  for (var j = 0; j < vals.length; j++) bits += C128_PATTERNS[vals[j]];
  return bits + '0000000000';
}
function barcodeSVG(text){
  var bits = code128Bits(text);
  var x = 0, rects = [];
  while (x < bits.length){
    if (bits.charAt(x) === '1'){
      var st = x;
      while (x < bits.length && bits.charAt(x) === '1') x++;
      rects.push('M' + st + ' 0H' + x + 'V40H' + st + 'Z');
    } else { x++; }
  }
  return '<svg class="bc-svg" viewBox="0 0 ' + bits.length + ' 40" preserveAspectRatio="none" shape-rendering="crispEdges" role="img" aria-label="바코드">' +
    '<path d="' + rects.join('') + '" fill="#111111"/></svg>';
}

/* ------------------------------------------------------------
   TOAST / SHEETS
   ------------------------------------------------------------ */
var toastTimer = null;
function toast(msg){
  var t = $('#toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.toggle('is-top', !!sheetOpenEl);
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function(){ t.classList.remove('show'); }, 2200);
}
function showSheet(el){
  if (!el) return;
  if (sheetOpenEl && sheetOpenEl !== el) sheetOpenEl.classList.remove('show');
  sheetOpenEl = el;
  el.classList.add('show');
  $('#scrim').classList.add('show');
  document.documentElement.style.overflow = 'hidden';
  el.scrollTop = 0;
}
function hideSheets(){
  if (sheetOpenEl){ sheetOpenEl.classList.remove('show'); sheetOpenEl = null; }
  $('#scrim').classList.remove('show');
  document.documentElement.style.overflow = '';
}

/* ============================================================
   등록 시트 — 사진 첨부 · AI 자동 인식 · 바코드 크롭/재구축
   ============================================================ */
var ICON_AI = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8V5.5A1.5 1.5 0 0 1 5.5 4H8M16 4h2.5A1.5 1.5 0 0 1 20 5.5V8M20 16v2.5a1.5 1.5 0 0 1-1.5 1.5H16M8 20H5.5A1.5 1.5 0 0 1 4 18.5V16M7.5 12h9"/></svg>';

function openAddSheet(){
  var form = $('#addForm');
  if (!form) return;
  form.reset();
  $('#fErr').hidden = true;
  $('#fErr').textContent = '';
  $('#fExpiry').value = addDaysYMD(todayYMD(), 30);
  $('#fCat').value = '카페';
  state.addPhoto = null;
  state.aiBusy = false;
  state.aiDone = false;
  state.aiAccent = null;
  state.addAccent = null;
  state.addAccentCustom = false;
  state.aiBarcode = '';
  state.bcMode = 'crop';
  state.addId = 'u' + Date.now();
  state.saving = false;
  $('#addSubmit').disabled = false;
  refreshAddUI();
  showSheet($('#addSheet'));
}

function drawCropPreview(){
  if (!state.addPhoto) return;
  var cv = $('#bcCropCanvas');
  if (!cv) return;
  var img = new Image();
  img.onload = function(){
    var b = state.addPhoto.bbox || { x:0.08, y:0.58, w:0.84, h:0.28 };
    var sx = b.x * img.naturalWidth, sy = b.y * img.naturalHeight;
    var sw = b.w * img.naturalWidth, sh = b.h * img.naturalHeight;
    var cx = cv.getContext('2d');
    cx.fillStyle = '#FFFFFF';
    cx.fillRect(0, 0, cv.width, cv.height);
    var scale = Math.min(cv.width / sw, cv.height / sh);
    var dw = sw * scale, dh = sh * scale;
    cx.drawImage(img, sx, sy, sw, sh, (cv.width - dw) / 2, (cv.height - dh) / 2, dw, dh);
  };
  img.src = state.addPhoto.src;
}

function refreshAddUI(){
  var hasPhoto = !!state.addPhoto;
  var thumb = $('#photoThumb');
  if (thumb){ thumb.hidden = !hasPhoto; }
  if (hasPhoto && $('#photoImg')) $('#photoImg').src = state.addPhoto.src;
  if ($('#photoAddTxt')) $('#photoAddTxt').textContent = hasPhoto ? '사진 변경' : '사진 첨부';
  var aiBtn = $('#aiBtn');
  if (aiBtn){
    aiBtn.disabled = !hasPhoto || state.aiBusy;
    aiBtn.innerHTML = state.aiBusy
      ? '<span class="ai-spin"></span><span id="aiBtnTxt">인식 중</span>'
      : ICON_AI + '<span id="aiBtnTxt">' + (state.aiDone ? '다시 인식' : 'AI 자동 인식') + '</span>';
  }
  var bcBox = $('#bcBox');
  if (bcBox) bcBox.hidden = !(hasPhoto && state.aiDone);
  if (hasPhoto && state.aiDone){
    var num = $('#fBarcode') ? ($('#fBarcode').value.trim() || state.aiBarcode) : state.aiBarcode;
    if ($('#bcNum')) $('#bcNum').textContent = num || '번호 없음';
    $all('.seg-btn', bcBox).forEach(function(b){
      var on = b.getAttribute('data-mode') === state.bcMode;
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    var box = $('#bcPreview');
    if (box){
      if (state.bcMode === 'rebuild' && num){
        box.innerHTML = barcodeSVG(num);
      } else {
        box.innerHTML = '<canvas id="bcCropCanvas" width="720" height="150"></canvas>';
        drawCropPreview();
      }
    }
  }
  refreshAddPreview();
}

/* ------------------------------------------------------------
   등록 시트 — 브랜드 입력 실시간 미니 프리뷰 · 커스텀 컬러 스와치
   ------------------------------------------------------------ */
function previewResolve(brand, cat){
  var probe = { brand: brand, category: cat };
  if (state.addAccentCustom && state.addAccent){ probe.accentCustom = true; probe.accentColor = state.addAccent; }
  else if (state.aiAccent && !findBrandPreset(brand)){ probe.accentColor = state.aiAccent; }
  return resolveBrand(probe);
}
function syncSwatches(){
  var picks = $all('[data-act="accent-pick"]');
  var matched = false;
  picks.forEach(function(b){
    var on = !!(state.addAccentCustom && state.addAccent && String(state.addAccent).toUpperCase() === String(b.getAttribute('data-hex')).toUpperCase());
    if (on) matched = true;
    b.classList.toggle('on', on);
    b.setAttribute('aria-pressed', on ? 'true' : 'false');
  });
  var auto = $('[data-act="accent-auto"]');
  if (auto){
    var autoOn = !state.addAccentCustom;
    auto.classList.toggle('on', autoOn);
    auto.setAttribute('aria-pressed', autoOn ? 'true' : 'false');
  }
  var pick = $('.swatch-pick');
  if (pick) pick.classList.toggle('on', !!(state.addAccentCustom && !matched));
  var input = $('#fAccent');
  if (input && state.addAccentCustom && state.addAccent && /^#[0-9a-fA-F]{6}$/.test(state.addAccent)) input.value = state.addAccent;
}
function renderMiniPreview(){
  var box = $('#miniPrev');
  if (!box) return;
  var brandEl = $('#fBrand');
  var catEl = $('#fCat');
  var amtEl = $('#fAmount');
  var brand = brandEl ? brandEl.value.trim() : '';
  var cat = catEl ? (catEl.value || '기타') : '기타';
  var r = previewResolve(brand, cat);
  box.style.setProperty('--p1', r.tone[0]);
  box.style.setProperty('--p2', r.tone[1]);
  var srcTxt = r.source === 'preset'
    ? ('프리셋 · ' + (r.preset ? r.preset.name : '브랜드') + ' ' + r.tone[0])
    : r.source === 'custom' ? ('커스텀 · ' + r.tone[0])
    : r.source === 'ai' ? ('AI 추천 · ' + r.tone[0])
    : ('카테고리 기본 · ' + cat);
  var amtNum = amtEl ? (Number(digitsOnly(amtEl.value)) || 0) : 0;
  box.innerHTML =
    '<span class="mp-mark">' + markInner(r) + '</span>' +
    '<span class="mp-id"><b>' + esc(brand || '브랜드명 입력') + '</b><span>' + esc(srcTxt) + ' · 대비 ' + r.ratio.toFixed(1) + ':1</span></span>' +
    (brand && amtNum > 0 ? '<span class="mp-amt">' + fmtMoney(amtNum) + '<small>원</small></span>' : '');
  var srcLabel = $('#fAccentSrc');
  if (srcLabel){
    srcLabel.textContent = r.source === 'preset' ? '· 프리셋 컬러'
      : r.source === 'custom' ? '· 커스텀 컬러'
      : r.source === 'ai' ? '· AI 추천 컬러'
      : '· 자동';
  }
  syncSwatches();
}
function refreshAddPreview(){ renderMiniPreview(); }

function setPhoto(src, bbox, source){
  state.addPhoto = { src: src, bbox: bbox, source: source };
  state.aiDone = false;
  state.bcMode = 'crop';
  refreshAddUI();
}

function attachPhotoFile(file){
  if (!file) return;
  var reader = new FileReader();
  reader.onload = function(){
    var img = new Image();
    img.onload = function(){
      var sc = Math.min(1, APP_CONFIG.PHOTO_MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
      var cv = document.createElement('canvas');
      cv.width = Math.round(img.naturalWidth * sc);
      cv.height = Math.round(img.naturalHeight * sc);
      var cx = cv.getContext('2d');
      cx.fillStyle = '#FFFFFF';
      cx.fillRect(0, 0, cv.width, cv.height);
      cx.drawImage(img, 0, 0, cv.width, cv.height);
      var q = APP_CONFIG.PHOTO_JPEG_QUALITY;
      var url = cv.toDataURL('image/jpeg', q);
      while (url.length > APP_CONFIG.PHOTO_MAX_CHARS && q > 0.4){ q -= 0.1; url = cv.toDataURL('image/jpeg', q); }
      // 인식 결과에 bbox 가 없을 때는 아래쪽 28% 를 바코드 영역으로 본다
      setPhoto(url, { x:0.08, y:0.58, w:0.84, h:0.28 }, 'file');
    };
    img.onerror = function(){ toast('사진을 열지 못했어요'); };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
}

function runAiParse(){
  if (!state.addPhoto || state.aiBusy) return;
  state.aiBusy = true;
  refreshAddUI();
  var m = /^data:([^;]+);base64,(.*)$/.exec(state.addPhoto.src) || [];
  var mime = m[1] || 'image/jpeg', b64 = m[2] || '';
  CouponApi.call('coupon.parseImage', { image: { mime: mime, dataBase64: b64 } }).then(function(r){
    state.aiBusy = false;
    state.aiDone = true;
    state.aiAccent = (r && r.accentColor) ? r.accentColor : null;
    state.addAccent = null;
    state.addAccentCustom = false;
    state.aiBarcode = (r && r.barcode) ? String(r.barcode) : '';
    if (r && r.bbox) state.addPhoto.bbox = r.bbox;
    $('#fBrand').value = (r && r.brand) || '';
    $('#fCat').value = (r && r.category) || '기타';
    $('#fProduct').value = (r && r.product) || '';
    $('#fAmount').value = (r && r.amount) ? String(r.amount) : '';
    $('#fExpiry').value = (r && r.expiry) || '';
    $('#fBarcode').value = state.aiBarcode;
    ['#fBrand','#fCat','#fProduct','#fAmount','#fExpiry','#fBarcode'].forEach(function(sel){
      var el = $(sel);
      if (!el) return;
      el.classList.remove('filled');
      void el.offsetWidth;
      el.classList.add('filled');
    });
    refreshAddUI();
    toast((r && r.needsReview) ? '사진에서 정보를 채웠어요 · 한 번 확인해 주세요' : '사진에서 정보를 채웠어요');
  }, function(err){
    state.aiBusy = false;
    refreshAddUI();
    if (CouponApi.isAuthError(err)){ hideSheets(); onApiState('auth', err); return; }
    toast(CouponApi.messageFor(err));
  });
}

function makeCropDataURL(photo, w, h, cb){
  if (!photo){ cb(''); return; }
  var img = new Image();
  img.onload = function(){
    var b = photo.bbox || { x:0.08, y:0.58, w:0.84, h:0.28 };
    var cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var cx = cv.getContext('2d');
    cx.fillStyle = '#FFFFFF';
    cx.fillRect(0, 0, w, h);
    var sx = b.x * img.naturalWidth, sy = b.y * img.naturalHeight;
    var sw = b.w * img.naturalWidth, sh = b.h * img.naturalHeight;
    var sc = Math.min(w / sw, h / sh);
    var dw = sw * sc, dh = sh * sc;
    cx.drawImage(img, sx, sy, sw, sh, (w - dw) / 2, (h - dh) / 2, dw, dh);
    cb(cv.toDataURL('image/png'));
  };
  img.onerror = function(){ cb(''); };
  img.src = photo.src;
}

/* ============================================================
   RENDER — 보유 탭 (패스 덱) · 기록 탭
   ============================================================ */
function updateHeader(){
  var s = getStats();
  $('#totalAmt').textContent = fmtMoney(s.balanceTotal);
  $('#cntAvail').textContent = s.availCount;
  $('#cntUrgent').textContent = s.urgentCount;
  $('#cntUsed').textContent = s.usedCount;
  $('#topCount').textContent = '전체 ' + s.totalCount + '장';
}

var ICON_CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="3"/><path d="M4 10h16M8.5 3.8v3.4M15.5 3.8v3.4"/></svg>';
var ICON_WALLET = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8.2A2.2 2.2 0 0 1 6.2 6h11.6A2.2 2.2 0 0 1 20 8.2v8.6a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 16.8z"/><path d="M16 12.5h4v-2h-4a1 1 0 0 0 0 2z"/></svg>';

var PITCH = 86;            // 겹친 스택에서 카드 한 장이 차지하는 두께(px) = .pass-top 높이
var CARD_COLLAPSED = 128;   // 접힌 카드 전체 높이(86 + spacer 42)
var OPEN_GAP = 12;          // 펼친 카드와 다음 카드 사이 간격(px)
var ANCHOR = 0;             // 펼친 카드를 화면 상단에 맞추는 여백(px) + 안전영역(SAFE_TOP)
var SAFE_TOP = 0;           // env(safe-area-inset-top) 실측값 (노취·상태바 영역)
function measureSafeTop(){
  try {
    var d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;padding-top:env(safe-area-inset-top,0px);visibility:hidden;pointer-events:none;';
    document.body.appendChild(d);
    SAFE_TOP = Math.max(0, Math.round(d.getBoundingClientRect().height));
    document.body.removeChild(d);
  } catch(e){ SAFE_TOP = 0; }
}

function passCodeHTML(c){
  var inner = c.barcodePhoto ? '<img class="bc-photo" src="' + esc(c.barcodePhoto) + '" alt="바코드 원본 사진">'
    : (c.barcode ? barcodeSVG(c.barcode) : '');
  var full = state.showPhoto[c.id] && c.image ? '<img class="bc-full" src="' + esc(c.image) + '" alt="쿠폰 원본 사진">' : '';
  return '<div class="pass-code">' + inner + '<div class="pass-num">' + esc(c.barcode || '번호 없음') + '</div>' + full + '</div>';
}

function extendPanelHTML(c){
  var val = state.extDraft[c.id] || baseExpiryFor(c.expiry);
  var base = baseExpiryFor(c.expiry);
  var d = ddayFromDate(val);
  var chips = [30, 90, 365].map(function(n){
    var target = n === 365 ? addYearsYMD(base, 1) : addDaysYMD(base, n);
    var lab = n === 365 ? '+1년' : '+' + n + '일';
    return '<button class="tp-chip' + (val === target ? ' on' : '') + '" type="button" data-act="ext-quick" data-add="' + n + '" data-id="' + esc(c.id) + '">' + lab + '</button>';
  }).join('');
  return '<div class="tool-panel" data-panel="extend">' +
    '<div class="tp-row">' +
      '<input class="tp-input" type="date" data-field="extDate" data-id="' + esc(c.id) + '" value="' + esc(val) + '" min="' + todayYMD() + '" aria-label="새 유효기간">' +
      '<span class="tp-dnew ' + d.kind + '">' + d.text + '</span>' +
    '</div>' +
    '<div class="tp-chips">' + chips + '</div>' +
    '<div class="tp-actions">' +
      '<button class="btn ghost" type="button" data-act="panel-close">취소</button>' +
      '<button class="btn primary" type="button" data-act="ext-save" data-id="' + esc(c.id) + '">저장</button>' +
    '</div>' +
  '</div>';
}

function balancePanelHTML(c){
  var id = esc(c.id);
  var mode = state.balMode[c.id] || 'deduct';
  var val = state.balDraft[c.id] || '';
  var pct = c.amount ? Math.round(clampNum(c.balance / c.amount, 0, 1) * 100) : 0;
  var ph = mode === 'deduct' ? '사용 금액' : '실제 잔액';
  return '<div class="tool-panel" data-panel="balance">' +
    '<div class="bal-sum"><span>잔액</span><b>' + fmtMoney(c.balance) + '원</b><em>/ 액면가 ' + fmtMoney(c.amount) + '원</em></div>' +
    '<div class="pass-track"><i style="width:' + pct + '%"></i></div>' +
    '<div class="seg" role="group" aria-label="잔액 입력 방식">' +
      '<button class="seg-btn' + (mode === 'deduct' ? ' on' : '') + '" type="button" data-act="bal-mode" data-mode="deduct" data-id="' + id + '" aria-pressed="' + (mode === 'deduct' ? 'true' : 'false') + '">사용 금액 차감</button>' +
      '<button class="seg-btn' + (mode === 'set' ? ' on' : '') + '" type="button" data-act="bal-mode" data-mode="set" data-id="' + id + '" aria-pressed="' + (mode === 'set' ? 'true' : 'false') + '">잔액 직접 입력</button>' +
    '</div>' +
    '<div class="bal-row">' +
      '<div class="bal-field"><input class="tp-input" type="text" inputmode="numeric" data-field="balInput" data-id="' + id + '" value="' + esc(val) + '" placeholder="' + ph + '" aria-label="' + ph + '"><span>원</span></div>' +
      '<button class="btn primary" type="button" data-act="bal-apply" data-id="' + id + '">' + (mode === 'deduct' ? '차감' : '저장') + '</button>' +
    '</div>' +
  '</div>';
}

function passHTML(c, idx){
  var d = ddayOf(c);
  var brandLook = resolveBrand(c);
  var tone = brandLook.tone;
  var open = state.openId === c.id;
  var isAmt = !!c.isAmountCard;
  var bal = isAmt ? clampNum(Number(c.balance) || 0, 0, Number(c.amount) || 0) : 0;
  var pct = isAmt && c.amount ? Math.round(bal / c.amount * 100) : 0;
  var baseLabel = c.brand + ' ' + c.product;
  var style = '--p1:' + tone[0] + ';--p2:' + tone[1];
  var amtHTML = isAmt
    ? fmtMoney(bal) + '<small>원</small><em> / ' + fmtMoney(c.amount) + '원</em>'
    : faceText(c);
  var metaRight = c.memo ? '<span>' + esc(c.memo) + '</span>' : '<span>' + esc(c.category) + '</span>';
  var panel = open ? state.openPanel : null;
  var panelHTML = panel === 'extend' ? extendPanelHTML(c) : (panel === 'balance' && isAmt ? balancePanelHTML(c) : '');
  // 상세는 항상 DOM에 두고 grid 0fr -> 1fr로 접고 편다 (재렌더 없이 트랜지션 유지)
  var detail = '<div class="pass-detail-wrap" aria-hidden="' + (open ? 'false' : 'true') + '">' +
    '<div class="pass-detail-inner"><div class="pass-detail">' +
      '<div class="pass-rule"></div>' +
      passCodeHTML(c) +
      '<div class="pass-meta"><span>유효기간 ' + prettyDate(c.expiry) + '</span>' + metaRight + '</div>' +
      '<div class="pass-btns">' +
        (c.barcode ? '<button class="btn primary" type="button" data-act="copy" data-id="' + esc(c.id) + '">바코드 복사</button>' : '') +
        '<button class="btn ghost" type="button" data-act="toggle-status" data-id="' + esc(c.id) + '">사용 완료 처리</button>' +
      '</div>' +
      '<div class="pass-tools">' +
        '<button class="tool-btn' + (panel === 'extend' ? ' on' : '') + '" type="button" data-act="panel" data-panel="extend" data-id="' + esc(c.id) + '" aria-expanded="' + (panel === 'extend' ? 'true' : 'false') + '">' + ICON_CAL + '<span>기한 연장</span></button>' +
        (isAmt ? '<button class="tool-btn' + (panel === 'balance' ? ' on' : '') + '" type="button" data-act="panel" data-panel="balance" data-id="' + esc(c.id) + '" aria-expanded="' + (panel === 'balance' ? 'true' : 'false') + '">' + ICON_WALLET + '<span>잔액 차감</span></button>' : '') +
      '</div>' +
      '<div class="pass-tools">' +
        (c.image ? '<button class="tool-btn" type="button" data-act="photo" data-id="' + esc(c.id) + '" aria-expanded="' + (state.showPhoto[c.id] ? 'true' : 'false') + '"><span>' + (state.showPhoto[c.id] ? '원본 사진 닫기' : '원본 사진') + '</span></button>' : '') +
        '<button class="tool-btn" type="button" data-act="delete" data-id="' + esc(c.id) + '"><span>삭제</span></button>' +
      '</div>' +
      '<div class="pass-panel" data-role="panel">' + panelHTML + '</div>' +
    '</div></div>' +
  '</div>';
  return '<article class="pass' + (open ? ' open' : '') + '" data-id="' + esc(c.id) + '" style="' + style + '">' +
    '<button class="pass-hit" type="button" data-act="toggle-pass" data-id="' + esc(c.id) + '" data-base="' + esc(baseLabel) + '" aria-expanded="' + (open ? 'true' : 'false') + '" aria-label="' + esc(baseLabel) + (open ? ' — 접기' : ' — 펼쳐서 바코드 보기') + '"></button>' +
    '<div class="pass-top">' +
      '<div class="pass-head">' +
        '<span class="pass-mark">' + markInner(brandLook) + '</span>' +
        '<div class="pass-id"><b>' + esc(c.brand) + '</b><span>' + esc(c.category) + '</span></div>' +
        '<span class="pass-badge ' + d.kind + '">' + d.text + '</span>' +
      '</div>' +
      '<div class="pass-main">' +
        '<span class="pass-prod">' + esc(c.product) + '</span>' +
        '<span class="pass-amt">' + amtHTML + '</span>' +
      '</div>' +
      (isAmt ? '<div class="pass-frontbar" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' : '') +
    '</div>' +
    '<div class="pass-spacer" aria-hidden="true"></div>' +
    detail +
  '</article>';
}

function renderHold(){
  var list = availableCoupons();
  if (!list.length){
    return '<div class="empty"><b>담아 둔 쿠폰이 없어요</b></div>';
  }
  if (state.openId && !list.some(function(c){ return c.id === state.openId; })){ state.openId = null; state.openPanel = null; }
  var cards = list.map(function(c, i){ return passHTML(c, i); }).join('');
  return '<div class="deck" id="deck">' + cards + '</div>';
}

function renderRecords(){
  var s = getStats();
  var used = usedCoupons();
  var sClassName = 'records';
  function row(c, right, actions){
    var look = resolveBrand(c);
    return '<div class="rec-item" style="--p1:' + look.tone[0] + ';--p2:' + look.tone[1] + '">' +
      '<span class="rec-mark">' + markInner(look) + '</span>' +
      '<div class="rec-txt"><b>' + esc(c.brand) + '</b><span>' + esc(c.product) + '</span></div>' +
      '<div class="rec-right"><b>' + faceText(c) + '</b><span>' + right + '</span></div>' +
      '<div class="rec-actions">' + actions + '</div>' +
    '</div>';
  }
  function btn(act, c, label){ return '<button class="rec-btn" type="button" data-act="' + act + '" data-id="' + esc(c.id) + '">' + label + '</button>'; }
  var rows = used.map(function(c){
    return row(c, prettyDate(c.usedAt || c.expiry) + ' 사용', btn('toggle-status', c, '되돌리기') + btn('delete', c, '삭제'));
  }).join('');
  var expired = expiredCoupons();
  var expiredRows = expired.map(function(c){
    return row(c, prettyDate(c.expiry) + ' 만료',
      '<input class="rec-date" type="date" data-field="extDate" data-id="' + esc(c.id) + '" value="' + esc(state.extDraft[c.id] || '') + '" min="' + todayYMD() + '" aria-label="새 유효기간">' +
      btn('ext-save', c, '연장') + btn('delete', c, '삭제'));
  }).join('');
  return '<section class="' + sClassName + '">' +
    '<div class="rec-stats">' +
      '<div class="rec-k">총 사용액</div>' +
      '<b class="rec-big">' + fmtMoney(s.usedTotal) + '<small>원</small></b>' +
      '<div class="rec-bar"><i style="width:' + s.usagePct + '%"></i></div>' +
      '<div class="rec-grid">' +
        '<div><span>사용률</span><b>' + s.usagePct + '%</b></div>' +
        '<div><span>잔액 합계</span><b>' + fmtMoney(s.balanceTotal) + '원</b></div>' +
      '</div>' +
    '</div>' +
    '<div class="rec-head"><h2>사용 완료</h2><em>' + used.length + '장</em></div>' +
    '<div class="rec-list">' + (rows || '<div class="empty"><b>사용한 쿠폰이 없어요</b></div>') + '</div>' +
    (expired.length ? '<div class="rec-head"><h2>만료</h2><em>' + expired.length + '장</em></div><div class="rec-list">' + expiredRows + '</div>' : '') +
  '</section>';
}

function renderView(){
  var view = $('#view');
  if (!view) return;
  if (state.apiStatus !== 'ready'){
    // 로딩 · 인증 실패 · 오류 상태
    view.innerHTML = renderApiStatus();
    return;
  }
  view.innerHTML = state.tab === 'records' ? renderRecords() : renderHold();
  if (state.tab === 'records') return;
  layoutDeck();
  measureWallet();
  walletRun();
}

/* ============================================================
   기록 탭 · 카드 액션 — 겹침 스택 레이아웃 + 펼침/접힘
   ============================================================ */
function deckCard(id){
  return document.querySelector('.pass[data-id="' + id + '"]');
}

/* 카드의 상태(.open·aria·배지·금액·패널)만 DOM에 반영 — 카드 뼈대는 재렌더하지 않는다 */
function syncPassOpen(){
  var cards = $all('.pass');
  for (var i = 0; i < cards.length; i++){
    var cid = cards[i].getAttribute('data-id');
    var open = cid === state.openId;
    var c = findCoupon(cid);
    cards[i].classList.toggle('open', open);
    var hit = cards[i].querySelector('.pass-hit');
    if (hit){
      hit.setAttribute('aria-expanded', open ? 'true' : 'false');
      hit.setAttribute('aria-label', (hit.getAttribute('data-base') || '') + (open ? ' — 접기' : ' — 펼쳐서 바코드 보기'));
    }
    var wrap = cards[i].querySelector('.pass-detail-wrap');
    if (wrap) wrap.setAttribute('aria-hidden', open ? 'false' : 'true');
    if (c){
      var dd = ddayOf(c);
      var badge = cards[i].querySelector('.pass-badge');
      if (badge){ badge.className = 'pass-badge ' + dd.kind; badge.textContent = dd.text; }
      if (c.isAmountCard){
        var bal = clampNum(Number(c.balance) || 0, 0, Number(c.amount) || 0);
        var amtEl = cards[i].querySelector('.pass-amt');
        if (amtEl) amtEl.innerHTML = fmtMoney(bal) + '<small>원</small><em> / ' + fmtMoney(c.amount) + '원</em>';
        var fb = cards[i].querySelector('.pass-frontbar i');
        if (fb && c.amount) fb.style.width = Math.round(bal / c.amount * 100) + '%';
      }
      var metaFirst = cards[i].querySelector('.pass-meta span');
      if (metaFirst) metaFirst.textContent = '유효기간 ' + prettyDate(c.expiry);
    }
    var panelEl = cards[i].querySelector('[data-role="panel"]');
    if (panelEl){
      var html = '';
      if (open && c && state.openPanel === 'extend') html = extendPanelHTML(c);
      else if (open && c && state.openPanel === 'balance' && c.isAmountCard) html = balancePanelHTML(c);
      panelEl.innerHTML = html;
    }
    $all('.tool-btn[data-panel]', cards[i]).forEach(function(tb){
      var on = open && state.openPanel === tb.getAttribute('data-panel');
      tb.classList.toggle('on', on);
      tb.setAttribute('aria-expanded', on ? 'true' : 'false');
    });
  }
}

/* v1 방식 겹침 스택 레이아웃
   접힌 카드: top = i * PITCH(86) -> 카드 높이 128px의 42px가 다음 카드 밑에 겹친다
   펼친 카드: 실측 높이(top 86 + 상세 scrollHeight)만큼 아래 카드들을 밀어 내린다 */
function layoutDeck(){
  var deck = document.getElementById('deck');
  if (!deck) return { tops:[], heights:[] };
  var cards = $all('.pass', deck);
  var n = cards.length;
  var tops = [], heights = [];
  var y = 0;
  for (var i = 0; i < n; i++){
    var card = cards[i];
    var open = card.getAttribute('data-id') === state.openId;
    tops.push(y);
    var h;
    if (open){
      var topEl = card.querySelector('.pass-top');
      var inner = card.querySelector('.pass-detail-inner');
      h = (topEl ? topEl.offsetHeight : PITCH) + (inner ? inner.scrollHeight : 0);
      y = y + h + OPEN_GAP;
    } else {
      h = CARD_COLLAPSED;
      y = y + PITCH;
    }
    heights.push(h);
  }
  var maxBottom = 0;
  for (var k = 0; k < n; k++){
    var crd = cards[k];
    var isOpen = crd.getAttribute('data-id') === state.openId;
    crd.style.top = tops[k] + 'px';
    crd.style.zIndex = isOpen ? 60 : (k + 2);   // 아래로 갈수록 위에 얽힌다 · 펼친 카드는 스택 꼭대기
    if (tops[k] + heights[k] > maxBottom) maxBottom = tops[k] + heights[k];
  }
  // 펼친 카드가 있을 땐 아래쪽에 빈 여유를 두어 카드를 화면 맨 위까지 끌어올릴 수 있게 한다
  var tail = state.openId ? Math.round((window.innerHeight || 844) * 0.34) : Math.round((window.innerHeight || 844) * 0.18);
  deck.style.height = (maxBottom + tail) + 'px';
  return { tops:tops, heights:heights };
}

function scrollDeckCardToTop(idx){
  var deck = document.getElementById('deck');
  if (!deck) return;
  var cards = $all('.pass', deck);
  var card = cards[idx];
  if (!card) return;
  var id = card.getAttribute('data-id');
  // deck 높이가 트랜지션으로 자라는 동안엔 문서 길이(=스크롤 한계)가 짧으므로
  // 잔개 뒤 몇 번 더 맞춰 준다. 펌친 카드가 바뀌면 중단.
  function align(){
    if (state.openId !== id) return;
    var deckDoc = deck.getBoundingClientRect().top + (window.pageYOffset || 0);
    var cardTop = parseFloat(card.style.top) || 0;
    var targetY = Math.max(0, deckDoc + cardTop - (ANCHOR + SAFE_TOP));
    if (Math.abs((window.pageYOffset || 0) - targetY) < 4) return;
    window.scrollTo({ top: targetY, behavior:'smooth' });
  }
  align();
  [140, 480, 640].forEach(function(ms){ setTimeout(align, ms); });
}

function togglePass(id){
  var next = state.openId === id ? null : id;
  state.openId = next;
  state.openPanel = null;
  syncPassOpen();
  layoutDeck();
  measureWallet();
  walletRun();
  if (next && wallet.cards.length){
    var idx = -1;
    for (var i = 0; i < wallet.cards.length; i++){
      if (wallet.cards[i].getAttribute('data-id') === next) idx = i;
    }
    if (idx >= 0) scrollDeckCardToTop(idx);
  }
}
function togglePanel(id, which){
  if (state.openId !== id) return;
  state.openPanel = state.openPanel === which ? null : which;
  if (which === 'extend' && !state.extDraft[id]) state.extDraft[id] = baseExpiryFor(findCoupon(id).expiry);
  refreshOpenCard();
}
/* 열린 카드의 패널만 교체하고 높이/레이아웃을 다시 맞춘다 (재렌더 없이 트랜지션 유지) */
function refreshOpenCard(){
  syncPassOpen();
  updateHeader();
  syncSidebar();
  layoutDeck();
  measureWallet();
  walletRun();
}
function setExtQuick(id, add){
  var c = findCoupon(id);
  if (!c) return;
  // +1년 등 원터치 값은 현재 만료일 기준으로 계산
  var base = baseExpiryFor(c.expiry);
  var target = add === 365 ? addYearsYMD(base, 1) : addDaysYMD(base, add);
  state.extDraft[id] = target;
  refreshOpenCard();
}
function saveExtend(id){
  var c = findCoupon(id);
  if (!c) return;
  var val = state.extDraft[id] || '';
  var input = document.querySelector('[data-field="extDate"][data-id="' + id + '"]');
  if (input && validYMD(input.value)) val = input.value;
  if (!validYMD(val)){ toast('날짜를 선택해 주세요'); return; }
  if (daysLeft(val) < 0){ toast('오늘 이후 날짜를 선택해 주세요'); return; }
  var wasUrgent = ddayOf(c).kind === 'urgent';
  c.expiry = val;
  c.extendedAt = todayYMD();
  apiAfterChange('coupon.extend', { id: id, newExpiry: val });
  delete state.extDraft[id];
  state.openPanel = null;
  var d = ddayOf(c);
  if (state.tab === 'records') renderAll(); else refreshOpenCard();
  if (wasUrgent && d.kind !== 'urgent') toast(prettyDate(val) + '까지 연장했어요');
  else toast(prettyDate(val) + '까지 연장했어요 · ' + d.text);
}
function setBalMode(id, mode){
  state.balMode[id] = mode === 'set' ? 'set' : 'deduct';
  state.balDraft[id] = '';
  refreshOpenCard();
}
function applyBalance(id){
  var c = findCoupon(id);
  if (!c || !c.isAmountCard) return;
  var input = document.querySelector('[data-field="balInput"]');
  var raw = input ? input.value : (state.balDraft[id] || '');
  var val = Number(digitsOnly(raw));
  if (!digitsOnly(raw).length){ toast('금액을 입력해 주세요'); return; }
  var mode = state.balMode[id] || 'deduct';
  if (mode === 'deduct'){
    if (val <= 0){ toast('1원 이상 입력해 주세요'); return; }
    if (val > c.balance){ toast('잔액보다 많아요'); return; }
    c.balance = c.balance - val;
    state.balDraft[id] = '';
    apiAfterChange('coupon.balance', { id: id, mode:'deduct', value: val });
    if (c.balance <= 0){
      c.balance = 0;
      c.status = 'used';
      c.usedAt = todayYMD();
      state.openId = null; state.openPanel = null;
      renderAll();
      toast('잔액이 0원이라 사용 완료로 옮겼어요');
      return;
    }
    refreshOpenCard();
    toast(fmtMoney(val) + '원을 차감했어요 · 잔액 ' + fmtMoney(c.balance) + '원');
  } else {
    if (val > c.amount){ toast('액면가보다 클 수 없어요'); return; }
    c.balance = val;
    state.balDraft[id] = '';
    apiAfterChange('coupon.balance', { id: id, mode:'set', value: val });
    if (c.balance <= 0){
      c.balance = 0;
      c.status = 'used';
      c.usedAt = todayYMD();
      state.openId = null; state.openPanel = null;
      renderAll();
      toast('잔액이 0원이라 사용 완료로 옮겼어요');
      return;
    }
    refreshOpenCard();
    toast('잔액을 ' + fmtMoney(c.balance) + '원으로 바꿨어요');
  }
}
function toggleStatus(id){
  var c = findCoupon(id);
  if (!c) return;
  if (c.status === 'used'){
    c.status = 'available';
    delete c.usedAt;
    apiAfterChange('coupon.restore', { id: id });
    toast('사용 가능한 쿠폰으로 되돌렸어요');
  } else {
    c.status = 'used';
    c.usedAt = todayYMD();
    apiAfterChange('coupon.use', { id: id });
    toast('사용 완료로 표시했어요');
    state.openId = null; state.openPanel = null;
  }
  renderAll();
}
function deleteCoupon(id){
  var c = findCoupon(id);
  if (!c || !window.confirm(c.brand + ' ' + c.product + '\n이 쿠폰을 삭제할까요? 되돌릴 수 없어요.')) return;
  COUPONS = COUPONS.filter(function(x){ return x.id !== id; });
  if (state.openId === id){ state.openId = null; state.openPanel = null; }
  apiAfterChange('coupon.delete', { id: id });
  renderAll();
  toast('삭제했어요');
}
function legacyCopy(text){
  try {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-999px';
    ta.style.left = '-999px';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    var ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return !!ok;
  } catch(e){ return false; }
}
function copyBarcode(id){
  var c = findCoupon(id);
  if (!c) return;
  var text = String(c.barcode || '');
  function done(ok){ toast(ok ? '바코드 번호를 복사했어요' : '복사하지 못했어요. 번호를 직접 선택해 주세요'); }
  if (navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(text).then(function(){ done(true); }, function(){ done(legacyCopy(text)); });
  } else {
    done(legacyCopy(text));
  }
}

function submitAdd(e){
  e.preventDefault();
  if (state.saving) return;
  var err = $('#fErr');
  function fail(msg, sel){ err.textContent = msg; err.hidden = false; if (sel) $(sel).focus(); }
  err.hidden = true;
  var brand = $('#fBrand').value.trim();
  var product = $('#fProduct').value.trim();
  if (!brand) return fail('브랜드를 입력해 주세요.', '#fBrand');
  if (!product) return fail('상품명을 입력해 주세요.', '#fProduct');
  var expiry = $('#fExpiry').value;
  if (!validYMD(expiry)) return fail('유효기간을 선택해 주세요.', '#fExpiry');
  var amount = Number(digitsOnly($('#fAmount').value)) || 0;
  var isAmount = $('#fIsAmount').checked;
  if (isAmount && !amount) return fail('금액권은 금액을 입력해 주세요.', '#fAmount');
  var bc = $('#fBarcode').value.replace(/\s/g, '');
  if (bc && !/^[0-9-]{8,24}$/.test(bc)) return fail('바코드 번호는 숫자와 - 로 8~24자리예요.', '#fBarcode');
  var photo = state.addPhoto;
  var useCrop = !!(state.aiDone && state.bcMode === 'crop' && photo);
  var accent = '';
  var accentCustom = false;
  if (state.addAccentCustom && state.addAccent){ accent = state.addAccent; accentCustom = true; }
  else if (!findBrandPreset(brand) && state.aiAccent){ accent = state.aiAccent; }
  var coupon = {
    id: state.addId, brand: brand, category: $('#fCat').value || '기타', product: product, amount: amount,
    expiry: expiry, barcode: bc, status: 'available', memo: $('#fMemo').value.trim(),
    isAmountCard: isAmount, barcodeClean: !useCrop, barcodePhoto: '',
    accentColor: accent, accentCustom: accentCustom
  };
  if (isAmount) coupon.balance = amount;
  if (photo) coupon.photo = photo.src;
  state.saving = true;
  $('#addSubmit').disabled = true;
  function send(){
    CouponApi.call('coupon.save', { coupon: coupon }).then(function(){
      state.saving = false;
      if (coupon.photo){ coupon.image = coupon.photo; delete coupon.photo; }
      COUPONS = COUPONS.filter(function(x){ return x.id !== coupon.id; }).concat([coupon]);
      hideSheets();
      state.tab = 'hold';
      state.openId = null;
      state.openPanel = null;
      renderAll();
      window.scrollTo(0, 0);
      toast('쿠폰을 담았어요');
    }, function(error){
      state.saving = false;
      $('#addSubmit').disabled = false;
      if (CouponApi.isAuthError(error)) fail('로그인 시간이 지났어요. 화면을 닫고 다시 로그인해 주세요.');
      else fail(CouponApi.messageFor(error));
    });
  }
  if (useCrop) makeCropDataURL(photo, 480, 100, function(url){ coupon.barcodePhoto = url || ''; send(); });
  else send();
}

/* ============================================================
   WALLET PHYSICS — 겹침 스택 물리 (스크롤·스와이프·당김)
   · pull-down(터치)·오버스크롤(휠): 스택이 부채꼴로 벌어졌다 스프링으로 복귀
   · 스크롤 중: 방향에 따라 살짝 모이거나(아래) 벌어졌다(위) 멈추면 제자리
   transform(translate3d/scale)만 건드리므로 top 트랜지션(펼침)과 충돌 없음
   ============================================================ */
var wallet = {
  cards:[], ty:[], tyv:[], sc:[], scv:[],
  spread:0, spreadTarget:0, spreadVel:0, pulling:false,
  energy:0, energyVel:0, dir:0,
  raf:0, tickReq:0, wheelTimer:0, lastY:0
};
var PULL_MAX = 16;   // 당겼을 때 카드 1장당 추가로 벌어지는 간격(px)

function measureWallet(){
  var deck = document.getElementById('deck');
  wallet.cards = deck ? $all('.pass', deck) : [];
  wallet.ty = []; wallet.tyv = []; wallet.sc = []; wallet.scv = [];
  wallet.spread = 0; wallet.spreadTarget = 0; wallet.spreadVel = 0; wallet.pulling = false;
  wallet.energy = 0; wallet.energyVel = 0; wallet.dir = 0;
  wallet.lastY = window.pageYOffset || 0;
  for (var i = 0; i < wallet.cards.length; i++){
    wallet.ty.push(0); wallet.tyv.push(0); wallet.sc.push(1); wallet.scv.push(0);
    wallet.cards[i].style.transform = 'translate3d(0,0px,0) scale(1)';
  }
}

function walletStep(dt){
  if (state.tab !== 'hold') return false;
  var cards = wallet.cards;
  if (!cards.length) return false;
  var active = false;
  // 당김(spread) — 끌고 있는 동안은 따라가고, 놓으면 스프링(약간의 오버슈트)으로 복귀
  if (wallet.pulling){
    wallet.spread += (wallet.spreadTarget - wallet.spread) * (1 - Math.pow(1 - 0.34, dt));
    if (Math.abs(wallet.spreadTarget - wallet.spread) < 0.05) wallet.spread = wallet.spreadTarget;
    active = true;
  } else {
    var sa = (0 - wallet.spread) * 0.19;
    wallet.spreadVel = (wallet.spreadVel + sa * dt) * Math.pow(0.78, dt);
    wallet.spread += wallet.spreadVel * dt;
    if (Math.abs(wallet.spread) < 0.02 && Math.abs(wallet.spreadVel) < 0.04){ wallet.spread = 0; wallet.spreadVel = 0; }
    else active = true;
  }
  // 스크롤 에너지 — 0으로 스프링 복귀
  var ea = (0 - wallet.energy) * 0.13;
  wallet.energyVel = (wallet.energyVel + ea * dt) * Math.pow(0.80, dt);
  wallet.energy += wallet.energyVel * dt;
  if (Math.abs(wallet.energy) < 0.002 && Math.abs(wallet.energyVel) < 0.003){ wallet.energy = 0; wallet.energyVel = 0; }
  else active = true;

  var spScale = (wallet.spread / PULL_MAX) * 0.015;
  for (var i = 0; i < cards.length; i++){
    var card = cards[i];
    if (!card.isConnected){ active = true; continue; }
    var open = card.classList.contains('open');
    var targetTy = 0, targetSc = 1;
    if (!open){
      targetTy = wallet.spread * (i * 0.9 + 0.4) + wallet.energy * wallet.dir * (i * 3.2);
      targetSc = 1 - spScale - Math.abs(wallet.energy) * 0.006;
    }
    var ty = wallet.ty[i] == null ? targetTy : wallet.ty[i];
    var tyv = wallet.tyv[i] || 0;
    var sc = wallet.sc[i] == null ? targetSc : wallet.sc[i];
    var scv = wallet.scv[i] || 0;
    var a = (targetTy - ty) * 0.16;
    tyv = (tyv + a * dt) * Math.pow(0.79, dt);
    ty += tyv * dt;
    if (Math.abs(targetTy - ty) < 0.02 && Math.abs(tyv) < 0.04){ ty = targetTy; tyv = 0; } else active = true;
    var b = (targetSc - sc) * 0.16;
    scv = (scv + b * dt) * Math.pow(0.79, dt);
    sc += scv * dt;
    if (Math.abs(targetSc - sc) < 0.0002 && Math.abs(scv) < 0.0004){ sc = targetSc; scv = 0; } else active = true;
    wallet.ty[i] = ty; wallet.tyv[i] = tyv; wallet.sc[i] = sc; wallet.scv[i] = scv;
    card.style.transform = 'translate3d(0,' + ty.toFixed(2) + 'px,0) scale(' + sc.toFixed(4) + ')';
  }
  return active;
}

function walletRun(){
  if (wallet.raf) return;
  var last = 0;
  function step(now){
    wallet.raf = 0;
    var dt = last ? Math.min(34, now - last) / 16.67 : 1;
    last = now;
    var active = walletStep(dt);
    if (active) wallet.raf = requestAnimationFrame(step);
  }
  wallet.raf = requestAnimationFrame(step);
}

function requestWalletTick(){
  if (wallet.tickReq) return;
  wallet.tickReq = requestAnimationFrame(function(){ wallet.tickReq = 0; walletStep(0); });
}

/* 스크롤 — 방향에 따라 카드가 살짝 벌어지거나 모이고, 멈추면 스프링으로 제자리 */
function onWalletScroll(){
  if (state.tab !== 'hold') return;
  var y = window.pageYOffset || 0;
  var dy = y - wallet.lastY;
  wallet.lastY = y;
  if (Math.abs(dy) >= 1){
    wallet.dir = dy > 0 ? 1 : -1;   // 아래로 스크롤=모임, 위로 스크롤=벌어짐
    wallet.energy = clampNum(wallet.energy + Math.abs(dy) / 110, -0.25, 1);
    walletRun();
  }
}

/* 터치 pull-down — 화면 맨 위에서 아래로 끌면 스택이 부채꼴로 벌어졌다 스프링 복귀 */
function bindWalletPull(){
  var view = $('#view');
  if (!view) return;
  var startY = 0, startX = 0, tracking = false, deciding = false;
  view.addEventListener('touchstart', function(e){
    tracking = false; deciding = false;
    if (state.tab !== 'hold' || e.touches.length !== 1) return;
    if ((window.pageYOffset || 0) > 1 || state.openId) return;
    startY = e.touches[0].clientY; startX = e.touches[0].clientX;
    tracking = true;
  }, { passive:true });
  view.addEventListener('touchmove', function(e){
    if (!tracking) return;
    var dy = e.touches[0].clientY - startY;
    var dx = e.touches[0].clientX - startX;
    if (!deciding){
      if (Math.abs(dy) + Math.abs(dx) < 6) return;
      deciding = true;
      if (!(dy > 0 && Math.abs(dy) > Math.abs(dx))){ tracking = false; return; }
    }
    if (dy > 0 && (window.pageYOffset || 0) <= 1){
      if (e.cancelable) e.preventDefault();
      wallet.pulling = true;
      wallet.spreadTarget = Math.min(PULL_MAX, Math.pow(dy, 0.92) * 0.42);
      walletRun();
    } else {
      tracking = false;
    }
  }, { passive:false });
  function endPull(){
    tracking = false;
    deciding = false;
    if (wallet.pulling){
      wallet.pulling = false;
      wallet.spreadTarget = 0;
      wallet.spreadVel = 0.55;
      walletRun();
    }
  }
  view.addEventListener('touchend', endPull);
  view.addEventListener('touchcancel', endPull);
}

/* 휠·트랙패드 — 맨 위에서 위로 당기는 오버스크롤도 같은 스프링으로 벌어졌다 복귀 */
function bindWalletWheel(){
  window.addEventListener('wheel', function(e){
    if (state.tab !== 'hold' || state.openId) return;
    var y = window.pageYOffset || 0;
    if (y <= 0 && e.deltaY < 0){
      if (e.cancelable) e.preventDefault();
      wallet.pulling = true;
      wallet.spreadTarget = Math.min(PULL_MAX, wallet.spreadTarget + (-e.deltaY) * 0.05);
      walletRun();
      clearTimeout(wallet.wheelTimer);
      wallet.wheelTimer = setTimeout(function(){
        if (!wallet.pulling) return;
        wallet.pulling = false;
        wallet.spreadTarget = 0;
        wallet.spreadVel = 0.55;
        walletRun();
      }, 170);
    }
  }, { passive:false });
}

/* ============================================================
   SIDEBAR · CAPSULE TAB · THEME · BOOT
   ============================================================ */
function syncSidebar(){
  var sb = document.getElementById('sidebar');
  if (!sb) return;
  var s = getStats();
  function setTxt(id, val){ var el = document.getElementById(id); if (el) el.textContent = val; }
  setTxt('sbCntHold', s.availCount);
  setTxt('sbCntUsed', s.usedCount);
  setTxt('sbTotal', fmtMoney(s.balanceTotal) + '원');
  setTxt('sbCount', '전체 ' + s.totalCount + '장');
  $all('.sb-item', sb).forEach(function(b){
    if (b.getAttribute('data-sb') === state.tab) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  });
}
function initSidebar(){
  var sb = document.getElementById('sidebar');
  if (!sb) return;
  sb.addEventListener('click', function(e){
    var b = e.target && e.target.closest ? e.target.closest('[data-sb]') : null;
    if (!b) return;
    var act = b.getAttribute('data-sb');
    if (act === 'add'){ openAddSheet(); return; }
    if (state.tab !== act) switchTab(act);
  });
}

function renderAll(){
  updateHeader();
  renderView();
  if (window.__capsuleSelect) window.__capsuleSelect(state.tab);
  syncSidebar();
}
function switchTab(tab){
  if (state.tab === tab) return;
  state.tab = tab;
  state.openId = null;
  state.openPanel = null;
  state.balDraft = {}; state.extDraft = {};
  renderAll();
  window.scrollTo(0, 0);
  wallet.lastY = 0; wallet.energy = 0; wallet.energyVel = 0;
  requestWalletTick();
}

function initSharedEvents(){
  var scrim = $('#scrim');
  if (scrim) scrim.addEventListener('click', hideSheets);
  var form = $('#addForm');
  if (form) form.addEventListener('submit', submitAdd);
  var fileInput = $('#photoInput');
  if (fileInput) fileInput.addEventListener('change', function(){
    var f = this.files && this.files[0];
    attachPhotoFile(f);
    this.value = '';
  });
  document.addEventListener('keydown', function(e){
    if (e.key === 'Escape' && sheetOpenEl) hideSheets();
  });
  document.addEventListener('input', function(e){
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var field = t.getAttribute('data-field');
    var id = t.getAttribute('data-id');
    if (field === 'balInput' && id){ state.balDraft[id] = t.value; }
    if (t.id === 'fBrand' || t.id === 'fAmount'){
      if (t.id === 'fBrand' && state.aiAccent) state.aiAccent = null;
      refreshAddPreview();
    }
    if (t.id === 'fAccent'){
      state.addAccent = t.value;
      state.addAccentCustom = true;
      refreshAddPreview();
    }
  });
  document.addEventListener('change', function(e){
    var t = e.target;
    if (!t || !t.getAttribute) return;
    var field = t.getAttribute('data-field');
    var id = t.getAttribute('data-id');
    if (field === 'extDate' && id){
      state.extDraft[id] = t.value;
      refreshOpenCard();
    }
    if (t.id === 'fCat') refreshAddPreview();
  });
  document.addEventListener('click', function(e){
    var t = e.target && e.target.closest ? e.target.closest('[data-act]') : null;
    if (!t) return;
    var act = t.getAttribute('data-act');
    var id = t.getAttribute('data-id');
    if (act === 'close-sheet'){ hideSheets(); return; }
    if (act === 'pick-photo'){ if ($('#photoInput')) $('#photoInput').click(); return; }
    if (act === 'ai-parse'){ runAiParse(); return; }
    if (act === 'bc-mode'){
      state.bcMode = t.getAttribute('data-mode') === 'rebuild' ? 'rebuild' : 'crop';
      refreshAddUI();
      return;
    }
    if (act === 'accent-auto'){ state.addAccent = null; state.addAccentCustom = false; refreshAddPreview(); return; }
    if (act === 'accent-pick'){ state.addAccent = t.getAttribute('data-hex'); state.addAccentCustom = true; refreshAddPreview(); return; }
    if (act === 'toggle-pass'){ togglePass(id); return; }
    if (act === 'copy'){ copyBarcode(id); return; }
    if (act === 'delete'){ deleteCoupon(id); return; }
    if (act === 'photo'){
      state.showPhoto[id] = !state.showPhoto[id];
      renderView();
      // 사진이 다 읽힌 뒤 높이를 다시 재야 아래 카드와 겹치지 않는다 (CSP 때문에 onload 속성은 못 쓴다)
      $all('.bc-full').forEach(function(img){ img.addEventListener('load', function(){ layoutDeck(); }); });
      return;
    }
    if (act === 'toggle-status'){ toggleStatus(id); return; }
    if (act === 'panel'){ togglePanel(id, t.getAttribute('data-panel')); return; }
    if (act === 'panel-close'){ state.openPanel = null; refreshOpenCard(); return; }
    if (act === 'ext-quick'){ setExtQuick(id, Number(t.getAttribute('data-add'))); return; }
    if (act === 'ext-save'){ saveExtend(id); return; }
    if (act === 'bal-mode'){ setBalMode(id, t.getAttribute('data-mode')); return; }
    if (act === 'bal-apply'){ applyBalance(id); return; }
    if (act === 'api-retry'){ loadFromApi(); return; }
  });
  window.addEventListener('scroll', onWalletScroll, { passive:true });
  window.addEventListener('resize', function(){ measureWallet(); walletRun(); });
}

/* 하단 캡슐탭 — 3슬롯 표준 스펙 (Pointer Events + rAF lerp/spring) */
(function(){
  var bar = document.getElementById('capsuleTab');
  if (!bar) return;
  var capsule = document.getElementById('ctCapsule');
  var lens = document.getElementById('ctLens');
  var slots = Array.prototype.slice.call(bar.querySelectorAll('.ct-slot'));
  var TAB_BY_SLOT = ['hold', 'add', 'records'];
  var SLOT_BY_TAB = { hold:0, records:2 };
  var activeSlot = 0;
  var centers = [], widths = [];
  var slotW = 64, capW = 58, lensW = 66;
  var lensX = 0, lensTarget = 0, vel = 0;
  var mode = 'idle';
  var springTarget = 0, springCb = null;
  var press = null;
  var rafId = null, lastTs = 0;
  var hideTimer = null;

  function nearestSlot(x){
    var best = 0, bestD = Infinity;
    for (var i = 0; i < centers.length; i++){
      var d = Math.abs(x - centers[i]);
      if (d < bestD){ bestD = d; best = i; }
    }
    return best;
  }
  function placeCapsule(slot){
    capsule.style.transform = 'translate3d(' + (centers[slot] - capW / 2).toFixed(2) + 'px,0,0)';
  }
  function measure(){
    if (!slots.length) return;
    bar.classList.remove('is-hidden');
    var br = bar.getBoundingClientRect();
    centers = []; widths = [];
    for (var i = 0; i < slots.length; i++){
      var r = slots[i].getBoundingClientRect();
      centers[i] = r.left - br.left + r.width / 2;
      widths[i] = r.width;
    }
    slotW = widths[0] || 64;
    capW = Math.round(Math.min(64, Math.max(46, slotW - 10)));
    lensW = Math.round(capW * 1.14);
    capsule.style.width = capW + 'px';
    lens.style.width = lensW + 'px';
    placeCapsule(activeSlot);
    if (!lens.classList.contains('show')) lensX = centers[activeSlot];
  }
  function applyLens(){
    lens.style.transform = 'translate3d(' + (lensX - lensW / 2).toFixed(2) + 'px,0,0)';
    var reach = slotW * 0.95;
    for (var i = 0; i < slots.length; i++){
      var ic = slots[i].querySelector('.ct-ic');
      if (!ic) continue;
      var t = Math.max(0, 1 - Math.abs(lensX - centers[i]) / reach);
      ic.style.transform = 'scale(' + (1 + 0.3 * t).toFixed(3) + ')';
    }
  }
  function resetIcons(animate){
    for (var i = 0; i < slots.length; i++){
      var ic = slots[i].querySelector('.ct-ic');
      if (!ic) continue;
      ic.style.transition = animate ? 'transform .2s cubic-bezier(.23,1,.32,1)' : 'none';
      ic.style.transform = 'scale(1)';
    }
  }
  function startLoop(){
    if (rafId != null) return;
    lastTs = 0;
    rafId = requestAnimationFrame(frame);
  }
  function frame(now){
    rafId = null;
    var dt = lastTs ? Math.min(34, now - lastTs) / 16.67 : 1;
    lastTs = now;
    if (mode === 'follow'){
      lensX += (lensTarget - lensX) * (1 - Math.pow(1 - 0.24, dt));
      applyLens();
      rafId = requestAnimationFrame(frame);
    } else if (mode === 'spring'){
      var k = 0.15;
      var a = (springTarget - lensX) * k;
      vel = (vel + a * dt) * Math.pow(0.76, dt);
      lensX += vel * dt;
      if (Math.abs(springTarget - lensX) < 0.35 && Math.abs(vel) < 0.45){
        lensX = springTarget;
        applyLens();
        mode = 'idle';
        var cb = springCb;
        springCb = null;
        if (cb) cb();
        return;
      }
      applyLens();
      rafId = requestAnimationFrame(frame);
    }
  }
  function lensShow(){
    lens.classList.remove('settling');
    lens.classList.add('show');
    capsule.style.opacity = '0';
  }
  function lensSettle(slot){
    placeCapsule(slot);
    capsule.style.opacity = '1';
    resetIcons(true);
    lens.classList.add('settling');
    setTimeout(function(){
      if (mode === 'idle' && !press){
        lens.classList.remove('show');
        lens.classList.remove('settling');
      }
    }, 170);
  }
  function onDown(e){
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (press) return;
    var rect = bar.getBoundingClientRect();
    var x = e.clientX - rect.left;
    var slot = nearestSlot(x);
    press = { id:e.pointerId, startX:e.clientX, startY:e.clientY, startSlot:slot, moved:false };
    try { bar.setPointerCapture(e.pointerId); } catch(err) {}
    lensX = centers[slot];
    lensTarget = centers[slot];
    vel = 0;
    mode = 'follow';
    lensShow();
    applyLens();
    startLoop();
    e.preventDefault();
  }
  function onMove(e){
    if (!press || e.pointerId !== press.id) return;
    var rect = bar.getBoundingClientRect();
    var x = e.clientX - rect.left;
    if (Math.abs(e.clientX - press.startX) > 6 || Math.abs(e.clientY - press.startY) > 6) press.moved = true;
    var min = centers[0], max = centers[centers.length - 1];
    lensTarget = Math.max(min, Math.min(max, x));
  }
  function endPointer(e, cancelled){
    if (!press || e.pointerId !== press.id) return;
    press = null;
    var rect = bar.getBoundingClientRect();
    var pad = 10;
    var inside = !cancelled && !!e && e.clientX >= rect.left - pad && e.clientX <= rect.right + pad && e.clientY >= rect.top - 24 && e.clientY <= rect.bottom + 24;
    var target = inside ? nearestSlot(lensTarget) : activeSlot;
    springTarget = centers[target];
    springCb = function(){
      if (inside && target === 1){
        lensSettle(activeSlot);
        openAddSheet();
      } else if (inside && target !== activeSlot){
        activeSlot = target;
        lensSettle(target);
        var tab = TAB_BY_SLOT[target];
        if (state.tab !== tab) switchTab(tab);
      } else {
        lensSettle(activeSlot);
      }
    };
    vel = 0;
    mode = 'spring';
    startLoop();
  }

  bar.addEventListener('pointerdown', onDown);
  bar.addEventListener('pointermove', onMove);
  bar.addEventListener('pointerup', function(e){ endPointer(e, false); });
  bar.addEventListener('pointercancel', function(e){ endPointer(e, true); });
  bar.addEventListener('contextmenu', function(e){ e.preventDefault(); });
  bar.addEventListener('dragstart', function(e){ e.preventDefault(); });

  slots.forEach(function(el){
    el.addEventListener('click', function(e){
      if (e.detail !== 0) return;
      var slot = Number(el.getAttribute('data-slot'));
      if (slot === 1){ openAddSheet(); return; }
      if (slot === activeSlot) return;
      activeSlot = slot;
      placeCapsule(slot);
      var tab = TAB_BY_SLOT[slot];
      if (state.tab !== tab) switchTab(tab);
    });
  });

  var lastY = window.pageYOffset || 0;
  window.addEventListener('scroll', function(){
    var y = window.pageYOffset || document.documentElement.scrollTop || 0;
    var dy = y - lastY;
    if (Math.abs(dy) >= 3){
      if (dy > 0 && y > 12) bar.classList.add('is-hidden');
      else if (dy < 0) bar.classList.remove('is-hidden');
    }
    lastY = y;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function(){ bar.classList.remove('is-hidden'); }, 260);
  }, { passive:true });

  window.__capsuleSelect = function(tab){
    var s = SLOT_BY_TAB[tab];
    if (s === undefined) return;
    activeSlot = s;
    placeCapsule(s);
    for (var i = 0; i < slots.length; i++){
      if (i === s) slots[i].setAttribute('aria-current', 'page');
      else slots[i].removeAttribute('aria-current');
    }
  };
  window.__capsuleMeasure = measure;

  var resizeTimer = null;
  window.addEventListener('resize', function(){
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(measure, 120);
  });
  window.addEventListener('orientationchange', function(){ setTimeout(measure, 260); });

  measure();
  setTimeout(measure, 320);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ measure(); });
})();

/* THEME */
var THEME_KEY = 'coupon-wallet-v4-theme';
function applyTheme(mode){
  var m = mode === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', m);
  var b = document.getElementById('themeToggle');
  if (b) b.setAttribute('aria-label', m === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환');
}
function initTheme(){
  var saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch(e){}
  var initial = (saved === 'dark' || saved === 'light') ? saved : (document.documentElement.getAttribute('data-theme') || 'dark');
  applyTheme(initial);
  var b = document.getElementById('themeToggle');
  if (b) b.addEventListener('click', function(){
    var cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    var next = cur === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try { localStorage.setItem(THEME_KEY, next); } catch(e){}
  });
}

/* ============================================================
   API 연동 — 로딩 · 인증 실패 · 오류 상태와 변경 동기화
   ============================================================ */
function renderApiStatus(){
  var kind = state.apiStatus;
  if (kind === 'loading'){
    return '<div class="state-box" role="status"><span class="state-spin" aria-hidden="true"></span><b>쿠폰을 불러오는 중이에요</b></div>';
  }
  if (kind === 'auth'){
    return '<div class="state-box" role="alert"><b>다시 로그인해 주세요</b><p>로그인하면 쿠폰함으로 바로 돌아와요.</p><a class="btn primary" href="' + esc(APP_CONFIG.LOGIN_URL) + '">다시 로그인</a></div>';
  }
  return '<div class="state-box" role="alert"><b>쿠폰을 불러오지 못했어요</b><p>네트워크 상태를 확인한 뒤 다시 시도해 주세요.</p><p class="state-code">오류 코드 ' + esc(state.apiError) + '</p><button class="btn primary" type="button" data-act="api-retry">다시 시도</button></div>';
}
function blankHeader(){
  ['totalAmt','cntAvail','cntUrgent','cntUsed','sbTotal'].forEach(function(id){
    var el = document.getElementById(id);
    if (el) el.textContent = '—';
  });
  var tc = document.getElementById('topCount');
  if (tc) tc.textContent = state.apiStatus === 'loading' ? '불러오는 중' : '';
}
function onApiState(kind, err){
  state.apiStatus = kind;
  state.apiError = (err && err.code) || '';
  if (kind === 'ready'){ renderAll(); return; }
  blankHeader(); renderView();
}
function onApiFail(err){ onApiState(CouponApi.isAuthError(err) ? 'auth' : 'error', err); }
function loadFromApi(){
  onApiState('loading');
  CouponApi.call('coupon.list').then(function(data){
    COUPONS = (data && data.coupons) ? data.coupons : [];
    state.openId = null; state.openPanel = null;
    onApiState('ready');
    finishBoot();
  }, onApiFail);
}
/* 변경 1건을 서버에 반영 — 화면은 먼저 바꾸고, 실패하면 알린 뒤 서버 목록으로 되돌린다 */
function apiAfterChange(action, payload){
  CouponApi.call(action, payload).then(function(data){
    var srv = data && data.coupon;
    var local = srv && findCoupon(srv.id);
    if (!local) return;
    ['originalExpiry','extendedAt','expiry','status','balance'].forEach(function(k){
      if (srv[k] !== undefined) local[k] = srv[k];
    });
  }, function(err){
    if (CouponApi.isAuthError(err)){ onApiState('auth', err); return; }
    toast('저장하지 못했어요 · ' + CouponApi.messageFor(err));
    loadFromApi();
  });
}

/* BOOT */
function finishBoot(){
  if (window.__capsuleMeasure) window.__capsuleMeasure();
  var active = document.querySelector('.ct-slot[data-slot="0"]');
  if (active) active.setAttribute('aria-current', 'page');
}
function bootApp(){
  initTheme();
  initSharedEvents();
  initSidebar();
  bindWalletPull();
  bindWalletWheel();
  measureSafeTop();
  onApiState('loading');
  CouponApi.login().then(loadFromApi, onApiFail);
}
bootApp();
