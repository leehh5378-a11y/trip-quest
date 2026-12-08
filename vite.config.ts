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
      includeAssets: ['favicon-48.png', 'apple-touch-icon.png'],
      manifest: {
        name: '여행 퀘스트',
        short_name: '여행퀘스트',
        description: '일본 여행 일정을 게임 스테이지처럼',
        lang: 'ko',
        theme_color: '#FBF5EB',
        // 설치 앱 첫 화면(스플래시)은 아이콘 바탕색과 맞춘다
        background_color: '#01383F',
        display: 'standalone',
        start_url: '.',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          // 아이콘 그림이 가운데에 작게 있어 안드로이드가 동그랗게 잘라도 안전
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // 새 버전은 기다리지 않고 바로 자리 잡는다(injectRegister:false 라 직접 켜야 함). 화면 새로 불러오기는 swUpdate.ts
        skipWaiting: true,
        clientsClaim: true,
        globPatterns: ['**/*.{js,css,html,svg,webp}'],
        // 지역 표지 56장(약 10MB)·지역 도장(png, 처음부터 설치 목록에 없음)은 설치 때 한꺼번에 받지 않고, 처음 볼 때 받아 저장한다
        globIgnores: ['**/assets/cover-*.webp', '**/assets/deco-*.webp'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/(cover-[^/]+\.webp|stamp-[^/]+\.png|deco-[^/]+\.webp)$/,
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
