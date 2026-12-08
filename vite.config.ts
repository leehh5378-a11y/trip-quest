import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

// GitHub Pages 에 올릴 때는 저장소 이름을 BASE 로 준다 (예: BASE=/trip-quest/ npm run build)
const base = process.env.BASE ?? './'

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      // 등록·새 버전 확인은 src/swUpdate.ts 가 한다(새 버전이 자리 잡으면 화면을 한 번 새로 불러옴)
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg'],
      manifest: {
        name: '여행 퀘스트',
        short_name: '여행퀘스트',
        description: '일본 여행 일정을 게임 스테이지처럼',
        lang: 'ko',
        theme_color: '#FBF5EB',
        background_color: '#FBF5EB',
        display: 'standalone',
        start_url: '.',
        icons: [{ src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }],
      },
      workbox: {
        // 새 버전은 기다리지 않고 바로 자리 잡는다(injectRegister:false 라 직접 켜야 함). 화면 새로 불러오기는 swUpdate.ts
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,webp}'],
        // 지역 표지 56장(약 10MB)·지역 도장(png, 처음부터 설치 목록에 없음)은 설치 때 한꺼번에 받지 않고, 처음 볼 때 받아 저장한다
        globIgnores: ['**/assets/cover-*.webp'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(cover-[^/]+\.webp|stamp-[^/]+\.png)$/,
            handler: 'CacheFirst',
            options: { cacheName: 'region-covers', expiration: { maxEntries: 80, maxAgeSeconds: 60 * 60 * 24 * 180 } },
          },
          {
            // 지도 타일: 한 번 본 곳은 오프라인에서도 보이게
            urlPattern: /^https:\/\/tile\.openstreetmap\.org\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'osm-tiles',
              expiration: { maxEntries: 800, maxAgeSeconds: 60 * 60 * 24 * 30 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
})
