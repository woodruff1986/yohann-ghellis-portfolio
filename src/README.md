# Objets 3D du site

`assets/badge3d.js`, `assets/statuette.js` et leur bloc commun `assets/trois-*.js` (Three.js, licence MIT) sont générés à partir de ce dossier :

    npm i three esbuild
    rm assets/trois-*.js
    npx esbuild src/badge3d.js src/statuette.js --bundle --splitting --minify --format=esm --target=es2020 --chunk-names=trois-[hash] --outdir=assets

`assets/statuette.bin` : forme calculée avec TripoSG (licence MIT), puis visage recalé sur le portrait.
