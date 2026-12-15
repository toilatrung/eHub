#!/bin/bash
# Chạy tuần tự (không song song, để thời gian đo không bị nhiễu) các cấu hình còn lại.
cd "$(dirname "$0")/../../.." || exit 1
R="$(pwd)/docs/capstone/ket-qua-tho"
run() { # tên tệp, cấu hình, biến thể
  CAPSTONE_RUN="$R/$1.json" CAPSTONE_CONFIG=$2 CAPSTONE_VARIANT=$3 npx vitest run capstoneRun > "$R/$1.log" 2>&1
  echo "xong $1" >> "$R/tien-do.txt"
}
run B-event-draft-lan1 event draft
run B-event-clean-lan1 event clean
run C-full-draft-lan1 full draft
run A-single-clean-lan1 single clean
run S-incident-lan1 incident draft
run A-single-draft-lan1-thu-lai single draft
echo "TẤT CẢ XONG" >> "$R/tien-do.txt"
