import { writeFileSync, mkdtempSync, rmSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const args = process.argv.slice(2)
if (args.length !== 1 || !['--dry-run', '--production'].includes(args[0])) throw Error('Specify --dry-run or --production')
const dry = args[0] === '--dry-run'
function setting(key, example) {
  if (dry) return example
  const value = process.env[key]?.trim()
  if (!value) throw Error('Missing ' + key)
  return value
}
const config = {
  name: setting('WORKER_NAME', 'shtv-check'),
  main: resolve('index.js'),
  compatibility_date: '2026-06-01',
  rules: [{ type: 'Text', globs: ['**/*.html', '**/*.css', '**/*-admin.js'], fallthrough: false }],
  d1_databases: [{ binding: 'DB', database_id: 'local-db' }],
  r2_buckets: [{ binding: 'FILES', bucket_name: 'shtv-check' }]
}
if (!dry) {
  const account = setting('CLOUDFLARE_ACCOUNT_ID')
  const token = setting('CLOUDFLARE_API_TOKEN')
  const endpoint = 'https://api.cloudflare.com/client/v4/accounts/' + encodeURIComponent(account)
    + '/workers/scripts/' + encodeURIComponent(config.name) + '/settings'
  const response = await fetch(endpoint, {headers: {Authorization: 'Bearer ' + token}, redirect: 'error'})
  if (!response.ok) throw Error('Cannot verify live Worker settings: ' + response.status)
  const {result} = await response.json()
  const db = result.bindings.find(b => b.name === 'DB' && b.type === 'd1')
  const files = result.bindings.find(b => b.name === 'FILES' && b.type === 'r2_bucket')
  if (!db?.id || !files?.bucket_name) throw Error('Missing production DB or FILES binding')
  if (result.bindings.some(b => !['DB','FILES'].includes(b.name) && !['plain_text','secret_text','json'].includes(b.type)))
    throw Error('Review additional Worker bindings before deployment')
  config.d1_databases[0].database_id = db.id
  config.r2_buckets[0].bucket_name = files.bucket_name
  config.compatibility_date = result.compatibility_date || setting('WORKER_COMPATIBILITY_DATE')
  config.compatibility_flags = result.compatibility_flags || []
}
const dir = mkdtempSync(join(tmpdir(), 'shtv-build-'))
try {
  const file = join(dir, 'wrangler.json')
  writeFileSync(file, JSON.stringify(config))
  execFileSync('wrangler', ['deploy', '--config', file, '--keep-vars', ...(dry ? ['--dry-run'] : [])], {stdio:'inherit'})
} finally {
  rmSync(dir, {recursive:true, force:true})
}
