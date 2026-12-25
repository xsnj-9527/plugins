import assert from 'node:assert/strict';
import test from 'node:test';
import {
  assertValidWorkerName,
  extractDoneSummary,
  extractScreenshots,
  isDonePost,
  parseMentions,
} from '../src/shared/validation.js';

test('assertValidWorkerName enforces grammar, reserved names, and shard length', () => {
  assert.equal(assertValidWorkerName('backend'), 'backend');
  assert.equal(assertValidWorkerName('ui_v2-a'), 'ui_v2-a');
  assert.throws(() => assertValidWorkerName('Coordinator'));
  assert.throws(() => assertValidWorkerName('coordinator'));
  assert.throws(() => assertValidWorkerName('coordinator-1'));
  assert.throws(() => assertValidWorkerName('all'));
  assert.throws(() => assertValidWorkerName('monitor'));
  assert.throws(() => assertValidWorkerName('-bad'));
  assert.throws(() => assertValidWorkerName('a'.repeat(23), { maxIndex: 10 }));
  assert.equal(assertValidWorkerName('coder', { maxIndex: 4 }), 'coder');
});

test('parseMentions resolves @member, @group prefixes, @all, and ignores code spans & emails', () => {
  const live = ['coordinator', 'coder-1', 'coder-2', 'verifier'];
  const r1 = parseMentions('请 @coder 检查进度，联系 test@example.com，忽略 `@verifier` 和 ```\n@all\n```', live);
  assert.deepEqual(r1.targets, ['coder-1', 'coder-2']);
  assert.deepEqual(r1.unknown, []);

  const r2 = parseMentions('@all 同步一下，另外问问 @ghost', live);
  assert.equal(r2.hasAll, true);
  assert.deepEqual(r2.targets, live);
  assert.deepEqual(r2.unknown, ['ghost']);
});

test('isDonePost and extractDoneSummary parse [done] conventions accurately', () => {
  assert.equal(isDonePost('@coordinator [done] 接口迁移完成\n测试全过'), true);
  assert.equal(isDonePost('[done] 全部完成'), true);
  assert.equal(isDonePost('还在调查，不是 `[done]`'), false);
  assert.equal(extractDoneSummary('@coordinator [done] 接口迁移完成\n第二行'), '接口迁移完成');
});

test('extractScreenshots parses image lines and ignores non-image extensions', () => {
  const body = [
    '@coordinator [done] 页面已渲染',
    'Screenshot: C:\\tmp\\dark.png | 暗色总览面板',
    '- Screenshot: ./shots/light.webp | 浅色追踪页',
    'Screenshot: /etc/passwd | 恶意非图片路径',
  ].join('\n');
  const shots = extractScreenshots(body);
  assert.equal(shots.length, 2);
  assert.equal(shots[0].path, 'C:\\tmp\\dark.png');
  assert.equal(shots[0].caption, '暗色总览面板');
  assert.equal(shots[1].path, './shots/light.webp');
});
