/** 주소의 파일을 내려받는다. 다른 사이트의 주소면 name 은 무시되고 그 서버가 정한 이름으로 저장된다 */
export function startDownload(url: string, name: string) {
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
}
