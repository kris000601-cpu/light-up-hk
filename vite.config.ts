import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { execSync } from 'node:child_process'
import { rmSync } from 'node:fs'

// GitHub Pages 的網址是 https://<用戶名>.github.io/<倉庫名>/
// 部署時由 GitHub Actions 傳入 BASE_PATH=/<倉庫名>/；本機開發用 /
const root = process.env.BASE_PATH ?? '/'

// 版本標記：提交編號 + 打包時間（香港時間），顯示在「我的」頁底部，方便確認手機跑的是哪一版
let sha = process.env.GITHUB_SHA ?? ''
try {
  sha ||= execSync('git rev-parse HEAD').toString()
} catch {
  sha = 'local'
}
const when = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Hong_Kong', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
  .format(new Date())
  .replace(/(\d+)\/(\d+), /, '$2.$1 ')
const BUILD = `${sha.trim().slice(0, 7)} · ${when}`

// 3D 版一打開就是沙盤的底色（白模或實景、日或夜），不會先閃一下紙色。跟 src/lib/daylight.ts、cityStyle.ts 同一條規則，這裏是夠用的簡單版（差幾分鐘）
const SKY = `(function(){var n,v,w;try{v=localStorage.getItem('lhk.look');w=localStorage.getItem('lhk.city')}catch(e){}
var h=/[?&]home=(model|real)/.exec(location.search);if(h)w=h[1];
var q=/[?&]look=(day|night)/.exec(location.search);if(q)v=q[1];
if(v)n=v==='night';else{var t=new Date(Date.now()+288e5),d=(t-Date.UTC(t.getUTCFullYear(),0,0))/864e5,h=t.getUTCHours()+t.getUTCMinutes()/60,r=Math.PI/180,b=2*Math.PI*(d-81)/365,
s=23.44*r*Math.sin(b),e=(9.87*Math.sin(2*b)-7.53*Math.cos(b)-1.5*Math.sin(b))/60,a=((h+e-12)*15+114.17-120)*r;
n=Math.asin(Math.sin(22.32*r)*Math.sin(s)+Math.cos(22.32*r)*Math.cos(s)*Math.cos(a))<-4*r}
if(!/[?&]tab=/.test(location.search)){var c=w==='real'?n?'#042A4F':'#C7DDE4':n?'#010102':'#E3DBD0',R=document.documentElement;R.classList.add('sky');R.style.background=c;var m=document.querySelector('meta[name="theme-color"]');if(m)m.content=c}})()`

