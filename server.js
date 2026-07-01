// Production server for the TanStack Start build.
//
// `vite build` emits a framework-agnostic fetch handler (dist/server/server.js)
// plus static client assets (dist/client) — it does NOT listen on a port. This
// tiny host wraps them so a plain Node platform (Railway, etc.) can run the app:
//   • serves the built client assets, then
//   • hands every other request to the SSR / server-function handler,
//   • listening on the platform's $PORT (Railway injects it).
import { serve } from '@hono/node-server'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import handler from './dist/server/server.js'

const app = new Hono()

// Static assets (JS/CSS/images/favicon). serveStatic calls next() when a file
// isn't found, so page routes fall through to the SSR handler below.
app.use('/*', serveStatic({ root: './dist/client' }))

// Everything else → TanStack Start SSR + server functions.
app.all('/*', c => handler.fetch(c.req.raw))

const port = Number(process.env.PORT) || 3000
serve({ fetch: app.fetch, port, hostname: '0.0.0.0' }, info => {
  console.log(`▶ server listening on http://0.0.0.0:${info.port}`)
})