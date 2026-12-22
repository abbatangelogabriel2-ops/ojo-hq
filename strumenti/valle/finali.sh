#!/bin/sh
# Rifà le immagini della valle (circa 25 minuti su due processori). Serve Python 3.11 con: bpy==5.0.1 numpy scipy shapely contourpy opencv-python-headless
cd "$(dirname "$0")"; mkdir -p f; PY=${PY:-python3.11}
$PY geo.py
for v in tel pc; do [ $v = tel ] && R="960 1920" || R="1920 1200"
  $PY scena.py carta $v $R 10 f/f_nebbia_$v.png nebbia; $PY scena.py carta $v $R 10 f/f_quota_$v.png quota
  $PY scena.py notte $v $R 72 f/f_notte_$v.png; $PY scena.py carta $v $R 72 f/f_carta_$v.png; done
$PY esporta.py
