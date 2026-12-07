import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// 스킬 글의 크기: 설명(머리의 description)은 스킬이 깔린 프로젝트의 모든 대화에 실리고, 본문은 스킬을 부를 때마다 통째로 읽힌다.
// 설명은 스킬 규격의 1,024자 안, 본문은 500줄 · 64KB 안에 두고, 자세한 것은 references/ 로 내린다(본문에서 바로 거는 한 단 깊이).
// 판마다(한국어판 skills/openticket/, 영어판 skills/openticket/en/) 같은 한도. init 은 보드 언어의 판 하나를 깖
const ROOT = fileURLToPath(new URL('../skills/openticket/', import.meta.url));

for (const [lang, SKILL] of [['ko', ROOT], ['en', `${ROOT}en/`]]) {
  const text = readFileSync(`${SKILL}SKILL.md`, 'utf8');
  const front = text.match(/^---\n([\s\S]*?)\n---\n/);
  const body = front ? text.slice(front[0].length) : '';
  const description = front?.[1].match(/^description: (.*)$/m)?.[1] ?? '';

  test(`스킬 머리(${lang}): 이름과 설명이 있고 설명은 1,024자 안`, () => {
    assert.ok(front, '머리(---) 없음');
    assert.match(front[1], /^name: openticket$/m);
    assert.ok(description.length > 0, '설명 없음');
    assert.ok([...description].length <= 1024, `설명 ${[...description].length}자`);
  });

  test(`스킬 본문(${lang}): 500줄 · 65,536바이트 안`, () => {
    const lines = body.split('\n').length - 1;
    const bytes = Buffer.byteLength(body);
    assert.ok(lines <= 500, `본문 ${lines}줄`);
    assert.ok(bytes <= 65_536, `본문 ${bytes}바이트`);
  });

  test(`스킬 본문(${lang})이 거는 참고 파일은 모두 있고, references/ 의 파일은 모두 본문에서 걸림`, () => {
    const linked = new Set([...body.matchAll(/\]\(references\/([^)#]+)\)/g)].map((m) => m[1]));
    const files = readdirSync(`${SKILL}references`).filter((name) => name.endsWith('.md'));
    for (const name of linked) assert.ok(files.includes(name), `없는 참고 파일: ${name}`);
    for (const name of files) assert.ok(linked.has(name), `본문에서 걸지 않은 참고 파일: ${name}`);
  });
}
