# La valle di carta

- `quote.png`: quote vere in decimetri (16 bit), da Terrain Tiles: dati Copernicus EU-DEM e USGS SRTM.
- `geo.py`: dal rilievo ai fogli di carta (una curva di livello ciascuno) e al corso dell'Adda.
- `scena.py`: la scena in Blender, di giorno (`carta`) e di notte (`notte`), per telefono (`tel`) e computer (`pc`).
- `componi.py`, `esporta.py`: foschia, bagliore del neon ed esportazione in `public/valle/`.
- `finali.sh`: tutto in fila.
- `icone.py`, `icone_fine.py`: le icone di REGIA, RADAR e VOCE, scavate nella stessa carta con la luce sul fondo (`lettere.json` è il contorno della R).

Se cambia l'inquadratura, le posizioni dei paesi in `src/landing/scena.ts` si prendono dai file `.json` che `scena.py` scrive accanto alle immagini.
