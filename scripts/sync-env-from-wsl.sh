#!/usr/bin/env bash
# WSL 저장소의 .env 파일을 이 저장소의 같은 위치로 복사한다.
# Windows에 따로 clone한 저장소에서 Git Bash로 실행한다.
#
#   scripts/sync-env-from-wsl.sh            # 복사
#   scripts/sync-env-from-wsl.sh --dry-run  # 무엇을 복사할지 보기만 한다
#
# 원본 저장소는 MAPLE_WSL_REPO로 바꿀 수 있다. 기본값은 WSL Ubuntu의 maple_repo다.
# 내용이 같은 파일은 건너뛰고, git이 무시하지 않는 위치에는 복사하지 않는다.
# 대상에만 있는 .env는 지우지 않는다. 파일 내용은 출력하지 않는다.
set -euo pipefail

dry_run=false
case "${1:-}" in
  --dry-run) dry_run=true ;;
  "") ;;
  *)
    echo "사용법: $0 [--dry-run]" >&2
    exit 2
    ;;
esac

source_root="${MAPLE_WSL_REPO:-//wsl.localhost/Ubuntu/home/rice/projects/maple_repo}"
target_root="$(git rev-parse --show-toplevel)"

if [ ! -d "$source_root" ]; then
  echo "원본 저장소를 찾을 수 없습니다: $source_root" >&2
  echo "WSL이 실행 중인지 확인하거나 MAPLE_WSL_REPO로 경로를 지정하세요." >&2
  exit 1
fi

# .env가 없고 파일이 많은 폴더는 찾지 않는다.
find_args=(
  . \( -name node_modules -o -name .git -o -name .turbo -o -name dist -o -name out
  -o -path ./data -o -path ./screenshots \) -prune
  -o -type f -name .env -printf '%P\0'
)

# 원본 저장소 기준 상대 경로를 NUL로 구분해 출력한다.
# //wsl.localhost/<배포판>/... 이면 WSL 안에서 찾는다. 네트워크 경로로 저장소 전체를 훑으면 몇 분 걸린다.
list_env_files() {
  if [[ "$source_root" =~ ^//wsl(\.localhost|\$)/([^/]+)(/.*)$ ]] && command -v wsl.exe >/dev/null; then
    MSYS_NO_PATHCONV=1 wsl.exe -d "${BASH_REMATCH[2]}" --cd "${BASH_REMATCH[3]}" -e find "${find_args[@]}"
  else
    (cd "$source_root" && find "${find_args[@]}")
  fi
}

copied=0
unchanged=0
skipped=0

while IFS= read -r -d '' relative; do
  source_file="$source_root/$relative"
  target_file="$target_root/$relative"

  if ! git -C "$target_root" check-ignore -q -- "$relative"; then
    echo "건너뜀 (git이 추적하는 위치): $relative"
    skipped=$((skipped + 1))
    continue
  fi

  if [ -f "$target_file" ] && cmp -s "$source_file" "$target_file"; then
    unchanged=$((unchanged + 1))
    continue
  fi

  if [ -f "$target_file" ]; then action="갱신"; else action="복사"; fi
  if [ "$dry_run" = true ]; then
    echo "$action 예정: $relative"
  else
    mkdir -p "$(dirname "$target_file")"
    cp "$source_file" "$target_file"
    echo "$action: $relative"
  fi
  copied=$((copied + 1))
done < <(list_env_files)

label="복사·갱신"
[ "$dry_run" = true ] && label="복사·갱신 예정"
echo "$label ${copied}개, 같음 ${unchanged}개, 건너뜀 ${skipped}개"
