// 허브 GAS 호출. POST text/plain(preflight 회피). sid 는 메모리에만 둔다(저장 금지).
var CouponApi = (function () {
  var MESSAGES = {
    AUTH_REQUIRED: '다시 로그인해 주세요', VALIDATION_ERROR: '입력값을 다시 확인해 주세요', NOT_FOUND: '쿠폰을 찾지 못했어요',
    CONFIG_MISSING: '서버 설정이 아직 끝나지 않았어요', TOO_LARGE: '사진 용량이 너무 커요', UNSUPPORTED_MIME: '지원하지 않는 사진 형식이에요',
    UNREADABLE: '사진에서 정보를 찾지 못했어요', RATE_LIMITED: '잠시 후에 다시 시도해 주세요', DAILY_LIMIT: '오늘 인식 한도를 다 썼어요',
    UPSTREAM_ERROR: '인식에 실패했어요', NETWORK_ERROR: '네트워크에 연결하지 못했어요', SERVER_ERROR: '서버가 응답하지 않아요'
  };
  var sid = '';

  function makeErr(code, serverMessage) {
    var err = new Error(MESSAGES[code] || '요청을 처리하지 못했어요');
    err.code = code;
    err.serverMessage = serverMessage || '';
    return err;
  }
  function post(body) {
    var ctrl = new AbortController();
    var timer = setTimeout(function () { ctrl.abort(); }, APP_CONFIG.API_TIMEOUT_MS);
    return fetch(APP_CONFIG.API_BASE_URL, {
      method: 'POST', redirect: 'follow', credentials: 'omit',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body), signal: ctrl.signal
    }).then(function (res) {
      if (!res.ok) throw makeErr('SERVER_ERROR');
      return res.json().catch(function () { throw makeErr('SERVER_ERROR'); });
    }, function () { throw makeErr('NETWORK_ERROR'); }).finally(function () { clearTimeout(timer); });
  }
  // 대시홈이 주소 뒤(#)에 붙여 준 일회용 토큰을 세션 sid 로 바꾼다. 토큰은 바로 주소에서 지운다.
  function login() {
    var tok = String(location.hash || '').replace(/^#/, '');
    if (!tok) return Promise.reject(makeErr('AUTH_REQUIRED'));
    history.replaceState(null, '', location.pathname + location.search);
    return post({ fn: 'ssoStart', args: [tok] }).then(function (r) {
      if (!r || !r.ok || !r.sid) throw makeErr('AUTH_REQUIRED');
      sid = r.sid;
    });
  }
  function call(action, payload) {
    if (!sid) return Promise.reject(makeErr('AUTH_REQUIRED'));
    return post({ action: action, sid: sid, payload: payload || {} }).then(function (json) {
      if (json && json.ok) return json.data;
      var er = (json && json.error) || {};
      throw makeErr(String(er.code || 'SERVER_ERROR'), er.message);
    });
  }
  return {
    login: login,
    call: call,
    hasSession: function () { return !!sid; },
    isAuthError: function (e) { return !!e && e.code === 'AUTH_REQUIRED'; },
    // 입력 오류는 서버가 보낸 구체적인 문장을 그대로 보여 준다
    messageFor: function (e) { return (e && e.code === 'VALIDATION_ERROR' && e.serverMessage) || (e && e.message) || MESSAGES.SERVER_ERROR; }
  };
})();
