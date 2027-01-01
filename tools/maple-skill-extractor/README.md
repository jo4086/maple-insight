# Maple Skill Extractor

메이플스토리 KMS의 WZ 파일에서 스킬 아이콘을 추출하기 위한 C# CLI 도구입니다.

## 목적

`Base.wz`에 포함된 스킬 데이터를 탐색하여 스킬 ID별 아이콘을 PNG 파일로 추출합니다.

추출 대상:

- `icon` — 기본 스킬 아이콘
- `iconMouseOver` — 마우스 오버 아이콘
- `iconDisabled` — 비활성화 아이콘

추출한 이미지는 Maple Insight 프로젝트의 게임 에셋으로 활용할 수 있도록 구성합니다.

## 개발 환경

- OS: Windows 10
- .NET SDK: 8.0
- Target Framework: `net8.0-windows`
- Language: C#
- WZ Parser: WzComparerR2 seotbeo 배포본의 WzLib

WSL에서 소스코드를 관리하며 Windows의 .NET SDK를 이용해 빌드 및 실행합니다.

## 디렉터리 구조

```text
maple-skill-extractor/
├── lib/                          # 위컴알 DLL (버전별 보관)
│   ├── ACTIVE                    # 빌드에 쓰는 버전 태그 (예: m26111600)
│   └── m26111600/                # WzComparerR2.WzLib.dll, WzComparerR2.Common.dll
├── references/                   # 역컴파일 API 참고 자료
│   ├── Wz_File.md
│   ├── Wz_Image.md
│   ├── Wz_Node.md
│   ├── Wz_Png.md
│   └── Wz_Structure.md
├── Program.cs                    # CLI 진입점
├── maple-skill-extractor.csproj  # 프로젝트 설정
└── README.md
```

## 주요 API

| 클래스         | 역할                           |
| -------------- | ------------------------------ |
| `Wz_Structure` | WZ 파일 로드 및 구조 관리      |
| `Wz_File`      | WZ 파일 정보 및 내부 노드 접근 |
| `Wz_Image`     | IMG 데이터 추출 및 해제        |
| `Wz_Node`      | 노드 탐색 및 데이터 접근       |
| `Wz_Png`       | PNG 이미지 데이터 추출         |

API 상세 내용은 `references/` 문서를 참고합니다.

## 위컴알 DLL 버전

`lib/<태그>/`에 seotbeo WzComparerR2 릴리스(`WCR2_seotbeo_<태그>.zip`)의 `net8.0-windows/Lib/WzComparerR2.WzLib.dll`, `WzComparerR2.Common.dll`을 버전별로 보관합니다. 빌드는 `lib/ACTIVE`에 적힌 버전을 참조하고, `-p:WcrLibVersion=<태그>`로 바꿀 수 있습니다. 해당 폴더에 DLL이 없으면 빌드가 실패합니다. 이전 버전 폴더는 지우지 않으며, `lib/ACTIVE`만 되돌리면 이전 DLL로 돌아갑니다.

Electron은 앱을 켤 때 GitHub 최신 릴리스를 확인하고, 데이터 업로드 화면의 「위컴알 업데이트」로 다음을 순서대로 합니다(개발 실행에서만).

1. 릴리스 zip을 내려받아 GitHub의 sha256과 맞춰 봅니다.
2. Windows `tar`로 풀고 새 DLL을 `lib/<태그>/`에 보관합니다. 이미 있으면 내용이 같은지만 확인합니다.
3. 새 DLL로 추출기를 임시 폴더에 시험 빌드하고, 지금 추출기와 `export-skill-tables` 결과(CSV 6개)를 비교합니다.
4. 위컴알 설치 폴더(`MAPLE_WCR2_DIR`, 기본 `D:\DownloadFiles\WzComparerR2`)에 덮어씁니다. zip에 `Setting.config`가 없어 설정은 유지되며, 설치 버전은 `.maple-insight-release`에 남깁니다.
5. `lib/ACTIVE`를 새 태그로 바꾸고 추출기를 다시 빌드합니다. 실패하면 이전 값으로 되돌립니다.

