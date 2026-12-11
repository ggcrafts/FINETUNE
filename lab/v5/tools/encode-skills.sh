#!/usr/bin/env bash
# The films the LED wall plays beside each skill: lab/v5/media/skills/<skill id>.webm (256 x 192, more than the LEDs it has for
# them), cut from what the site already has. Run from the repository's root:  bash lab/v5/tools/encode-skills.sh
set -e
V=public/v3 OUT=lab/v5/media/skills
W=256 H=192 ENC="-an -c:v libvpx-vp9 -b:v 0 -crf 36 -row-mt 1 -g 48"
FIT="scale=$W:$H:force_original_aspect_ratio=increase,crop=$W:$H,fps=24,setsar=1,format=yuv420p"
T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
mkdir -p $OUT
film() { ffmpeg -v error -y -ss "$3" -t "$4" -i "$2" -vf "${5:+$5,}$FIT" -an -c:v ffv1 "$T/$1.mkv"; } # part, file, from, seconds, crop
still() { # part, picture, where to look at (0..1 across): on for 1.6 s, slowly closing in
  ffmpeg -v error -y -loop 1 -t 1.6 -i "$2" -vf "scale=1280:960:force_original_aspect_ratio=increase,crop=1280:960:(iw-ow)*${3:-0.5}:(ih-oh)/2,fps=24,zoompan=z='1+0.0026*on':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=${W}x$H:fps=24,setsar=1,format=yuv420p" -an -c:v ffv1 "$T/$1.mkv"
}
join() { # id, then parts
  local id=$1 in="" f="" k=0; shift
  for p in "$@"; do in+=" -i $T/$p.mkv"; f+="[$k:v]"; k=$((k+1)); done
  ffmpeg -v error -y $in -filter_complex "${f}concat=n=$k:v=1:a=0" $ENC "$OUT/$id.webm"
}
film a public/assets/reel/clip-05.webm 0.4 3
film b $V/media/bravecto/bravecto_hero.mp4 4.6 3
join 3d a b
film c $V/reel/clip-07.webm 0.6 3.2
still d $V/covers/hbo-bff.webp 0.4
join vfx c d
film e $V/media/gate/teste-2.mp4 0 2.4
still f $V/media/secreto-lugar-animation/00-*.webp
still g $V/media/a-bencao-gabriel-guedes-ilustracoes/00-*.webp 0.62
still h $V/media/gloria-e-aleluia-christmas-lyric-video/00-*.webp 0.35
join design e f g h
film i $V/media/combalista-making-of/making-of.mp4 20.6 2.6 "crop=iw*0.46:iw*0.46*3/4:iw*0.49:ih*0.14"
film j $V/media/finetune-making-of/making-of.mp4 34.4 5 "crop=iw*0.5:iw*0.5*3/4:iw*0.25:ih*0.1"
join code i j
ls -la $OUT
