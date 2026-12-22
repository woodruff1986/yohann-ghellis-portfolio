# Badge 3D

`assets/badge3d.js` est généré à partir de `src/badge3d.js` (Three.js, licence MIT).

    npm i three esbuild
    npx esbuild src/badge3d.js --bundle --minify --format=esm --target=es2020 --outfile=assets/badge3d.js