바뀐 `lib/<태그>/`와 `lib/ACTIVE`는 직접 확인한 뒤 커밋합니다.

2026-12-09 검증: 임시 설치 폴더로 m26111600 업데이트 전체 흐름을 실행해 CSV가 이전과 같음을 확인했고, `lib/ACTIVE`를 임시로 m26102401로 둔 상태에서 실행해 m26111600으로 전환·재빌드되는 것을 확인했습니다.

## 설치 및 빌드

Windows에 .NET 8 SDK가 설치되어 있어야 합니다.

WSL에서 프로젝트 디렉터리로 이동한 후 실행합니다.

```bash
dotnet.exe restore
dotnet.exe build
```

`Base.wz`가 분할 WZ 형식이면 함께 있는 `.ini`와 하위 WZ 폴더를 WzLib로 읽습니다. Windows .NET에서 실행하므로 WZ와 출력 경로는 Windows 경로로 전달합니다.

```powershell
dotnet run -- --wz D:\Game\Maple\Data\Base\Base.wz --output D:\skill-images\skills\1.2.419 --job-id 112
dotnet run -- --wz D:\Game\Maple\Data\Base\Base.wz --output D:\skill-images\skills\1.2.419 --job-ids 000,100,110,111,112,114
dotnet run -- --wz D:\Game\Maple\Data\Base\Base.wz --output D:\skill-images\skills\1.2.421 --all
```

WSL에서 Windows `dotnet.exe`를 호출할 때 출력 위치가 WSL 파일 시스템이라면 `--output`에 Windows UNC 경로를 전달합니다. `--output`은 데이터 버전 디렉터리까지 지정합니다. Electron은 선택한 데이터 버전을 경로에 붙여 전달하고, CLI를 직접 실행할 때는 호출자가 올바른 버전 디렉터리를 선택해야 합니다. CLI는 전달받은 전직 ID를 숫자 오름차순으로 한 번씩 처리합니다. 직업 관계는 CLI에 포함하지 않으며 호출자가 연결된 전직 ID 목록을 전달합니다. 이미 존재하는 PNG는 같은 출력 디렉터리에서만 재사용하고 누락된 파일만 다시 생성합니다.

기존 버전 미지정 출력은 사용자가 `1.2.419` 추출 결과로 확인했으며, 전직 폴더 23개와 PNG 986개를 `output/skills/1.2.419/`로 이전했습니다.

## 장비 · 펫 · 세트 효과 (export-equipment)

`maple-skill-extractor export-equipment --wz <Base.wz> --output <폴더> [--include-cosmetic] [--icons <폴더>]`

툴팁을 조립할 데이터를 JSON으로 내보낸다. 해석은 위컴알 `Gear.CreateFromNode` · `Item.CreateFromNode` · `SetItem.CreateFromNode`와 같아서 위컴알 툴팁과 수치가 맞는다.

| 파일 | 내용 |
|---|---|
| `equipment.json` | Character 아래 장비 폴더의 모든 장비. 일반 · 캐시 · 안드로이드 · 기계 심장 · 펫 장비 · 라이딩 · 심볼 등이고, 외형(Face · Hair)은 `--include-cosmetic`일 때만 넣는다. 항목: `id`, `category`(폴더), `gearType`, `cash`, `name`, `desc`, `props`(GearPropType 이름 → 값, 0 제외), `variableStat`, `options`(잠재 요약), `setItemId`, `icon`(아이콘 유무), `info`(info 아래 스칼라 값 원본) |
| `pets.json` | Item/Pet의 펫. `id`, `name`, `desc`, `props`(ItemPropType), `specs`, `info` |
| `set-items.json` | Etc/SetItemInfo의 세트. `setItemId`, `name`, `completeCount`, `itemIds`(부위 번호 → 대표 이름 · 종류 · ID 목록), `effects`(세트 수 → 효과 이름 → 값. 잠재 옵션 · 몬스터별 옵션은 위컴알 요약 문자열) |
| `equipment-summary.json` | 입력 경로, 만든 시각, 폴더별 개수, 펫 · 세트 수, 오류 수, 걸린 초 |

