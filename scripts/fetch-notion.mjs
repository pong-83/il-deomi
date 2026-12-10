// 노션 「기록」 DB → data/records.json
// 필요한 환경 변수
//   NOTION_TOKEN       노션 통합(Internal integration) 열쇠  ← 저장소 비밀값
//   NOTION_DB_ID       「기록」 DB 주소 또는 32자리 ID        ← 저장소 비밀값
// 선택
//   SHOW_TITLES        true 면 업무 이름을 그대로 공개. 그 밖엔 이름을 빼고 개수만 남김
//   NOTION_TITLE_PROP  업무 이름 칸 이름 (비우면 제목 칸을 자동으로 찾음)
//   NOTION_DATE_PROP   날짜 칸 이름 (비우면 날짜 칸을 자동으로 찾음)
//   ONLY_CHECKED       true 면 체크한 할 일만 셈 (기본: 전부)
// 기록 쪽(날짜별 페이지) 안의 할 일 체크박스 하나 = 업무 하나
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const OUT = new URL('../data/records.json', import.meta.url);
const token = (process.env.NOTION_TOKEN || '').trim();
const rawId = (process.env.NOTION_DB_ID || '').split('?')[0].replace(/-/g, '');
const dbId = (rawId.match(/[0-9a-f]{32}/gi) || []).pop();
const showTitles = /^(1|true|yes|on)$/i.test((process.env.SHOW_TITLES || '').trim());
const wantTitle = (process.env.NOTION_TITLE_PROP || '').trim();
const wantDate = (process.env.NOTION_DATE_PROP || '').trim();

if (!token || !dbId) {
  console.error('NOTION_TOKEN 과 NOTION_DB_ID 가 필요합니다.');
  process.exit(1);
}

async function notion(path, body) {
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://api.notion.com/v1/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        'Notion-Version': '2022-06-28',
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429 && attempt < 5) {
      await new Promise(r => setTimeout(r, (Number(res.headers.get('retry-after')) || 2) * 1000));
      continue;
    }
    if (!res.ok) throw new Error(`노션 ${res.status}: ${await res.text()}`);
    return res.json();
  }
}

const db = await notion(`databases/${dbId}`);
const props = Object.entries(db.properties || {});

const titleName = wantTitle || (props.find(([, p]) => p.type === 'title') || [])[0];
const dates = props.filter(([, p]) => p.type === 'date').map(([n]) => n);
const dateName = wantDate
  || dates.find(n => /^(날짜|일자|date)$/i.test(n.trim()))
  || dates.find(n => /날짜|일자|date/i.test(n))
  || dates[0];

console.log(`DB 칸: ${props.map(([n, p]) => `${n}(${p.type})`).join(', ')}`);
console.log(`→ 업무 이름: ${titleName || '없음'} / 날짜: ${dateName || '만든 시각(created_time)'}`);
console.log(`→ 이름 공개: ${showTitles ? '예' : '아니오 (개수만)'}`);

const pages = [];
let cursor;
do {
  const q = await notion(`databases/${dbId}/query`, {
    page_size: 100,
    start_cursor: cursor,
    ...(dateName ? { sorts: [{ property: dateName, direction: 'ascending' }] } : {}),
  });
  pages.push(...q.results);
  cursor = q.has_more ? q.next_cursor : undefined;
} while (cursor);

const kst = iso => new Date(new Date(iso).getTime() + 9 * 3600e3).toISOString().slice(0, 10);

// 페이지 안의 할 일(체크박스) 하나 = 업무 하나 = 글자 하나
// 하위 페이지·하위 DB 안은 보지 않음. 단·토글·콜아웃 안의 할 일은 셈
const DIVE = new Set(['column_list', 'column', 'toggle', 'callout', 'synced_block', 'quote',
  'heading_1', 'heading_2', 'heading_3', 'bulleted_list_item', 'numbered_list_item']);
async function todosOf(blockId, depth = 0) {
  const out = [];
  let cur;
  do {
    const r = await notion(`blocks/${blockId}/children?page_size=100${cur ? `&start_cursor=${cur}` : ''}`);
    for (const b of r.results) {
      if (b.type === 'to_do') out.push(b);
      else if (b.has_children && DIVE.has(b.type) && depth < 3) out.push(...await todosOf(b.id, depth + 1));
    }
    cur = r.has_more ? r.next_cursor : undefined;
  } while (cur);
  return out;
}
const onlyChecked = /^(1|true|yes|on)$/i.test((process.env.ONLY_CHECKED || '').trim());
console.log(`→ 셀 할 일: ${onlyChecked ? '체크한 것만' : '전부'}`);

const byMonth = {};
const work = [];
for (const pg of pages) {
  if (pg.archived || pg.in_trash) continue;
  const dp = dateName && pg.properties[dateName];
  let date = dp && dp.date && dp.date.start;
  if (date) date = date.length > 10 ? (/[zZ]|[+-]\d\d:\d\d$/.test(date) ? kst(date) : date.slice(0, 10)) : date;
  else if (!dateName) date = kst(pg.created_time);
  if (!date) continue; // 날짜가 비어 있는 기록은 건너뜀
  work.push({ pg, date });
}

// 노션 요청 제한(초당 3회 안팎)에 맞춰 세 쪽씩
let done = 0;
async function worker() {
  while (work.length) {
    const { pg, date } = work.shift();
    const todos = await todosOf(pg.id);
    todos.forEach((b, n) => {
      if (onlyChecked && !b.to_do.checked) return;
      const rec = { id: createHash('sha1').update(b.id).digest('hex').slice(0, 12), date, n };
      if (showTitles) {
        const t = (b.to_do.rich_text || []).map(x => x.plain_text).join('').trim();
        if (t) rec.title = t;
      }
      (byMonth[date.slice(0, 7)] ||= []).push(rec);
    });
    if (++done % 20 === 0) console.log(`  ${done}쪽 읽음`);
  }
}
await Promise.all([worker(), worker(), worker()]);

const sorted = {};
for (const k of Object.keys(byMonth).sort()) {
  sorted[k] = byMonth[k].sort((a, b) => a.date.localeCompare(b.date) || a.n - b.n || a.id.localeCompare(b.id));
}
const next = JSON.stringify(sorted, null, 1) + '\n';
const prev = await readFile(OUT, 'utf8').catch(() => '');

const total = Object.values(sorted).reduce((n, l) => n + l.length, 0);
console.log(`기록 ${pages.length}쪽 → 업무 ${total}개, ${Object.keys(sorted).length}개 달`);
if (prev === next) { console.log('바뀐 내용 없음'); process.exit(0); }
await mkdir(new URL('../data/', import.meta.url), { recursive: true });
await writeFile(OUT, next);
console.log('data/records.json 을 새로 썼습니다');
