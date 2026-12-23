import fs from 'node:fs';
fs.rmSync('.test-build', { recursive: true, force: true });
fs.mkdirSync('.test-build', { recursive: true });
fs.writeFileSync('.test-build/package.json', '{"type":"commonjs"}\n');
