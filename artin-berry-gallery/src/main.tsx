import '@fontsource/cormorant-garamond/latin-300.css'
import '@fontsource/cormorant-garamond/latin-400.css'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/latin-400-italic.css'
import '@fontsource/cormorant-garamond/latin-500-italic.css'
import '@fontsource/cormorant-garamond/latin-700-italic.css'
import '@fontsource/jost/latin-300.css'
import '@fontsource/jost/latin-400.css'
import '@fontsource/jost/latin-500.css'
import './styles/ui.css'
import { createRoot } from 'react-dom/client'
import App from './App'

import { custom, query } from './visit'

const root = createRoot(document.getElementById('root')!)
async function start() {
  try {
    if (query.has('atelier')) {
      const { default: Atelier } = await import('./atelier/Atelier')
      document.title = 'Atelier · ARTIN BERRY'
      root.render(<Atelier />)
      return
    }
    const exhibition = custom ? await (await import('./atelier/collection')).loadExhibition() : undefined
    if (exhibition) document.title = exhibition.title + ' · ARTIN BERRY'
    if (query.has('apercu')) window.addEventListener('pageshow', event => { if (event.persisted) location.reload() })
    root.render(<App title={exhibition?.title} />)
  } catch (error) {
    root.render(<main className="notice" role="alert">
      <p>{error instanceof Error ? error.message : 'La galerie est indisponible.'}</p>
      <a href="./">Accueil de la galerie</a>
      <a href="?atelier">Accéder à l’atelier</a>
    </main>)
  }
}
if (custom || query.has('atelier')) root.render(<p role="status" className="notice">Ouverture de la galerie…</p>)
void start()
