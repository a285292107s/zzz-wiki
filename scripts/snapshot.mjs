import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, writeFileSync } from 'node:fs'

const deploy = process.argv.includes('--deploy')
const base = deploy ? 'dist/' : 'public/'
const hash = createHash('sha256')
function include(path) {
  const entries = readdirSync(base + path, { withFileTypes: true }).sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0)
  for (const entry of entries) {
    const file = path + '/' + entry.name
    if (entry.isDirectory()) include(file)
    else if (file !== 'data/snapshot.json') {
      hash.update(file).update('\0').update(createHash('sha256').update(readFileSync(base + file)).digest())
    }
  }
}
include('data')
include('fonts')
include('og/agents')
hash.update(readFileSync('src/data/changes.json'))
const digest = hash.digest('hex')
if (deploy) writeFileSync('dist/data/snapshot.json', JSON.stringify({ digest }))
else console.log(digest)
