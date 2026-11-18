param(
  [string]$Video = "langkah1.mp4",
  [string]$Nama = "langkah1"
)

$out = "hls_$Nama"
New-Item -ItemType Directory -Force -Path "$out\240p", "$out\360p", "$out\480p" | Out-Null

$tinggi = @(240, 360, 480)
$crf    = @(30, 28, 28)
$audio  = @("48k", "64k", "64k")

for ($i = 0; $i -lt 3; $i++) {
  $h = $tinggi[$i]
  $c = $crf[$i]
  $a = $audio[$i]
  Write-Host "Memproses $h p ..."
  ffmpeg -y -hide_banner -loglevel error -i $Video -vf "scale=-2:$h" -c:v libx264 -crf $c -g 100 -keyint_min 100 -sc_threshold 0 -c:a aac -b:a $a -hls_time 4 -hls_playlist_type vod -hls_segment_filename "$out/${h}p/seg_%03d.ts" "$out/${h}p/index.m3u8"
}

$master = @"
#EXTM3U
#EXT-X-STREAM-INF:BANDWIDTH=300000,RESOLUTION=428x240
240p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=600000,RESOLUTION=640x360
360p/index.m3u8
#EXT-X-STREAM-INF:BANDWIDTH=850000,RESOLUTION=854x480
480p/index.m3u8
"@
Set-Content -Path "$out\master.m3u8" -Value $master -Encoding ascii

Write-Host "Selesai! Hasil ada di folder $out"