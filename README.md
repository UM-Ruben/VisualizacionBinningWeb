Visualización Binning (Web)
====================================

Este repositorio contiene una visualización interactiva en HTML/CSS/JS para explicar el problema de race condition en el algoritmo Binning y las soluciones de privatización y loop splitting.

Contenido:
- `index.html` - Página principal con la interfaz y controles
- `styles.css` - Estilos y animaciones
- `script.js` - Lógica de las simulaciones y controles interactivos
- `upload.sh` - Script práctico para facilitar la publicación en GitHub (requiere `gh` o crear repo manualmente)

Cómo publicar en GitHub (guía rápida):
1) Si tienes `gh` (GitHub CLI) instalado y autenticado:
   gh repo create VisualizacionBinningWeb --public --source=. --remote=origin --push

2) Manualmente (opción alternativa):
   - Crea un nuevo repositorio en GitHub con el nombre deseado
   - En tu máquina local, dentro de esta carpeta, agrega el remoto y haz push:
     git remote add origin https://github.com/<TU_USUARIO>/<REPO>.git
     git push -u origin main

Nota: El script `upload.sh` intentará crear y subir el repo si `gh` está presente.

Licencia: Este repositorio se entrega como parte de la práctica académica; revisa y ajusta la licencia según necesites.
