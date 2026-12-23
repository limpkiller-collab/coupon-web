// 공개 정적 파일이다. 비밀값·시트 ID·키·토큰은 적지 않는다. (키는 허브 GAS 스크립트 속성에만)
var APP_CONFIG = {
  API_BASE_URL: 'https://script.google.com/macros/s/AKfycbzrJWieNLIkIJi8XiOuLcJsR76Zlw6NcSUGz6GsRLQ1Rs2_IzjDegGG1E7_LowzshQ_7g/exec',
  LOGIN_URL: 'https://dashhome-auth.limpkiller.workers.dev/go/coupon',
  EXPIRY_URGENT_DAYS: 14,
  API_TIMEOUT_MS: 45000,          // 사진 인식이 가장 오래 걸린다
  PHOTO_MAX_SIDE: 900,
  PHOTO_MAX_CHARS: 400000,        // 서버 상한과 같다
  PHOTO_JPEG_QUALITY: 0.86
};
