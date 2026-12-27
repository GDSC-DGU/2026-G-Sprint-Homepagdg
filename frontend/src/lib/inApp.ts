/**
 * 앱 안 브라우저(카카오톡 · 인스타그램 · 네이버 앱 등)인지 (auth.test.ts 에 테스트).
 *  - 로그인: 이런 곳에서는 Google 이 로그인을 막는다 (내장 WebView 로그인 차단 정책)
 *  - 지원서: 여기서 쓴 내용은 다른 브라우저에서 이어서 쓸 수 없다
 */
export function isInAppBrowser(ua: string): boolean {
  return /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|FB_IAB|\bLine\/|DaumApps|everytimeApp|; wv\)/i.test(ua)
}

/**
 * 기본 브라우저로 여는 주소. 카카오톡은 전용 주소가 있고, 안드로이드는 intent 로 연다.
 * 아이폰의 다른 앱은 여는 방법이 없어 null (화면이 '주소 복사하기'를 대신 보인다).
 */
export function openOutsideHref(ua: string, url: string): string | null {
  if (/KAKAOTALK/i.test(ua)) return `kakaotalk://web/openExternal?url=${encodeURIComponent(url)}`
  if (/Android/i.test(ua) && /^https:\/\//.test(url)) return `intent://${url.slice('https://'.length).replace(/#.*$/, '')}#Intent;scheme=https;action=android.intent.action.VIEW;category=android.intent.category.BROWSABLE;end`
  return null
}
