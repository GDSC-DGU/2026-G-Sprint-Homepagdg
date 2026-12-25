/** route-html.mjs 의 타입 (src/content/seo.test.ts 가 가져다 쓴다) */
export interface SeoRoute {
  path: string
  place?: string
  /** 이 환경변수가 live 인 빌드에만 있는 주소 */
  live?: string
  /** 운영 빌드에서는 이 환경변수가 live 일 때만 있는 주소 */
  productionLive?: string
  title: string
  description: string
  ogDescription?: string
}

export declare function routeFile(path: string): string
export declare function projectRoutes(projects: readonly { id: string; name: string; status: string; summary?: string; tagline?: string }[]): SeoRoute[]
export declare function shownRoutes(routes: readonly SeoRoute[], env: Record<string, string | undefined>): SeoRoute[]
export declare function sitemapXml(routes: readonly SeoRoute[], origin: string): string
export declare function routeUrl(origin: string, path: string): string
export declare function routeHtml(html: string, route: SeoRoute, origin: string, routes?: readonly SeoRoute[]): string
