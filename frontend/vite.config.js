import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 백엔드 CORS 가 허용하는 화면 주소 (backend application.yml allowed-origins)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // npm test (vitest): 브라우저 대신 jsdom 에서 화면을 띄움. 시험 파일은 *.test.js(x)
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.js'] },
  server: {
    // 개발 중 /api 요청은 백엔드로 넘김 → 코드에 서버 주소를 쓰지 않아도 되고 CORS 문제도 없음
    // 백엔드 주소가 다르면 VITE_API_PROXY_TARGET=http://주소:포트 npm run dev
    proxy: {
      '/api': {
        target: process.env.VITE_API_PROXY_TARGET || 'http://localhost:8080',
        changeOrigin: true,
        // 브라우저는 같은 주소(Vite)로 부르므로 Origin 을 떼고 넘김. 안 떼면 5173 이 아닌 포트(3400 등)에서
        // POST(로그인·회원가입·글쓰기)가 백엔드 CORS 명단에 걸려 403 "Invalid CORS request" (11/18)
        configure: (proxy) => proxy.on('proxyReq', (req) => req.removeHeader('origin')),
      },
    },
  },
})