- `--icons <폴더>`: 장비 · 펫 아이콘을 `<ID>.png`로 저장한다. Electron 개발 실행은 `output/equipment/`를 읽는다(Git 제외). 1.2.422 기준 22,940장이고, 아이콘을 저장하면 약 3분 걸린다.
- 진행 줄: `STATE <폴더> <개수>`, `SUMMARY gears= pets= sets= icons= errors= seconds=`. 장비 하나가 실패해도 계속하고 `ERROR <폴더>/<IMG> <메시지>`를 표준 오류에 낸다.
- 1.2.422(2026-12-30):
  - 장비 22,316 · 펫 624 · 세트 649 · 오류 0, 27.5초
  - 데스티니 세이버 등 표본은 `packages/game-data/equipment`의 손 입력 값과 같다.
- 툴팁 PNG는 [maple-tooltip-compare](../maple-tooltip-compare/README.md)의 `--render --gears/--items`로 그린다.

## 데이터 형식

현재 KMS 클라이언트는 스킬 데이터를 다음과 같이 나눠 저장합니다.

| 위치                      | 내용                                                                                  |
| ------------------------- | ------------------------------------------------------------------------------------- |
| `Data/Packs/Skill_*.ms`   | 직업 스킬 IMG(`Skill/{jobID}.img`). 아이콘은 1×1 자리 표시 PNG와 `_outlink`만 가진다. |
| `Data/Skill/_Canvas/*.wz` | 실제 아이콘 Canvas(`Skill/_Canvas/{jobID}.img/...`).                                  |
| `Data/Skill/Skill.wz`     | 사실상 빈 목차. `Dragon`, `MobSkill` 하위 폴더만 연결한다.                            |

`LoadKMST1125DataWz`는 `.wz` 폴더만 읽으므로 추출기는 `Data/Packs/*.ms`를 `LoadMsFile`로 추가로 불러옵니다. 2026-11-19 본섭 패치 이후의 `_Canvas` WZ는 기존 `PKG1` 헤더가 아닌 새 형식이라 WzLib `m26111600` 이상이 필요합니다. `m26041600`에서는 `_Canvas`가 트리에 붙지 않습니다.

이전 추출기는 `.ms`를 읽지 않고 트리 전체에서 `{jobID}.img` 이름만 찾았기 때문에 실제로는 `Skill/_Canvas/{jobID}.img`의 Canvas를 읽었습니다. 그래서 `_Canvas`에 아이콘이 없는 스킬(`1120017`, `1121055` 등)은 `MISSING`이 되었습니다. 11-19 패치에서 `_Canvas` 헤더가 바뀐 뒤에는 구 WzLib가 `_Canvas`를 불러오지 못해 `MISSING_JOB`으로 실패했습니다. 테스트 서버 `MapleT`(구 `PKG1` 헤더)에서는 이전 추출기가 지금도 `100,112`를 `created=87`, `missing=6`으로 추출합니다(2026-12-08 확인).

## 추출 규칙

1. `Base.wz`를 로드하고 `Data/Packs`의 `.ms` 팩을 같은 트리에 합칩니다.
2. 전직 IMG는 `Skill` 바로 아래의 `{jobID}.img`에서만 찾습니다. `Skill/MobSkill/100.img` 같은 같은 이름의 몬스터 스킬 IMG는 고르지 않습니다.
3. 각 스킬 ID의 `icon`, `iconMouseOver`, `iconDisabled`를 PNG로 저장합니다.
4. UOL, `_outlink`(루트 기준 경로), `_inlink`(IMG 기준 경로) 참조를 따라 실제 Canvas를 찾습니다.
5. 누락된 아이콘은 건너뛰고 로그에 기록합니다.
6. 중복 스킬 ID 및 파일 덮어쓰기를 방지합니다.

## 출력 구조

```text
skills/
└── {version}/
    └── {jobID}/
        └── {skillID}/
            ├── icon.png
            ├── iconMouseOver.png
            └── iconDisabled.png
```

