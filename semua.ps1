$daftar = @(
  @{ no = 1; mulai = 94;  durasi = 65 },
  @{ no = 2; mulai = 159; durasi = 53 },
  @{ no = 3; mulai = 212; durasi = 53 },
  @{ no = 4; mulai = 265; durasi = 53 },
  @{ no = 5; mulai = 318; durasi = 53 },
  @{ no = 6; mulai = 371; durasi = 52 },
  @{ no = 7; mulai = 423; durasi = 97 }
)

New-Item -ItemType Directory -Force -Path "klip" | Out-Null

foreach ($item in $daftar) {
  $n = $item.no
  $mulai = $item.mulai
  $durasi = $item.durasi
  Write-Host "=== Langkah $n ==="
  ffmpeg -y -hide_banner -loglevel error -ss $mulai -i nasi.mp4 -t $durasi -c:v libx264 -crf 18 -c:a aac -b:a 128k "klip/klip_$n.mp4"
  .\proses.ps1 -Video "klip/klip_$n.mp4" -Nama "langkah$n"
}

Write-Host "SEMUA SELESAI"