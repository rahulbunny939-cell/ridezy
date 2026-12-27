/* global AbortSignal, console, fetch, process */
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createServer, loadEnv } from 'vite'

const url = 'http://localhost:3000'
const env = loadEnv('development', process.cwd(), ['VITE_', 'RIDEZY_'])
const response = await fetch(url + '/@vite/client', {
  signal: AbortSignal.timeout(4000),
  redirect: 'manual',
}).catch(() => null)

if (response?.ok && response.headers.get('content-type')?.includes('javascript')) {
  console.log('Vite is already running at ' + url + '. Skipping duplicate startup.')
} else if (env.RIDEZY_TEST_LOGIN === 'true' || !env.VITE_SUPABASE_URL) {
  // Without Supabase, or when asked to: add a local login whose codes go to a throwaway inbox.
  const { LOCAL_PATH, localLogin } = await import('./local-login.mjs')
  process.env.VITE_SUPABASE_URL = url + LOCAL_PATH
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY = 'local-test'
  process.env.SUPABASE_SECRET_KEY = 'local-test'
  const app = await createServer({ plugins: [localLogin()], server: { port: 3000, strictPort: true } })
  await app.listen()
  console.log('\n  Ridezy: ' + url + '\n  Test login is on. Codes appear here, so use a made-up email.\n')
} else {
  // Run the local CLI in the task process so closing the task also stops Vite.
  const cli = resolve('node_modules/vite/bin/vite.js')
  if (process.platform === 'win32') {
    process.env.PATH = dirname(process.execPath) + ';' + process.env.PATH
  }
  process.argv = [process.execPath, cli, 'dev', '--port', '3000', '--strictPort']
  await import(pathToFileURL(cli).href)
}
