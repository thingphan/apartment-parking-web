// npm install 후 브라우저용 ES 모듈과 라이선스를 로컬 정적 경로로 준비.
import { mkdir, copyFile } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const dest = new URL('public/vendor/three/', root);
await mkdir(dest, { recursive: true });
for (const name of ['three.module.js', 'three.core.js']) {
  await copyFile(new URL(`node_modules/three/build/${name}`, root), new URL(name, dest));
}
await copyFile(new URL('node_modules/three/LICENSE', root), new URL('LICENSE', dest));
console.log('Three.js 브라우저 모듈 준비 완료');
