# 클라이언트 패치 기록 (본섭 · 테섭) — 설계

- 작성일: 2026-12-26
- 상태: **설계 승인**(2026-12-26, 사용자 「그렇게 진행해줘」). migration `20261226000000_add_client_releases` 작성 · 임시 DB 검증 · **개발 DB 적용 · seed 완료**(2026-12-26, 사용자 승인)
- 요청: 사용자 2026-12-26 「본섭 · 테섭 버전 짝은 중요한 기록이니 꾸준히 기록」, 「DB 테이블도 좋은 방안」
- 관련: [Electron 업데이트 및 소식](../../../../../../apps/electron/docs/REQUESTS/update-news.md)(본섭 Open API · 테섭 테스트월드 소식), [공지 기반 스킬 변경](../../../../../../apps/electron/docs/REQUESTS/notice-skill-changes.md)

## 왜 필요한가

- 테섭 버전과 본섭 버전은 짝이 있다. 차이가 1.2.416까지 214, 1.2.417부터 213이다(1.2.417 때 테섭 패치 두 번: 1.2.203 · 1.2.204). **고정 숫자가 아니어서** 날짜 · 공지로 맞춘 기록이 필요하다.
- 패치는 되돌릴 수 없어 과거 클라이언트는 다시 만들 수 없다. 언제 어떤 버전이 나왔는지가 비교 · 툴팁 작업의 기준이 된다.
- 기존 `game_data.game_data_versions`는 **DB에 적재한 데이터 버전**만 담는다(적재 상태 · 출시일). 이 표는 적재 여부와 관계없이 **실제 패치 이력**을 담는다. 두 표는 버전 문자열로 느슨하게 잇는다(외래키 없음: 적재하지 않은 버전도 기록해야 한다).

## 표

### `game_data.client_releases` — 패치 하나

| 열 | 형 | 설명 |
|---|---|---|
| `server` | text | `kms`(본섭) · `kmst`(테섭) |
| `version` | text | `1.2.422` |
| `minor` | int, 기본 0 | 마이너 패치 번호. 본섭 `1.2.419(5)` → 5, 테섭 `ver1.2.209 마이너(2)` → 2 |
| `released_on` | date, null 허용 | 패치일(한국 시간). 공지 날짜 또는 CDN 시각에서 |
| `cdn_path` | text, null 허용 | `Patch/00422/00421to00422.patch` · `PatchT/01209/01208to01209.patch`. 마이너 패치는 없을 수 있다 |
| `cdn_uploaded_at` | timestamptz, null 허용 | CDN 파일 Last-Modified |
| `test_starts_on` · `test_ends_on` | date, null 허용 | 테섭만: 테스트월드 운영기간(「2026.12.12~2026.12.17」). Prisma가 `daterange`를 지원하지 않아 두 열로 나눴다 |
| `paired_server` · `paired_version` | text, null 허용 | 짝 버전(테섭 1.2.209 ↔ 본섭 1.2.422). 양쪽 행에 함께 적는다 |
| `pair_status` | text, 기본 `inferred` | `inferred`(날짜로 추론) · `confirmed`(사람 확인) |
| `source` | text | 처음 기록한 곳: `cdn` · `openapi` · `testworld` · `manual` |
| `note` | text, null 허용 | 예: 「테섭 패치 두 번(203 · 204)」 |
| `created_at` · `updated_at` | timestamptz | |

- 기본키 `(server, version, minor)`. 색인 `(server, released_on)`.
- 검사: `server in ('kms','kmst')`, `pair_status in ('inferred','confirmed')`, `source in ('cdn','openapi','testworld','manual')`, 버전 형식 `^\d+\.\d+\.\d+$`(짝 버전도), `minor >= 0`.
- 운영기간은 테섭 행에만, 시작 ≤ 종료. 짝은 서버 · 버전을 함께 적고 다른 서버여야 한다.

### `game_data.client_release_notices` — 패치에 딸린 공지

한 패치에 공지가 여러 개다(본섭 1.2.422: 메카닉 리마스터 · 컨텐츠 · 이벤트).

| 열 | 형 | 설명 |
|---|---|---|
| `server` · `version` · `minor` | | `client_releases` 외래키 |
| `notice_source` | text | `openapi`(본섭 notice_id) · `testworld`(테스트월드 글 번호) |
| `notice_id` | int | 출처 안에서의 번호 |
| `title` · `url` | text | |
| `posted_on` | date | |

- 기본키 `(notice_source, notice_id)`. 검사 `notice_source in ('openapi','testworld')`, `notice_id > 0`. 패치가 지워지면 공지도 지운다(CASCADE).

## 쓰는 흐름 (구현은 승인 뒤)

1. **감지**(Electron main): 앱을 켤 때와 켜져 있는 동안 주기적으로(목요일 30분, 그 밖 3시간 — 패치는 거의 목요일).
   - 본섭: Open API 업데이트 공지 + CDN `Patch/<다음>` 확인
   - 테섭: CDN `PatchT/<다음>` 확인 + 테스트월드 소식(「클라이언트 1.2.X 릴리즈」 · 「운영기간 안내」 · 「마이너(n)」)
