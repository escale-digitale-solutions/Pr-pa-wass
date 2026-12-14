import { readFile, writeFile } from 'node:fs/promises'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { createServer } from 'vite'

// Même arborescence et mêmes liens relatifs en HTML statique et dans React.
// Le contenu du template est inerte sur les URL de l’atelier et des professionnels.
const vite = await createServer({
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { default: App } = await vite.ssrLoadModule('/src/App.tsx')
  const markup = renderToString(createElement(App))
  const html = await readFile('dist/index.html', 'utf8')
  const root = '<div id="root"></div>'
  if (!html.includes(root) || !markup.includes('./visite/rot-mobile.webp')) {
    throw new Error('Vérifier le point de montage de la galerie et les chemins de la visite.')
  }
  const page = `${root}
    <template id="welcome">${markup}</template>
    <script>
      {
        const view = document.getElementById('welcome')
        if (document.getElementById('gallery-preview')) {
          const root = document.getElementById('root')
          root.append(view.content)
          // Une connexion lente peut laisser l’accueil visible avant React.
          // Conserver le premier choix et le rejouer dès le montage.
          let first
          const remember = event => {
            const button = event.target.closest('button')
            if (button && !first) first = button
          }
          root.addEventListener('click', remember)
          root.addEventListener('catalogue-ready', () => {
            root.removeEventListener('click', remember)
            first?.click()
          }, { once: true })
        }
        view.remove()
      }
    </script>`
  await writeFile('dist/index.html', html.replace(root, () => page))
} finally {
  await vite.close()
}