### 직업·스킬 CSV 내보내기

```text
maple-skill-extractor export-skill-tables --wz <Base.wz> --output <directory>
```

위컴알 GUI의 스킬 내보내기(`DBConnection.GenerateSkillTable`)를 옮긴 `SkillTableExporter.cs`가 `ms_job`, `ms_skill`, `ms_skillLevel`, `ms_skillCommon`, `ms_skillPVPCommon`, `ms_skillH` 6개 CSV(UTF-8 BOM, CRLF)를 만듭니다. `Data/Packs`의 `.ms`·`.mn`을 함께 불러오고 Skill IMG를 IMG ID 순으로 정렬합니다. 진행 줄은 `TABLES_TOTAL`, `TABLES_JOB`, `TABLE`, `TABLES_SUMMARY`입니다. Electron 업로드 화면의 `설치된 클라이언트에서 추출` 버튼이 이 명령을 실행합니다.

2026-12-09 검증: 본섭 1.2.421 클라이언트에서 직업 341, 스킬 11,385, 레벨 174,364행을 약 21초에 만들었고, 같은 클라이언트에서 GUI 원본 `DBConnection`을 실행한 결과와 6개 파일이 바이트 단위로 같았습니다. 테스트 서버(MapleT, 구 `_Canvas` 형식)에서도 직업 326, 스킬 10,480행을 만들었습니다.

### 스킬 액션 · 딜레이 내보내기

```text
maple-skill-extractor export-skill-actions --wz <Base.wz> --output <skill-actions.json>
```

`SkillActionExporter.cs`가 스킬마다 액션 이름과 기본 딜레이(공속 4단계 기준, ms)를 JSON 배열로 씁니다: `{ skillID, actions: [{ name, delay }], keyDown, timing }`. 딜레이는 위컴알 `CharaSimLoader.GetActionDelay`와 같이 `Character/00002000.img/<액션>`의 프레임 `delay` 절댓값 합입니다(툴팁 `[딜레이]`와 같은 값). `keyDown`은 스킬 노드에 `keydown`·`prepare` 노드가 있는지(속사기 후보), `timing`은 스킬 노드 바로 아래의 `ballDelay` 같은 딜레이 필드입니다. 액션·타이밍·키다운이 모두 없는 스킬은 넣지 않습니다. CSV 6개와 업로드 파이프라인과는 따로 두는 선택적 데이터이며, 데이터 버전의 `json/skill-actions.json`에 둡니다.

2026-12-29 검증: 본섭 1.2.422 클라이언트에서 3,510개 스킬, 액션 2,099종을 약 11초에 만들었습니다. 나이트워커 쿼드러플 스로우(14111020)는 450ms, 나이트로드 쿼드러플 스로우(4121013)는 660ms입니다. 나이트로드는 `ms_skillCommon`의 `cancelableTime 210`을 빼면 450ms로, 외부 자료(너공마 「1.2.419 조정」)와 같습니다.

## 구현 상태

- [x] .NET 8 프로젝트 생성
- [x] WzLib DLL 참조 설정
- [x] API 참고 문서 구성
- [x] Windows .NET 8 빌드 및 DLL 참조 검증
- [x] 전직 `112`의 스킬 아이콘 3종 추출 및 PNG 확인
- [ ] 전체 스킬 탐색 및 추출
- [x] 기본 UOL 참조 처리 코드 추가 (실제 UOL 사례 검증은 남음)
- [x] 기존 PNG 재사용 및 누락 아이콘 보고
- [x] 단일 전직 ID용 출력 경로 및 CLI 옵션 구현
- [x] 전달된 전직 ID 묶음의 순차 추출 및 공통 ID 중복 생성 방지 검증

2026-11-14 검증: `Base.wz`에서 `112`의 스킬 24개를 확인했고, 22개 스킬에 대해 PNG 66개를 생성했습니다. `1120017`, `1121055`는 원본 노드에서 아이콘 3종을 찾지 못해 `MISSING`으로 보고했습니다. 같은 명령을 다시 실행하면 `created=0`, `reused=66`, `missing=6`, `failed=0`입니다.

