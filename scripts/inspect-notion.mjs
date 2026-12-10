// 「기록」 페이지 안쪽 구조만 찍어 봄 (글 내용은 찍지 않음: 공개 저장소 실행 기록)
const token = process.env.NOTION_TOKEN.trim();
const raw = process.env.NOTION_DB_ID.split('?')[0].replace(/-/g, '');
const dbId = raw.match(/[0-9a-f]{32}/gi).pop();
const api = async (path, body) => {
  const r = await fetch('https://api.notion.com/v1/' + path, { method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return r.json();
};
const q = await api(`databases/${dbId}/query`, { page_size: 4, sorts: [{ timestamp: 'created_time', direction: 'descending' }] });
async function walk(id, depth) {
  let cur, out = [];
  do {
    const r = await api(`blocks/${id}/children?page_size=100${cur ? '&start_cursor=' + cur : ''}`);
    out.push(...r.results); cur = r.has_more ? r.next_cursor : null;
  } while (cur);
  const counts = {};
  for (const b of out) counts[b.type] = (counts[b.type] || 0) + 1;
  console.log(`${'  '.repeat(depth)}블록 ${out.length}개: ${JSON.stringify(counts)}`);
  for (const b of out) {
    if (b.type === 'child_database') {
      const db = await api(`databases/${b.id}`);
      console.log(`${'  '.repeat(depth)}  ▸ 하위 DB 칸: ${Object.entries(db.properties).map(([n, p]) => `${p.type}`).join(', ')}`);
      const rows = await api(`databases/${b.id}/query`, { page_size: 100 });
      console.log(`${'  '.repeat(depth)}  ▸ 하위 DB 행 ${rows.results.length}개${rows.has_more ? '+' : ''}`);
    } else if (b.has_children && depth < 2) await walk(b.id, depth + 1);
  }
}
for (const pg of q.results) {
  const d = Object.values(pg.properties).find(p => p.type === 'date');
  console.log(`\n페이지 (날짜 ${d?.date?.start || '-'})`);
  await walk(pg.id, 1);
}
