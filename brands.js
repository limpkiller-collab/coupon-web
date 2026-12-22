/* ============================================================
   brands.js — 브랜드 프리셋·로고·컬러 3단계 하이브리드 매칭
   · 국내 주요 브랜드 42종 프리셋 + 별칭 70+ · 인라인 SVG 로고 칩
   · ensureReadableBg(hex): 흰 글씨 WCAG AA(>= 4.5:1) 자동 보정
   · resolveBrand(coupon): 1순위 프리셋 / 2순위 AI·커스텀 컬러 / 3순위 카테고리 기본
   ============================================================ */
// 카테고리별 패스 그라데이션 색
var PASS_TONES = {
  '카페':['#186F4D', '#093D2B'],
  '편의점':['#1B5DB0', '#123E8C'],
  '배달앱':['#0A736E', '#075A64'],
  '뷰티':['#8E3C7C', '#5C1B54'],
  '영화관':['#AC2D27', '#7A1310'],
  '베이커리':['#7F6033', '#5C4320'],
  '기타':['#55606F', '#2A2F39']
};

// 카테고리 대표 컬러 (기록 리스트 마크)
var CAT_COLORS = { '카페':'#17694A', '편의점':'#1B6FD1', '배달앱':'#0FA6A1', '뷰티':'#B44FA0', '영화관':'#D62828', '베이커리':'#A47B3F', '기타':'#5B6472' };

/* ============================================================
   BRAND PRESETS — 브랜드 컬러·로고 3단계 하이브리드 매칭
   · 1순위: BRAND_PRESETS (국내 주요 브랜드 42종 · 별칭 매칭 · 인라인 SVG 로고)
   · 2순위: 신규 브랜드의 accentColor (AI 추천 컬러) 또는 사용자가 고른 커스텀 컬러
   · 3순위: 첫 글자 모노그램 + 카테고리 기본 색(PASS_TONES)
   color 에는 브랜드 대표 컬러(원본)를 넣고, 흰 글씨 명도비가 4.5:1 미달이면
   ensureReadableBg가 HSL 명도를 자동으로 낮춰 WCAG AA를 보장한다.
   (예: 배달의민족 #00B8B0 은 #00857F 로, 이마트24 #FFB800 은 #996E00 으로 보정)
   ============================================================ */
function svgTxt(t, size, y){
  var yy = (y == null) ? (12 + size * 0.36) : y;
  return '<text x="12" y="' + yy.toFixed(1) + '" text-anchor="middle" font-size="' + size + '">' + t + '</text>';
}