2. 새 버전이면 행을 넣고(멱등: 이미 있으면 빈 열만 채움), 알림 종으로 알린다.
3. 짝: 새 테섭 버전은 「다음에 나올 본섭 버전」과, 새 본섭 버전은 「직전 4~6일 안의 테섭 버전」과 `inferred`로 잇는다. 화면에서 확인하면 `confirmed`.
4. 처음 채우기(seed, 승인 필요): 이미 확인한 CDN 날짜(본섭 1.2.408~422, 테섭 1.2.180~209)와 공지 목록. 기존 행은 지우지 않는다.

## 결정 (2026-12-26 승인)

1. 표 두 개(`client_releases`, `client_release_notices`)와 위 열 구성
2. 스키마 `game_data`(게임 사실 기록)
3. 짝은 양쪽 행에 함께 적는다(별도 짝 표 없음)
4. 순서: migration 작성 → 개발 DB 적용 → seed → Electron 감지 · 기록 · 알림(모두 완료 2026-12-26)

## seed (2026-12-26)

- 출처 모으기 `pnpm --filter @maple/data-admin run collect:client-releases` → `data-admin/src/client-releases-sources.json`(커밋하는 스냅숏). CDN은 본섭 1.2.368 · 테섭 1.2.158부터 파일이 없을 때까지, 테스트월드 소식 전부(213개, 2023-10부터), 본섭 Open API 최근 20개.
- 입력 만들기 `db/src/admin/client-release-sources.ts`(순수 함수, 테스트 3개, `@maple/db/admin/client-release`로 data-admin과 Electron이 같이 쓴다):
  - 공지 제목: 「클라이언트 1.2.X(n) 릴리즈 / 업데이트 안내」, 「verX 마이너(버전)(n)」 → 패치(마이너), 「운영기간 안내(시작~끝)」 → 테섭 운영기간(끝 연도 생략 · 해 넘김 처리). 「정식 업데이트 시 변경될 주요사항」 · 우수테스터는 제외.
  - 날짜: CDN Last-Modified를 한국 날짜로(본섭 파일은 수요일 22시 GMT = 목요일 아침), CDN이 없으면 공지 날짜.
  - 짝: 본섭마다 직전 본섭 이후 ~ 이번 본섭 전의 테섭(마지막 테섭이 21일 안). 창에 테섭이 둘이면 둘 다 그 본섭과 짝, 본섭 note에 「테섭 패치 2번(…)」.
  - 릴리즈 공지 날짜와 CDN 날짜가 3일 넘게 다르면 note에 적는다(고르지 않음).
- 실행 `seed:client-releases`(`--dry-run`이면 표만 출력): 패치 128행(본섭 59 · 테섭 69, 마이너 포함) · 공지 115개 inserted, 다시 실행 → 128 unchanged.

### 확인된 것 · 미확인

- 확인: 짝 창에 테섭이 두 번 든 본섭 9개(381 · 384 · 386 · 389 · 392 · 398 · 404 · 405 · 417). 차이 214 → 213은 1.2.417(테섭 203 · 204).
- **미확인**: 테섭 1.2.171~174는 테스트월드 공지 버전과 CDN 번호가 한 칸 어긋난다(예: 「1.2.171 릴리즈」 공지 2024-04-11 = CDN `01171to01172` 날짜). CDN 01171(2024-03-18)이 따로 있었고, 1.2.175 운영(2024-06-27~)에는 릴리즈 공지가 없다. 기록은 CDN 번호를 따르고 note에 날짜 차이를 남겼다(162는 게시판 첫 글이라 5일 늦게 올라온 것으로 보임). 사람이 확인하면 `pair_status`를 `confirmed`로 바꾼다. 사용자도 당시 버전을 모른다(2026-12-26) — 지금 기록을 그대로 둔다.

## Electron 감지 · 기록 · 알림 (2026-12-26)

- main `services/news/client-release-watch.ts`: DB 기록의 마지막 본섭 · 테섭 버전 다음 CDN 파일을 HEAD로 최대 5개 확인 + 본섭 Open API · 테스트월드 목록 → `buildClientReleaseSeeds` → 새 패치와 최근 60일 패치만 `seedClientReleases`(빈 열만 채움: 나중에 생기는 짝 · 운영기간). 새로 넣은 패치만 돌려준다.
- 기록이 비어 있으면(seed 전) 앞으로 볼 기준이 없어 오류로 알린다. DB 접근 실패도 오류.
- renderer `useClientReleaseNotice`: 앱을 켤 때와 켜져 있는 동안 `nextCheckDelay`(목요일 30분, 그 밖 3시간)마다 확인, 새 패치마다 알림 종 「테섭 1.2.210 패치가 나왔습니다」(날짜 · 짝, 「소식 보기」). 실패는 세션에 한 번만 경고.
- IPC `news:check-releases`, preload `checkClientReleases`.
