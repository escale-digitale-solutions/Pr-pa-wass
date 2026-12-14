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
import { createRoot, hydrateRoot } from 'react-dom/client'
import App from './App'

import { loadCart, useGallery } from './store'
import { custom, query } from './visit'

const container = document.getElementById('root')!
async function start() {
  // Le serveur statique envoie l’accueil public. L’atelier et les galeries
  // personnelles sont montés à part, avec leur propre catalogue.
  if (!custom && !query.has('atelier') && container.hasChildNodes()) {
    hydrateRoot(container, <App />)
    return
  }
  const root = createRoot(container)
  if (custom || query.has('atelier')) root.render(<p role="status" className="notice">Ouverture de la galerie…</p>)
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
// Zustand conserve l’état initial vide pour l’hydratation et rend ensuite le panier local.
useGallery.setState({ cart: loadCart() })
void start()