/* 인라인 SVG 로고 조각 (24x24 viewBox · 흰색 단색 · 상표 원본 복사 없이 간결한 벡터 심볼+타이포) */
var LOGO_INNER = {
  starbucks: '<path d="M12 2.4l1.15 2.35 2.55.4-1.85 1.85.45 2.55L12 8.35 9.7 9.55l.45-2.55L8.3 5.15l2.55-.4z" fill="#fff"/>' +
    '<path d="M6.3 10.6h11.4l-1.25 8.5a1.9 1.9 0 0 1-1.88 1.6H9.43a1.9 1.9 0 0 1-1.88-1.6z" fill="none" stroke="#fff" stroke-width="1.9" stroke-linejoin="round"/>' +
    '<path d="M6.9 14.1h10.2" fill="none" stroke="#fff" stroke-width="1.7"/>',
  baemin: '<path d="M4.8 6.4C6.9 4 9.6 2.9 12 2.9s5.1.9 7.2 3.6" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>' + svgTxt('배', 12.5, 17.6),
  gs: svgTxt('GS', 10.4, 13.2) + svgTxt('25', 7.4, 21.2),
  cu: svgTxt('CU', 11.4),
  emart24: svgTxt('e24', 10.2),
  seven: svgTxt('7', 14, 17.2),
  cgv: svgTxt('CGV', 8.6),
  film: '<rect x="3.4" y="5.6" width="17.2" height="12.8" rx="2.4" fill="none" stroke="#fff" stroke-width="1.7"/>' +
    '<path d="M10.1 9.1l4.8 2.9-4.8 2.9z" fill="#fff"/>',
  megabox: '<rect x="3.8" y="3.8" width="16.4" height="16.4" rx="3.2" fill="none" stroke="#fff" stroke-width="1.7"/>' + svgTxt('M', 10.4, 15.6),
  maple: '<path d="M12 2.8l1.5 3 2.5-.9-.5 2.7 2.6.3-1.9 1.9 1.1 2.3-2.7-.4-.4 3.4h-4.4l-.4-3.4-2.7.4 1.1-2.3-1.9-1.9 2.6-.3-.5-2.7 2.5.9z" fill="#fff"/>' +
    '<path d="M12 15.2V21" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round"/>',
  twosome: svgTxt('23', 12.2),
  megacoffee: svgTxt('MEGA', 7),
  compose: svgTxt('C', 14),
  ediya: '<circle cx="12" cy="12" r="9" fill="none" stroke="#fff" stroke-width="1.6"/>' + svgTxt('이', 9.8),
  paiks: svgTxt('빽', 12.2),
  paulbassett: svgTxt('PB', 11.4),
  oliveleaf: '<path d="M5.6 18.4C6 11.9 9.8 6.9 18.2 4.6c-1 8.5-5.4 12.7-12.6 13.8z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>' +
    '<path d="M5.6 18.4l7.1-7.2" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round"/>',
  parisbaguette: '<path d="M12 20.6V8.4" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>' +
    '<ellipse cx="8.4" cy="8.6" rx="2.1" ry="1.15" transform="rotate(-38 8.4 8.6)" fill="#fff"/>' +
    '<ellipse cx="15.6" cy="8.6" rx="2.1" ry="1.15" transform="rotate(38 15.6 8.6)" fill="#fff"/>' +
    '<ellipse cx="8.4" cy="12.6" rx="2.1" ry="1.15" transform="rotate(-38 8.4 12.6)" fill="#fff"/>' +
    '<ellipse cx="15.6" cy="12.6" rx="2.1" ry="1.15" transform="rotate(38 15.6 12.6)" fill="#fff"/>' +
    '<ellipse cx="12" cy="5.4" rx="1.2" ry="2.1" fill="#fff"/>',
  touslesjours: '<path d="M5.2 14.2c0-4.3 3.1-7.6 6.8-7.6s6.8 3.3 6.8 7.6c0 1.3-1 1.9-2 1.3-1.4-.8-3.1-1.2-4.8-1.2s-3.4.4-4.8 1.2c-1 .6-2 0-2-1.3z" fill="#fff"/>' +
    '<path d="M8.6 5.9c1.4-1.9 3.3-2.7 5.2-2.5" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round"/>',
  baskin: svgTxt('BR', 11.4),
  snow: '<path d="M12 3.6v16.8M4.9 7.9l14.2 8.2M19.1 7.9L4.9 16.1" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round"/>' +
    '<path d="M9.4 5.4L12 6.7l2.6-1.3M9.4 18.6L12 17.3l2.6 1.3" fill="none" stroke="#fff" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>',
  bbq: svgTxt('BBQ', 8.8),
  bhc: svgTxt('BHC', 8.6),
  kyochon: svgTxt('교촌', 9.2),
  dominos: '<rect x="6.4" y="4.2" width="11.2" height="15.6" rx="2.4" fill="none" stroke="#fff" stroke-width="1.8"/>' +
    '<path d="M6.4 10.2l11.2 3.6" fill="none" stroke="#fff" stroke-width="1.6"/>' +
    '<circle cx="9.4" cy="7.4" r="1.15" fill="#fff"/><circle cx="14.6" cy="16.6" r="1.15" fill="#fff"/>',
  mcdonalds: '<path d="M4.8 19.2V9c0-2.9 3.4-4.3 5.2-1.5.7 1.1 1.1 2.6 1.1 4.2v7.5M13 19.2V11.7c0-1.6.4-3.1 1.1-4.2 1.8-2.8 5.1-1.4 5.1 1.5v10.2" fill="none" stroke="#fff" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/>',
  burgerking: '<path d="M5.6 9c0-2 2.9-3.5 6.4-3.5S18.4 7 18.4 9z" fill="#fff"/>' +
    '<rect x="5.6" y="10.2" width="12.8" height="2" rx="1" fill="#fff"/>' +
    '<path d="M5.6 13.3h12.8c0 2-1.6 3.2-3.5 3.2H9.1c-1.9 0-3.5-1.2-3.5-3.2z" fill="#fff"/>',
  subway: svgTxt('SUB', 8.8),
  naverpay: svgTxt('N', 14),
  kakaopay: svgTxt('K', 14),
  daiso: svgTxt('D', 14),
  shinsegae: svgTxt('신세', 8.6),
  lottevoucher: svgTxt('롯데', 9),
  cultureland: svgTxt('C', 14),
  tomntoms: svgTxt('탐', 12.2),
  coffeebean: svgTxt('CB', 11.4),
  hollys: svgTxt('H', 14),
  angelinus: svgTxt('A', 14),
  pascucci: svgTxt('P', 14),
  crispykreme: svgTxt('KK', 11.4),
  dunkin: svgTxt('DD', 11.4),
  momstouch: svgTxt('맘스', 8.8)
};

