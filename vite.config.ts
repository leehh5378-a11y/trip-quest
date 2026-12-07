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
      registerType: 'autoUpdate',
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
        globPatterns: ['**/*.{js,css,html,svg,webp}'],
        runtimeCaching: [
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
