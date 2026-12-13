import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { handleCheckAdminRequest, handleSignupRequest } from './server/authApi.mjs'
import { handleCleanupMessagesRequest } from './server/cleanupApi.mjs'

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = ''
    req.on('data', chunk => { raw += chunk })
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {})
      } catch (e) {
        reject(e)
      }
    })
    req.on('error', reject)
  })
}

function htibServerApiPlugin() {
  const attachMiddleware = (middlewares, mode) => {
    middlewares.use(async (req, res, next) => {
      const urlPath = req.url?.split('?')[0]
      if (
        req.method !== 'POST' ||
        (urlPath !== '/api/signup' && urlPath !== '/api/check-admin' && urlPath !== '/api/cleanup-messages')
      ) {
        return next()
      }
      try {
        const env = { ...process.env, ...loadEnv(mode, process.cwd(), '') }
        let result
        if (urlPath === '/api/signup') {
          result = await handleSignupRequest(await readJsonBody(req), env)
        } else if (urlPath === '/api/check-admin') {
          result = await handleCheckAdminRequest(req.headers.authorization, env)
        } else {
          result = await handleCleanupMessagesRequest(req.headers, env)
        }

        res.statusCode = result.status
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify(result.body))
      } catch (err) {
        res.statusCode = 500
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ error: err.message }))
      }
    })
  }

  return {
    name: 'htib-server-api',
    configureServer(server) {
      attachMiddleware(server.middlewares, server.config.mode)
    },
    configurePreviewServer(server) {
      attachMiddleware(server.middlewares, server.config.mode)
    }
  }
}

export default defineConfig({
  plugins: [react(), tailwindcss(), htibServerApiPlugin()],
  server: { port: 5173, host: true },
  build: { outDir: 'dist', sourcemap: false }
})
