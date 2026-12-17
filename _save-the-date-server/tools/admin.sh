#!/bin/bash
# 관리자 도구 — 선물 코드 만들기 · 현황 보기
#   bash tools/admin.sh codes 100   → 코드 100개를 만들어 docs/모바일-청첩장/선물-코드.txt 에 덧붙여 저장
#   bash tools/admin.sh stats       → 코드 수 · 쓴 코드 · 청첩장 수
# 관리자 키(ADMIN_KEY)는 이 맥의 키체인(이름 save-the-date-admin)에서 읽어요. 없으면 화면에 보이지 않게 물어봐요. 파일에 적지 마세요.
set -e
here="$(cd "$(dirname "$0")/.." && pwd)"
api="${STD_API:-https://save-the-date.wedvoice-su.workers.dev}"
api="${api%/}"
key="$(security find-generic-password -s save-the-date-admin -a wedvoice -w 2>/dev/null || true)"
if [ -z "$key" ]; then read -r -s -p "관리자 키: " key; echo; fi
case "$1" in
  codes)
    n="${2:-100}"
    out="$here/../docs/모바일-청첩장/선물-코드.txt"
    mkdir -p "$(dirname "$out")"
    left=$n
    while [ "$left" -gt 0 ]; do
      k=$left; [ "$k" -gt 200 ] && k=200
      res=$(curl -sS -X POST -H "x-admin-key: $key" "$api/api/admin/codes?n=$k")
      echo "$res" | python3 -c 'import sys,json
d=json.load(sys.stdin)
if "codes" not in d: sys.exit("실패: "+str(d))
print("\n".join(d["codes"]))' >> "$out"
      left=$((left - k))
    done
    echo "코드 $n개를 저장했어요: $out"
    ;;
  stats)
    curl -sS -H "x-admin-key: $key" "$api/api/admin/stats"; echo
    ;;
  *) echo "사용: bash tools/admin.sh codes 100 | stats"; exit 1 ;;
esac
