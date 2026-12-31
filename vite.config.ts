import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

const local = { host: '127.0.0.1', strictPort: true }
export default defineConfig({
  plugins: [
    react(),
    {
      name: 'retire-old-preview-worker',
      // Earlier previews cached the production app on the development origin.
      // Allow that worker to update and retire without erasing any saved plans.
      configureServer(server) {
        server.middlewares.use('/sw.js', (_req, res) => {
          res.writeHead(200, { 'Content-Type': 'text/javascript', 'Cache-Control': 'no-store' })
          res.end(`
            self.addEventListener('install', e => e.waitUntil(self.skipWaiting()))
            self.addEventListener('activate', e => e.waitUntil(self.registration.unregister()))
          `)
        })
      },
    },
  ],
  server: { ...local, port: 45819 },
  preview: {
    ...local,
    port: 49387,
    headers: { 'X-Daymark-Preview': '1', 'Cache-Control': 'no-cache, must-revalidate' },
  },
})
