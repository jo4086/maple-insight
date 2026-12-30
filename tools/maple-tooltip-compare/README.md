# Maple Tooltip Compare

두 클라이언트(이전 · 이번)의 스킬 변경을 위컴알(seotbeo WzComparerR2) 「비교 출력 + 스킬 툴팁 저장」과 같은 결과로 만든다. 창 없이 명령줄에서 돈다.

## 사용

```bash
dotnet build maple-tooltip-compare.csproj -c Debug
dotnet bin/Debug/net8.0-windows/maple-tooltip-compare.dll \
  --old 'E:\MapleArchive\KMST\1.2.192\Data\Base\Base.wz' \
  --new 'D:\Game\MapleT\Data\Base\Base.wz' \
  --output 'D:\Game\wzCompare\KMST-1.2.192_vs_KMST-1.2.193' \
  [--wcr 'D:\DownloadFiles\WzComparerR2']
```

WSL에서는 `dotnet.exe`와 Windows 경로(`wslpath -w`)를 쓴다.

## 출력

- `스킬 툴팁/스킬_<skillID>[직업]_<변경|추가|삭제>.png`: 「변경」은 왼쪽 이전 · 오른쪽 이번 툴팁을 붙인 한 장
- `index.html`, `Skill.html`, `String.html`, `style.css`: 위컴알 비교 HTML
- `compare.json`: 입력 경로, 만든 시각, 변경 · 추가 · 삭제 수, 걸린 초
- 진행 줄(표준 출력, UTF-8): `LOADED old= new=`, `STATE <단계>`(예: `STATE 850/850 스킬: 500061080`), `SUMMARY changed= added= removed= seconds=`. 오류는 `ERROR ...`(종료 코드 1), 사용법 오류는 종료 코드 2

## 위컴알과의 관계

- 위컴알 DLL(`WzComparerR2.dll`, `Lib/WzComparerR2.*.dll`)은 **복사하지 않고 실행 때 설치 폴더에서 읽는다**. 설치된 위컴알 버전을 그대로 따르므로, 앱의 위컴알 업데이트가 설치 폴더를 바꾸면 이 도구도 새 버전으로 돈다. 빌드 때는 같은 폴더를 참조만 한다.
- 설치 폴더: `--wcr` → `MAPLE_WCR2_DIR` → `D:\DownloadFiles\WzComparerR2`. 그 안의 `net8.0-windows`가 있으면 그쪽을 쓴다.
- 툴팁 그리기 설정(`CharaSimConfig`)은 실행 파일 옆 `Setting.config`에서 읽어서, 시작할 때 설치 폴더의 `Setting.config`를 복사한다(없으면 `CharaSimConfig.Default`가 null이라 그리기가 실패한다).
- 위컴알 메인 창이 등록하던 WZ 찾기(`PluginManager.WzFileFinding`, internal event)를 리플렉션으로 등록한다. 처리 내용은 위컴알 `MainForm.CharaSimLoader_WzFileFinding`을 옮긴 것(Unity 제외)이다. 위컴알이 이 이벤트 이름이나 형식을 바꾸면 `ERROR` 로 멈춘다.
- 위컴알은 MIT 라이선스다. 고지는 [추출기의 THIRD_PARTY_NOTICES](../maple-skill-extractor/THIRD_PARTY_NOTICES.md)와 같다.

## 주의

- 패치는 되돌릴 수 없어 과거 클라이언트를 다시 만들 수 없다. 비교하려면 패치 전에 클라이언트를 백업해 둔다(예: `E:\MapleArchive\<KMS|KMST>\<버전>`).
- 위컴알 창이 같은 클라이언트의 WZ를 열고 있어도 읽기는 된다. 패치 도구는 파일이 열려 있으면 실패한다.

## 검증 (2026-12-26)

테섭 1.2.192(백업) ↔ 1.2.193: `changed=733 added=72 removed=43`, 89.6초. 파일 이름 848개가 위컴알 GUI 방식(시험 코드) 결과와 같고, 무작위 40장이 바이트 단위로 같다.

## 한 버전의 마스터 레벨 툴팁

`maple-tooltip-compare --render --wz <Base.wz> --skills <목록 파일> --output <폴더> [--wcr <위컴알 설치 폴더>]`

목록은 한 줄에 스킬 ID 하나씩 적는다. 앞자리 0을 유지해 `<ID>.png`로 저장한다.
각 항목의 진행은 `STATE`, 개별 오류는 표준 오류의 `ERROR`, 최종 집계는 `SUMMARY rendered=N failed=N seconds=S`로 출력한다.

## 장비 · 아이템 툴팁

`maple-tooltip-compare --render --wz <Base.wz> --output <폴더> [--skills <목록>] [--gears <목록>] [--items <목록>] [--wcr <위컴알 설치 폴더>]`

- 목록 셋 중 하나 이상을 준다. 한 줄에 ID 하나씩 적는다.
- **장비 `gear_<ID>.png`:**
  - `GearTooltipRender2`(설정 `Enable22AniStyle`이면 `22`)로 그린다. 설정은 위컴알 `EasyComparer.SaveGearTooltip`과 같다(`ShowLevelOrSealed`, `MaxStar25`, `ShowCosmetic`).
  - Character 아래 부위 폴더에서 `<ID:D8>.img`를 찾는다.
  - 세트가 있으면 위컴알처럼 세트 효과 툴팁을 오른쪽에 붙인다. `CompareMode`로 원본 WZ에서 세트를 읽는다.
- **아이템 `item_<ID>.png`:**
  - `ItemTooltipRender2`/`22`로 그린다. 펫 `500xxxx`도 여기서 그린다.
  - 경로 규칙은 `EasyComparer.SaveItemTooltip`과 같다.
- **확인 (1.2.422, 2026-12-30):**
  - 데스티니 세이버(세트 포함), 제네시스 투핸드소드, 아케인셰이드 나이트햇, 몽환의 벨트, 아케인 · 어센틱 심볼, 캐시 모자, 안드로이드(외형 포함), 기계 심장, 펫 장비, 펫, 스킬 1개: 12장, 6.1초
  - 펫 툴팁의 「마법의 시간」은 그리는 시각 기준이라 실행할 때마다 달라진다.

## 위컴알 내장 그림 꺼내기 (--dump-resources)

`maple-tooltip-compare --dump-resources --prefix <이름 접두어> --output <폴더> [--wcr <위컴알 설치 폴더>]`

- 위컴알 `Lib/CharaSimResource.dll`의 `Resource` 그림 가운데 이름이 접두어로 시작하는 것을 `<접두어 뒤 이름>.png`로 저장한다.
- 잠재 등급 아이콘처럼 WZ가 아니라 위컴알에만 들어 있는 툴팁 그림을 얻는 데 쓴다.
- 장비 툴팁용(2026-12-30):
  - 접두어 `UIToolTipNew_img_Item_Equip_textIcon_`, 출력 `tools/maple-skill-extractor/output/equipment/ui`
  - 잠재 제목 · 옵션 줄 등급, 에디셔널, 스타포스 별, 세트 · 소울 · 주문서 등 21장
