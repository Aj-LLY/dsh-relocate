// 构建：client.js = client.src.js 直接产出（不再打包任何上游浏览器端）。
// 生成物由本脚本写出，请勿手改。
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (relative) => readFileSync(join(root, relative), 'utf8').replace(/^\uFEFF/, '');

function extractFactory(source, label) {
  const loadIndex = source.indexOf('__ModuleLoader__.load({');
  if (loadIndex < 0) throw new Error('无法识别模块包装: ' + label);
  const rest = source.slice(loadIndex);
  const match = /factory\s*(?::\s*)?\(?\s*require\s*\)?\s*(?:=>\s*)?\{/.exec(rest);
  if (!match) throw new Error('无法识别 factory 定义: ' + label);
  let body = rest.slice(match.index + match[0].length);
  body = body.replace(/\s*\}\);?\s*$/, '');
  body = body.replace(/\s*\},?\s*$/, '');
  return body;
}

const own = extractFactory(read('client.src.js'), 'client.src.js');

const out = `// 由 scripts/build-client.mjs 生成；请修改 client.src.js 后重新构建。
window.__ModuleLoader__.load({
  id: 'dsh-workspace-relocate',
  factory(require) {
    const ownModule = (function () {
${own}
    })();
    return ownModule;
  },
});
`;

writeFileSync(join(root, 'client.js'), out, 'utf8');
console.log('client.js 已生成:', out.length, '字节');