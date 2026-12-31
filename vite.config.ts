import { Agent as HttpsAgent } from 'node:https';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Node.js 19+ enables keep-alive on https.globalAgent by default (with a 5s
// idle-socket timeout). The Vite http-proxy path otherwise inherits that shared
// agent. If Fish or an intermediary closes an idle TLS connection before the
// agent discards it, the next request may reuse a stale socket and surface only
// as Failed to fetch. Use a dedicated non-pooling agent for Fish Audio; one fresh
// connection per synthesis avoids cross-request socket reuse.
const fishAudioProxyAgent = new HttpsAgent({ keepAlive: false, maxSockets: 1 });

export default defineConfig({
  plugins: [react()],
  // 相对路径：dist 可直接放到任意静态目录/子路径下
  base: './',
  server: {
    port: 5173,
    host: true,
    strictPort: true,
    // Fish Audio's native REST API is called through the local Vite server
    // during the Windows source-install workflow to avoid browser CORS.
    proxy: {
      '/__fish-audio': {
        target: 'https://api.fish.audio',
        changeOrigin: true,
        secure: true,
        // Do not inherit Node 19+'s keep-alive https.globalAgent. A fresh TLS
        // connection per request avoids reusing an upstream socket Fish/network
        // infrastructure may already have closed while idle.
        agent: fishAudioProxyAgent,
        // The browser uses one fixed 1700s Fish Audio deadline for every request.
        // Keep proxy limits above that deadline so the browser receives the real
        // upstream response or proxy error first.
        proxyTimeout: 1_710_000,
        timeout: 1_720_000,
        rewrite: (path) => path.replace(/^\/__fish-audio/, ''),
        configure: (proxy) => {
          console.info('[Fish Audio proxy] ready: dedicated HTTPS agent, keepAlive=false, maxSockets=1');
          proxy.on('proxyReq', (proxyReq, request) => {
            // Do not forward browser-origin metadata to Fish; the upstream request
            // should match the native server-to-server API contract.
            proxyReq.removeHeader('origin');
            proxyReq.removeHeader('referer');
            // Explicitly ask the upstream to close each connection after response.
            proxyReq.setHeader('Connection', 'close');
            console.info(`[Fish Audio proxy] forwarding ${request.method || 'REQUEST'} ${request.url || '/v1/tts'}`);
          });
          proxy.on('proxyRes', (proxyResponse, request) => {
            console.info(`[Fish Audio proxy] response HTTP ${proxyResponse.statusCode || 0} ${request.method || 'REQUEST'} ${request.url || '/v1/tts'}`);
          });
          proxy.on('error', (error, _request, response) => {
            const code = (error as Error & { code?: string }).code || 'UPSTREAM_PROXY_ERROR';
            const timedOut = code === 'ETIMEDOUT' || code === 'ESOCKETTIMEDOUT';
            const status = timedOut ? 504 : 502;
            console.error(`[Fish Audio proxy] ${status} ${code}: ${error.message}`);

            // Return a readable same-origin JSON response whenever the upstream
            // fails before headers are sent. The client can then distinguish a
            // local proxy/TLS failure from Fish API auth/model/quota errors.
            if (!response || response.headersSent || response.writableEnded || response.destroyed) return;
            response.writeHead(status, {
              'Content-Type': 'application/json; charset=utf-8',
              'Cache-Control': 'no-store',
              'Connection': 'close',
              'X-VN-Fish-Proxy-Error': '1',
            });
            response.end(JSON.stringify({
              status,
              code: `LOCAL_FISH_PROXY_${code}`,
              message: timedOut
                ? '本地代理连接 Fish Audio 超时。API 配置未被修改，请检查网络后重新检测。'
                : '本地代理连接 Fish Audio 上游失败。API 配置未被修改，请检查 DNS/TLS/网络后重新检测。',
            }));
          });
        },
      },
    },
  },
  build: { outDir: 'dist', chunkSizeWarningLimit: 1500 },
});
