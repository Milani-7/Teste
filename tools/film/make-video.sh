#!/usr/bin/env bash
# Junta o vídeo gravado com a narração e uma trilha ambiente sintetizada; gera MP4 (H.264 + AAC).
# Uso: tools/film/make-video.sh <video.webm> <deslocamento_s> <narration.wav> <duração_s> <saída.mp4>
set -euo pipefail
VID="$1"; OFF="$2"; NAR="$3"; DUR="$4"; OUT="$5"
PAD="0.22*sin(2*PI*110*t)*(0.6+0.4*sin(2*PI*0.05*t))+0.18*sin(2*PI*164.81*t)*(0.6+0.4*sin(2*PI*0.07*t+1))+0.12*sin(2*PI*220*t)*(0.6+0.4*sin(2*PI*0.03*t+2))+0.06*sin(2*PI*329.63*t)*(0.5+0.5*sin(2*PI*0.02*t))"
ffmpeg -v error -y -ss "$OFF" -i "$VID" -i "$NAR" -f lavfi -i "aevalsrc=${PAD}:s=44100:d=${DUR}" \
  -filter_complex "[1:a]aresample=44100,aformat=channel_layouts=stereo,volume=1.6[n];[2:a]aformat=channel_layouts=stereo,lowpass=f=700,volume=0.10,afade=t=in:d=5,afade=t=out:st=$(echo "$DUR - 6" | bc):d=6[p];[n][p]amix=inputs=2:normalize=0,alimiter=limit=0.95[a]" \
  -map 0:v -map "[a]" -t "$DUR" -r 30 -c:v libx264 -preset slow -crf ${CRF:-26} -tune animation -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart "$OUT"
ffprobe -v error -show_entries format=duration,size -of default=nw=1 "$OUT"
