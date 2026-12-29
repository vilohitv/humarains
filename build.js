// Expands source/*.txt (and the binary assets) into .build/, which is what actually runs.
const fs = require('fs'), path = require('path');
const root = __dirname, out = path.join(root, '.build');
fs.rmSync(out, { recursive: true, force: true });
const write = (p, data) => { const f = path.join(out, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
for (const name of fs.readdirSync(path.join(root, 'source'))) {
  const parts = fs.readFileSync(path.join(root, 'source', name), 'utf8').split('\n//@@file ').slice(1);
  for (const part of parts) { const i = part.indexOf('\n'); write(part.slice(0, i), part.slice(i + 1)); }
}
for (const p of ['public', 'package.json', 'package-lock.json', 'Dockerfile', 'render.yaml', 'README.md', '.env.example', '.github']) {
  if (fs.existsSync(path.join(root, p))) fs.cpSync(path.join(root, p), path.join(out, p), { recursive: true });
}
