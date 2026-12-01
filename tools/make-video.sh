#!/bin/bash
# =========================================================
# make-video.sh — анимированный ролик «Жастар неге көшеді?»
# Из AI-изображений (assets/img) делается слайд-шоу с плавным
# приближением (эффект Кена Бёрнса), казахскими подписями и
# фоновой AI-музыкой. Результат: assets/video/video.mp4
# Подписи рисуются в HTML и рендерятся headless Chrome в прозрачные
# PNG, затем ffmpeg накладывает их на кадры.
# Запуск из корня проекта: bash tools/make-video.sh
# =========================================================
set -e
cd "$(dirname "$0")/.."
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
TMP="$(mktemp -d)"
SEC=7            # длительность одного слайда, с
FPS=30
FR=$((SEC * FPS))

# имя картинки | подпись (крупно) | подпись (мелко)
SLIDES=(
  "poster|Жастар неге көшеді?|Қазақстан өңірлері арасындағы жастардың көші-қоны"
  "ai1|Жыл сайын мыңдаған жас|туған өңірінен оқу мен жұмыс іздеп аттанады"
  "ai2|Ауыл ма, қала ма?|әр жастың алдында осындай таңдау тұр"
  "ai3|Бірінші себеп — білім|ЖОО-лардың басым бөлігі ірі қалаларда шоғырланған"
  "ai4|Екінші себеп — жұмыс|мегаполистерде бос орын мен жалақы көбірек"
  "ai5|Астана, Алматы, Шымкент|жастарды ең көп тартатын қабылдаушы қалалар"
  "ai6|Туған жерге оралу|тәжірибе жинаған жастар өңірін дамыта алады"
  "hero|Болашақ — өз қолыңда|Жастар көші · 2026"
)

i=0
LIST="$TMP/list.txt"
for s in "${SLIDES[@]}"; do
  IFS='|' read -r img t1 t2 <<< "$s"
  # 1) подпись: HTML → прозрачный PNG 1280×720
  cat > "$TMP/cap$i.html" <<HTML
<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:1280px;height:720px;background:transparent;font-family:Arial,Helvetica,sans-serif}
.band{position:absolute;left:0;right:0;bottom:0;height:170px;background:linear-gradient(0deg,rgba(11,37,69,.85),rgba(11,37,69,.55) 70%,rgba(11,37,69,0));}
.t1{position:absolute;left:60px;bottom:78px;color:#fff;font-size:46px;font-weight:bold;text-shadow:0 2px 8px rgba(0,0,0,.4)}
.t2{position:absolute;left:62px;bottom:34px;color:#f4a259;font-size:28px;font-weight:bold}
</style><div class="band"></div><div class="t1">$t1</div><div class="t2">$t2</div>
HTML
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --no-first-run --default-background-color=00000000 \
    --user-data-dir="$TMP/profile" --force-device-scale-factor=1 --window-size=1280,720 \
    --screenshot="$TMP/cap$i.png" "file://$TMP/cap$i.html" >/dev/null 2>&1

  # 2) кадр: приближение (чётные) или отдаление (нечётные) + наложение подписи
  if (( i % 2 == 0 )); then Z="1+0.12*on/$FR"; else Z="1.12-0.12*on/$FR"; fi
  ffmpeg -loglevel error -y -loop 1 -i "assets/img/$img.jpg" -loop 1 -i "$TMP/cap$i.png" -frames:v $FR -filter_complex "
    [0]scale=2560:1440:force_original_aspect_ratio=increase,crop=2560:1440,
    zoompan=z='$Z':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1280x720:fps=$FPS[bg];
    [1]format=rgba,fade=t=in:st=0.4:d=0.8:alpha=1[cap];
    [bg][cap]overlay=0:0:shortest=1,
    fade=t=in:st=0:d=0.7,fade=t=out:st=$((SEC-1)).3:d=0.7,format=yuv420p" \
    -c:v libx264 -preset medium -crf 22 -r $FPS "$TMP/s$i.mp4"
  echo "file '$TMP/s$i.mp4'" >> "$LIST"
  echo "slide $i: $img"
  i=$((i+1))
done

# 3) склейка слайдов + музыка
TOTAL=$((i * SEC))
mkdir -p assets/video
ffmpeg -loglevel error -y -f concat -safe 0 -i "$LIST" -i assets/audio/music.mp3 \
  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 128k \
  -af "afade=t=out:st=$((TOTAL-3)):d=3" -t $TOTAL -movflags +faststart assets/video/video.mp4
rm -rf "$TMP"
echo "video: assets/video/video.mp4 ($TOTAL s)"
