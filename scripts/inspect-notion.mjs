// 「기록」 페이지 안쪽 순서·체크 여부만 찍음 (글 내용은 찍지 않음)
const token = process.env.NOTION_TOKEN.trim();
const dbId = process.env.NOTION_DB_ID.split('?')[0].replace(/-/g, '').match(/[0-9a-f]{32}/gi).pop();
const api = async (path, body) => {
  const r = await fetch('https://api.notion.com/v1/' + path, { method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${token}`, 'Notion-Version': '2022-06-28', 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body) });
  if (!r.ok) throw new Error(r.status + ' ' + await r.text());
  return r.json();
};
const kids = async id => (await api(`blocks/${id}/children?page_size=100`)).results;
const tag = b => b.type === 'to_do' ? (b.to_do.checked ? 'to_do✓' : 'to_do☐')
  : b.type.startsWith('heading') ? `${b.type}(${(b[b.type].rich_text || []).map(t => t.plain_text).join('').length}자)` : b.type;
const q = await api(`databases/${dbId}/query`, { page_size: 30, sorts: [{ timestamp: 'created_time', direction: 'descending' }] });
let tot = 0, chk = 0;
for (const [i, pg] of q.results.entries()) {
  const top = await kids(pg.id);
  for (const b of top) if (b.type === 'to_do') { tot++; if (b.to_do.checked) chk++; }
  if (i < 2) {
    console.log('\n페이지 순서: ' + top.map(tag).join(' · '));
    for (const cl of top.filter(b => b.type === 'column_list'))
      for (const col of await kids(cl.id)) console.log('  칸: ' + (await kids(col.id)).map(tag).join(' · '));
  }
}
console.log(`\n최근 ${q.results.length}쪽 맨 위 할 일: ${tot}개 중 체크 ${chk}개`);
