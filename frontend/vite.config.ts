/// <reference types="vitest/config" />
import { fileURLToPath, URL } from 'node:url'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
    plugins: [react()],
    // Vercel PR 미리보기 빌드인지 (Vercel 이 빌드할 때 VERCEL_ENV=preview 를 넣어 준다). 지원하기 '개발' 버튼을 미리보기에서도 보이게 (config/site.ts DEV_SWITCH)
    define: {
      'import.meta.env.VITE_DEV_SWITCH': JSON.stringify(process.env.VERCEL_ENV === 'preview' ? 'true' : env.VITE_DEV_SWITCH ?? ''),
      // 운영(gdgoc-dgu.com) 빌드인지. 예시 로그인과 예시 글을 숨긴다 (config/openParts.ts). 로컬에서 보려면 VERCEL_ENV=production npm run build
      'import.meta.env.VITE_DEPLOY': JSON.stringify(process.env.VERCEL_ENV === 'production' ? 'production' : ''),
    },
    // 미리보기용으로 하위 경로에 올릴 때는 VITE_BASE=./ 로 빌드
    base: env.VITE_BASE ?? '/',
    resolve: {
      alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
    },
    // 파일 하나로 묶는 미리보기(아티팩트)용: 페이지별로 나눈 파일을 다시 하나로 합친다
    ...(env.VITE_SINGLE_FILE === '1' ? { build: { rolldownOptions: { output: { codeSplitting: false } } } } : {}),
    server: {
      // npm run dev 에서 /api 요청을 로컬 Spring Boot 로 넘긴다 (CORS 설정 없이 붙여 보기)
      proxy: { '/api': { target: env.API_PROXY_TARGET ?? 'http://localhost:8080', changeOrigin: true } },
    },
    test: {
      include: ['src/**/*.test.ts'],
    },
  }
})