// --mode 3d = 立體書試用版（另一個 App：自己的圖標、名字、離線副本、資料庫，見 src/lib/edition.ts）。
// 放在 check/ 下面：手機裏存着的正式版從來不接管 /check/，所以一定開得到，不會被舊版擋住
export default defineConfig(({ mode }) => {
 const books = mode === '3d'
 const base = books && process.env.BASE_PATH ? `${root}check/3d/` : root
 const icon = books ? 'icon-3d/' : ''
 return {
  base,
  build: {
    outDir: books ? 'dist/check/3d' : 'dist',
    emptyOutDir: true,
    // 立體書和沙盤共用的 three.js 也叫 engine-*：下面「不預先下載」「用過就留着」兩條規則才管得到它
    rolldownOptions: { output: { chunkFileNames: (c: { name: string }) => `assets/${/^three/.test(c.name) ? 'engine-three' : '[name]'}-[hash].js` } },
  },
  define: { __BUILD__: JSON.stringify(BUILD), __BOOKS__: String(books) },
  plugins: [
    react(),
    {
      name: 'edition',
      transformIndexHtml: (html: string) =>
        !books ? html :
        html.replace(/點亮香港(?=<\/title>|" \/>)/g, '點亮 3D').replace(/apple-touch-icon-180x180\.png/, 'icon-3d/apple-touch-icon-180x180.png').replace(/<link rel="icon"[^>]*>/, '').replace('</style>', `</style><style>html.sky body{background:none}</style><script>${SKY}</script>`),
      // 內部核對頁不用再帶一份；插畫（67 MB）用正式版那一份（edition.ts 的 ART_BASE）
      // 正式版沒有立體書：那些貼圖和圖標只放在 3D 版
      closeBundle: () => (books ? ['check/3d/check', 'check/3d/share-art'] : ['pop', 'city', 'icon-3d']).forEach((d) => rmSync(`dist/${d}`, { recursive: true, force: true })),
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: books ? [] : ['favicon.svg', 'apple-touch-icon-180x180.png'],
      manifest: {
        name: books ? '點亮香港 3D' : '點亮香港',
        short_name: books ? '點亮 3D' : '點亮香港',
        description: '在香港十八區現場蓋章，把地圖一塊塊點亮。',
        lang: 'zh-Hant-HK',
        theme_color: '#F3EDDF',
        background_color: '#F3EDDF',
        display: 'standalone',
        orientation: 'portrait',
        start_url: base,
        scope: base,
        icons: [
          ...(books ? [] : [{ src: 'pwa-64x64.png', sizes: '64x64', type: 'image/png' }]),
          { src: `${icon}pwa-192x192.png`, sizes: '192x192', type: 'image/png' },
          { src: `${icon}pwa-512x512.png`, sizes: '512x512', type: 'image/png' },
          { src: books ? `${icon}pwa-512x512.png` : 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        // public/check/ 是內部的景點核對頁，不屬於 App：不預先緩存，也不要被 App 的離線頁面接管
        // pictos-traced（每個景點的描線圖案）還沒正式用，只有內部預覽頁 ?stamps=preview 用到：不放進每個用戶的離線緩存
        // 立體書（engine = three.js，貼圖和模型在 public/pop/）也不預先下載：看過一次才留着
        globIgnores: ['check/**', '**/pictos-traced-*.js', 'pop/**', 'city/**', '**/engine-*.js', ...(books ? ['*.png', 'index.html'] : ['icon-3d/**'])],
        // 3D 試用版：有網絡就一定開最新那一版（4 秒拿不到才用存着的）。正式版先出存着的、下次打開才換，
        // 但試用時 Chris 一打開就碰畫面，結果一直停在舊版，以為沒修好（2026-12-28）
        ...(books ? { navigateFallback: null } : {}),
        navigateFallbackDenylist: books ? [] : [/\/check\//],
        // Google Fonts 的字體檔：第一次載入後存起來，之後離線也能用
        runtimeCaching: [
          ...(books
            ? [
                {
                  urlPattern: ({ request }: { request: Request }) => request.mode === 'navigate',
                  handler: 'NetworkFirst' as const,
                  options: { cacheName: 'page-3d', networkTimeoutSeconds: 4, matchOptions: { ignoreSearch: true } },
                },
                {
                  // 新頁面配的檔案：離線副本還未更新好就斷網，也打得開
                  urlPattern: /\/check\/3d\/assets\/(index|places|workbox)[^/]*$/,
                  handler: 'CacheFirst' as const,
                  options: { cacheName: 'assets-3d', expiration: { maxEntries: 12 }, cacheableResponse: { statuses: [200] } },
                },
              ]
            : []),
          {
            // 立體書：每本約 2.8 MB，看過的留最近幾本，之後沒網絡也看得到（貼圖改了就加 src/pop/spots.ts 的 v）
            urlPattern: ({ url }) => url.pathname.includes('/pop/') || /\/assets\/engine-[^/]+\.js$/.test(url.pathname),
            handler: 'CacheFirst',
            options: { cacheName: 'pop', expiration: { maxEntries: 50 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // 沙盤的地形、樓、樹（約 2.6 MB）：下載一次就留着，之後打開快、沒網絡也看得到（改了就加 src/city/data.ts 的 CITY_V）
            urlPattern: ({ url }) => url.pathname.includes('/city/'),
            handler: 'CacheFirst',
            options: { cacheName: 'city', expiration: { maxEntries: 6 }, cacheableResponse: { statuses: [200] } },
          },
          {
            // 分享用的景點插畫（每張約 0.3 MB，不預先下載）：用過的留最近二十張，再分享不用等、離線也有
            urlPattern: ({ url }) => url.pathname.includes('/share-art/'),
            handler: 'CacheFirst',
            options: { cacheName: 'share-art', expiration: { maxEntries: 20 } },
          },
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'StaleWhileRevalidate',
            options: { cacheName: 'google-fonts-css' },
          },
          {
            urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-files',
              expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
 }
})