같은 출력 디렉터리에서 히어로 연결 ID `000,100,110,111,112,114`를 실행해 `created=276`, `reused=66`, `missing=42`, `failed=0`을 확인했습니다. 이어 팔라딘 연결 ID `000,100,120,121,122,124`를 실행해 공통 ID `000,100`의 195개 PNG를 재사용하고 다른 ID에서 142개를 생성했습니다. 공통 PNG의 실행 전후 해시는 같았습니다. `100`의 PNG 한 개를 임시로 비운 후 재실행에서는 `created=1`, `reused=17`이었고 복구된 PNG는 원본과 바이트 단위로 일치했습니다. 총 10개 전직 ID 폴더에 PNG 484개가 있습니다. [Electron `REQ003`](../../apps/electron/docs/REQUIREMENTS/REQ003.md)에서 현재 스킬 목록의 이미지 연결 및 직업별 버튼 실행을 부분 검증했습니다. 전체 직업 자동 생성과 Windows 설치본 연동은 아직 구현되지 않았습니다.

2026-12-08 검증 (WzLib `m26111600`, `.ms` 팩과 `_outlink` 처리 추가 후): 본섭 `Data/Base/Base.wz`에서 히어로 연결 ID `000,100,110,111,112,114`를 빈 출력 디렉터리로 실행해 `created=441`, `missing=0`, `failed=0`, `missingJobs=0`을 확인했습니다. PNG 441개 중 440개가 32×32, 1개가 32×33이며 `112/1120003/icon.png`는 `1.2.419` 결과와 바이트 단위로 같습니다. 이전에 `MISSING`이던 `1120017`, `1121055`도 `_outlink`를 따라 추출됩니다. 같은 명령의 `100` 재실행은 `reused=21`입니다. 테스트 서버 `MapleT/Data/Base/Base.wz`(구 `PKG1` `_Canvas`)에서도 `100,112`를 `created=93`, `missing=0`으로 추출했습니다. Electron 버튼을 통한 재검증은 아직 하지 않았습니다.

`--all`은 `Skill` 바로 아래의 숫자 이름 IMG 전부(0차 공용 풀 `000.img`, 아이템·이벤트 스킬 `8000xx.img` 포함)를 추출합니다. 시작할 때 `TOTAL jobs=N`을, IMG마다 `JOB ...` 줄을 출력하며 Electron은 이 줄로 진행률을 계산합니다. 2026-12-08 본섭 데이터에서 빈 출력 디렉터리로 실행해 IMG 341개, PNG 33,477개(176MB), `missing=678`, `failed=0`, `missingJobs=0`을 확인했습니다(약 5분 40초). 그중 447개는 원본 자체가 1×1 자리 표시 PNG이며 대부분 `7200`과 `8000xx`입니다.

## 주의사항

- `lib/`의 DLL은 외부 라이브러리이며 출처와 MIT 고지는 `THIRD_PARTY_NOTICES.md`에 기록했습니다.
- WZ 원본 및 추출한 이미지는 저작권과 이용 조건을 확인한 후 사용해야 합니다.
- 외부 DLL의 출처 및 라이선스는 `THIRD_PARTY_NOTICES.md`를 참조합니다. 역컴파일 참고 자료, 게임 원본 및 추출 이미지는 Git에서 제외합니다.

## 문자열 찾기 (search-text, 조사용)

`maple-skill-extractor search-text --wz <Base.wz> --dirs String,Etc,Quest --keywords 하이마운틴,앵글러 --output <파일>`

지정한 최상위 폴더 아래 모든 IMG를 열어 노드 이름이나 문자열 값에 키워드가 들어간 곳을 「경로 = 값」으로 적고, 형제 노드 몇 개를 함께 적는다. 키워드는 대소문자를 구분한다. 에픽 던전 보상 표가 클라이언트에 없는지 확인할 때 썼다(2027-01-01).
