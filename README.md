# 일 더미

한 달 동안 한 일이 여러 나라 말과 여러 서체의 찌그러진 글자가 되어 떨어지고, 바닥에 더미처럼 쌓이는 개인 사이트.

- `index.html` — 사이트 전체 (Matter.js 0.19, `vendor/`에 포함)
- `data/records.json` — 달별 기록. 사이트는 이 파일만 읽음
- `scripts/fetch-notion.mjs` — 노션 「기록」 DB → `data/records.json`
- `.github/workflows/site.yml` — 매일 새벽 4:17(한국 시간) 갱신 + 깃허브 페이지 배포

## 처음 한 번 설정

1. **노션 열쇠 만들기**: https://www.notion.so/my-integrations → 새 통합(Internal) → 열쇠 복사
2. **「기록」 DB에 연결**: DB 오른쪽 위 `···` → 연결(Connections) → 방금 만든 통합 추가
3. **저장소 비밀값** (Settings → Secrets and variables → Actions → *Secrets*)
   - `NOTION_TOKEN` — 1번의 열쇠
   - `NOTION_DB_ID` — 「기록」 DB 주소 전체 또는 32자리 ID
4. **저장소 변수** (같은 화면 → *Variables*, 모두 선택)
   - `SHOW_TITLES` — `true`면 업무 이름을 그대로 공개. 비워 두면 이름을 빼고 「일」의 여러 언어 표기만 떨어짐(개수만 반영)
   - `ONLY_CHECKED` — `true`면 체크한 할 일만 셈. 비워 두면 할 일 체크박스 전부
   - `NOTION_TITLE_PROP`, `NOTION_DATE_PROP` — 칸 이름을 자동으로 못 찾을 때만. 실행 기록 첫 줄에 DB의 칸 목록이 찍힘
5. **페이지**: Settings → Pages → Source를 *GitHub Actions*로
6. Actions 탭 → 「기록 갱신 + 페이지 배포」 → *Run workflow*로 첫 실행

처음 들어 있는 `data/records.json`은 화면 확인용 견본입니다. 첫 실행 때 노션 기록으로 바뀝니다.

## 동작 메모

- 날짜별 「기록」 페이지 안의 **할 일 체크박스 하나 = 글자 하나**. 단·토글 안의 할 일도 세고, 하위 페이지 안은 세지 않습니다.

- 월 목록 1~12월은 최근 12개월입니다. 지금이 12월이면 1~12월은 올해, 지금이 3월이면 4~12월은 작년입니다.
- 같은 기록은 늘 같은 언어·서체·모양으로 나옵니다. 노션 페이지 ID로 정한 난수를 쓰기 때문입니다.
- 그달 첫 글자는 납작한 검정 「일」, 둘째는 길쭉한 빨간 「work」로 고정입니다.
- `data/records.json`을 못 읽으면 「일」과 「work」 두 글자만 쌓입니다.
- 서체는 구글 폰트에서 실제로 쓰는 글자만 잘라 받고(`text=`), 다 받은 뒤에 그립니다. 9초가 넘으면 그냥 시작합니다.