var BRAND_PRESETS = [
  { key:'starbucks', name:'스타벅스', color:'#00704A', category:'카페', logo:'starbucks', aliases:['스벅','스타벅스코리아','starbucks'] },
  { key:'baemin', name:'배달의민족', color:'#00B8B0', category:'배달앱', logo:'baemin', aliases:['배민','배달민족','baemin'] },
  { key:'gs25', name:'GS25', color:'#0066CC', category:'편의점', logo:'gs', aliases:['지에스25','GS 25'] },
  { key:'cu', name:'CU', color:'#652C90', category:'편의점', logo:'cu', aliases:['씨유','CU편의점'] },
  { key:'emart24', name:'이마트24', color:'#FFB800', category:'편의점', logo:'emart24', aliases:['emart24'] },
  { key:'seven', name:'세븐일레븐', color:'#008060', category:'편의점', logo:'seven', aliases:['세븐','7-ELEVEN'] },
  { key:'cgv', name:'CGV', color:'#C42820', category:'영화관', logo:'cgv', aliases:['씨지브이'] },
  { key:'lottecinema', name:'롯데시네마', color:'#B81D24', category:'영화관', logo:'film', aliases:['롯시','lottecinema'] },
  { key:'megabox', name:'메가박스', color:'#352461', category:'영화관', logo:'megabox', aliases:['메박','megabox'] },
  { key:'teamhoulton', name:'팀홀튼', color:'#C8102E', category:'카페', logo:'maple', aliases:['팀호튼','timhortons','팀홀튼커피'] },
  { key:'twosome', name:'투썸플레이스', color:'#222222', category:'카페', logo:'twosome', aliases:['투썸','twosome'] },
  { key:'megacoffee', name:'메가커피', color:'#8C6D00', category:'카페', logo:'megacoffee', aliases:['메가MGC','메가MGC커피','megacoffee','mgc'] },
  { key:'compose', name:'컴포즈커피', color:'#7A6300', category:'카페', logo:'compose', aliases:['컴포즈','compose'] },
  { key:'ediya', name:'이디야', color:'#243C84', category:'카페', logo:'ediya', aliases:['이디야커피','ediya'] },
  { key:'paiks', name:'빽다방', color:'#0A369D', category:'카페', logo:'paiks', aliases:['빽다방커피','paiks'] },
  { key:'paulbassett', name:'폴바셋', color:'#1F1F1F', category:'카페', logo:'paulbassett', aliases:['paulbassett'] },
  { key:'oliveyoung', name:'올리브영', color:'#5C7A1B', category:'뷰티', logo:'oliveleaf', aliases:['올영','cj올리브영','oliveyoung'] },
  { key:'parisbaguette', name:'파리바게뜨', color:'#0047AB', category:'베이커리', logo:'parisbaguette', aliases:['파바','파리바게트'] },
  { key:'touslesjours', name:'뚜레쥬르', color:'#0D5C3B', category:'베이커리', logo:'touslesjours', aliases:['tlj'] },
  { key:'baskin', name:'배스킨라빈스', color:'#D4387F', category:'베이커리', logo:'baskin', aliases:['베라','배스킨','baskinrobbins'] },
  { key:'seolbing', name:'설빙', color:'#6B4E3D', category:'베이커리', logo:'snow', aliases:['seolbing'] },
  { key:'bbq', name:'BBQ', color:'#B91C1C', category:'기타', logo:'bbq', aliases:['비비큐','bbq치킨'] },
  { key:'bhc', name:'BHC', color:'#9A6B00', category:'기타', logo:'bhc', aliases:['비에이치씨'] },
  { key:'kyochon', name:'교촌치킨', color:'#7A491E', category:'기타', logo:'kyochon', aliases:['교촌'] },
  { key:'dominos', name:'도미노피자', color:'#006491', category:'기타', logo:'dominos', aliases:['도미노'] },
  { key:'mcdonalds', name:'맥도날드', color:'#B81D13', category:'기타', logo:'mcdonalds', aliases:['맥날'] },
  { key:'burgerking', name:'버거킹', color:'#B84B14', category:'기타', logo:'burgerking', aliases:['버킹'] },
  { key:'subway', name:'서브웨이', color:'#007A33', category:'기타', logo:'subway', aliases:['써브웨이'] },
  { key:'naverpay', name:'네이버페이', color:'#03A85A', category:'기타', logo:'naverpay', aliases:['네페이','npay'] },
  { key:'kakaopay', name:'카카오페이', color:'#8C7300', category:'기타', logo:'kakaopay', aliases:['카페이','kakaopay'] },
  { key:'daiso', name:'다이소', color:'#C8102E', category:'기타', logo:'daiso', aliases:['daiso'] },
  { key:'shinsegae', name:'신세계상품권', color:'#333333', category:'기타', logo:'shinsegae', aliases:['신세계'] },
  { key:'lottevoucher', name:'롯데상품권', color:'#B81D24', category:'기타', logo:'lottevoucher', aliases:['롯데기프트카드'] },
  { key:'cultureland', name:'컬쳐랜드', color:'#C8102E', category:'기타', logo:'cultureland', aliases:['컬쳐','컬처랜드'] },
  { key:'tomntoms', name:'탐앤탐스', color:'#A5192E', category:'카페', logo:'tomntoms', aliases:['탐스'] },
  { key:'coffeebean', name:'커피빈', color:'#8B1E24', category:'카페', logo:'coffeebean', aliases:['커피빈코리아'] },
  { key:'hollys', name:'할리스', color:'#B5121B', category:'카페', logo:'hollys', aliases:['할리스커피'] },
  { key:'angelinus', name:'엔제리너스', color:'#B0232A', category:'카페', logo:'angelinus', aliases:['엔제리너스커피'] },
  { key:'pascucci', name:'파스쿠찌', color:'#0A5A3B', category:'카페', logo:'pascucci', aliases:['파스쿠치'] },
  { key:'crispykreme', name:'크리스피크림', color:'#0F5B3E', category:'베이커리', logo:'crispykreme', aliases:['크리스피크림도넛'] },
  { key:'dunkin', name:'던킨', color:'#D2691E', category:'베이커리', logo:'dunkin', aliases:['던킨도너츠','dunkin'] },
  { key:'momstouch', name:'맘스터치', color:'#B91C1C', category:'기타', logo:'momstouch', aliases:['맘터'] }
];

