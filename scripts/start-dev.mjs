import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const url = 'http://localhost:3000'
const response = await fetch(url + '/@vite/client', {
  signal: AbortSignal.timeout(4000),
  redirect: 'manual',
}).catch(() => null)

if (response?.ok && response.headers.get('content-type')?.includes('javascript')) {
  console.log('Vite is already running at ' + url + '. Skipping duplicate startup.')
} else {
  // Run the local CLI in the task process so closing the task also stops Vite.
  const cli = resolve('node_modules/vite/bin/vite.js')
  if (process.platform === 'win32') {
    process.env.PATH = dirname(process.execPath) + ';' + process.env.PATH
  }
  process.argv = [process.execPath, cli, 'dev', '--port', '3000', '--strictPort']
  await import(pathToFileURL(cli).href)
}