/* ------------------------------------------------------------
   BRAND COLOR — 상대 휘도 기반 WCAG AA(4.5:1) 자동 보정
   ------------------------------------------------------------ */
var WCAG_AA = 4.5;
var _readableCache = {};
function hexToRgb(hex){
  var h = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return null;
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
function rgbToHex(rgb){
  function h2(v){ var s = Math.max(0, Math.min(255, Math.round(v))).toString(16).toUpperCase(); return s.length < 2 ? '0' + s : s; }
  return '#' + h2(rgb[0]) + h2(rgb[1]) + h2(rgb[2]);
}
function srgbChannel(v){
  var c = v / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}
function relLuminance(rgb){
  return 0.2126 * srgbChannel(rgb[0]) + 0.7152 * srgbChannel(rgb[1]) + 0.0722 * srgbChannel(rgb[2]);
}
function whiteContrast(rgb){
  return 1.05 / (relLuminance(rgb) + 0.05);
}
function rgbToHsl(rgb){
  var r = rgb[0] / 255, g = rgb[1] / 255, b = rgb[2] / 255;
  var max = Math.max(r, g, b), min = Math.min(r, g, b);
  var h = 0, s = 0, l = (max + min) / 2;
  if (max !== min){
    var d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return { h:h, s:s, l:l };
}
function hslToRgb(h, s, l){
  function hue(p, q, t){
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }
  if (s === 0){ var v = l * 255; return [v, v, v]; }
  var q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  var p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}
/* 흰 글씨 명도비가 4.5:1 미달이면 HSL 명도를 0.5%씩 낮춰 AA를 통과하는 첫 색을 돌려준다 */
function ensureReadableBg(hex){
  var rgb = hexToRgb(hex);
  if (!rgb) return null;
  var key = rgbToHex(rgb);
  if (Object.prototype.hasOwnProperty.call(_readableCache, key)) return _readableCache[key];
  var out = key;
  if (whiteContrast(rgb) < WCAG_AA){
    var hsl = rgbToHsl(rgb);
    out = '#000000';
    for (var l = hsl.l; l >= 0; l -= 0.005){
      var cHex = rgbToHex(hslToRgb(hsl.h, hsl.s, l));
      if (whiteContrast(hexToRgb(cHex)) >= WCAG_AA){ out = cHex; break; }
    }
  }
  _readableCache[key] = out;
  return out;
}
/* 브랜드 컬러 1개를 카드 그라데이션 쌍(p1 밝은쪽, p2 어두운쪽)으로 확장. 둘 다 흰 글씨 4.5:1 보장 */
function toneFromHex(hex){
  var p1 = ensureReadableBg(hex);
  if (!p1) return null;
  var hsl = rgbToHsl(hexToRgb(p1));
  var p2 = rgbToHex(hslToRgb(hsl.h, Math.min(1, hsl.s * 1.05), Math.max(0.08, hsl.l * 0.68)));
  if (whiteContrast(hexToRgb(p2)) < WCAG_AA) p2 = ensureReadableBg(p2);
  return [p1, p2];
}

/* ------------------------------------------------------------
   BRAND LOOKUP — 정규화 별칭 매칭 + 3단계 폴백
   ------------------------------------------------------------ */
var BRAND_ALIAS_INDEX = null;
function normBrandKey(s){
  return String(s || '').toLowerCase().replace(/[\s\-_.()\/&+]/g, '').replace(/주식회사|㈜/g, '');
}
function buildBrandIndex(){
  if (BRAND_ALIAS_INDEX) return BRAND_ALIAS_INDEX;
  var idx = {};
  for (var i = 0; i < BRAND_PRESETS.length; i++){
    var p = BRAND_PRESETS[i];
    var keys = [p.name, p.key].concat(p.aliases || []);
    for (var k = 0; k < keys.length; k++){
      var n = normBrandKey(keys[k]);
      if (n && !Object.prototype.hasOwnProperty.call(idx, n)) idx[n] = i;
    }
  }
  BRAND_ALIAS_INDEX = idx;
  return idx;
}
function findBrandPreset(brand){
  var n = normBrandKey(brand);
  if (!n) return null;
  var idx = buildBrandIndex();
  if (Object.prototype.hasOwnProperty.call(idx, n)) return BRAND_PRESETS[idx[n]];
  var best = null, bestLen = 0;
  for (var k in idx){
    if (k.length >= 2 && n.indexOf(k) === 0 && k.length > bestLen){ best = idx[k]; bestLen = k.length; }
  }
  return best == null ? null : BRAND_PRESETS[best];
}
function logoHTML(id){
  var inner = LOGO_INNER[id];
  if (!inner) return '';
  return '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + inner + '</svg>';
}
function resolveBrand(c){
  var brand = c && c.brand ? String(c.brand) : '';
  var cat = (c && c.category) || '기타';
  var preset = findBrandPreset(brand);
  var custom = !!(c && c.accentCustom && c.accentColor);
  var tone, source, logoId = '';
  if (custom){
    tone = toneFromHex(c.accentColor) || PASS_TONES[cat] || PASS_TONES['기타'];
    source = 'custom';
    logoId = preset ? preset.logo : '';
  } else if (preset){
    tone = toneFromHex(preset.color) || PASS_TONES['기타'];
    source = 'preset';
    logoId = preset.logo;
  } else if (c && c.accentColor){
    tone = toneFromHex(c.accentColor) || PASS_TONES[cat] || PASS_TONES['기타'];
    source = 'ai';
  } else {
    tone = PASS_TONES[cat] || PASS_TONES['기타'];
    source = 'fallback';
  }
  return {
    source: source,
    preset: preset,
    name: preset ? preset.name : brand,
    logoId: logoId,
    logoHtml: logoId ? logoHTML(logoId) : '',
    mono: initialOf(brand || (preset ? preset.name : '')),
    tone: tone,
    ratio: Math.round(whiteContrast(hexToRgb(tone[0])) * 100) / 100
  };
}
function markInner(r){ return r.logoHtml || esc(r.mono || '?'); }

