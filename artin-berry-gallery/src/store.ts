import { create } from 'zustand'

export type Phase = 'landing' | 'visiting'
export type Quality = 'high' | 'medium' | 'low'

const params = new URLSearchParams(import.meta.env.SSR ? '' : window.location.search)
const forced = params.get('quality') as Quality | null
const isTouch = typeof window !== 'undefined' && (window.matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && window.matchMedia('(any-pointer: coarse)').matches))

interface GalleryState {
  phase: Phase
  ready: boolean
  /** œuvre dont la fiche est ouverte */
  selectedId: string | null
  /** œuvre survolée / à proximité (légende discrète) */
  hoveredId: string | null
  nearId: string | null
  detailId: string | null
  lightbox: boolean
  mapOpen: boolean
  setMap: (v: boolean) => void
  menuOpen: boolean
  helpOpen: boolean
  /** voile blanc utilisé pour les transitions de caméra lointaines */
  veil: boolean
  hintShown: boolean
  quality: Quality
  qualityLocked: boolean
  isTouch: boolean
  setReady: () => void
  enter: () => void
  goHome: () => void
  select: (id: string | null) => void
  setHovered: (id: string | null) => void
  setNear: (id: string | null, detailed?: boolean) => void
  setLightbox: (v: boolean) => void
  setMenu: (v: boolean) => void
  setHelp: (v: boolean) => void
  setVeil: (v: boolean) => void
  dismissHint: () => void
  degrade: () => void
  /** panier : identifiant de l'œuvre → quantité */
  cart: Record<string, number>
  cartOpen: boolean
  /** dernière œuvre ajoutée : déclenche l'animation et le message */
  burst: { id: string; at: number } | null
  addToCart: (id: string) => void
  setQty: (id: string, qty: number) => void
  clearCart: () => void
  setCart: (v: boolean) => void
  setQuality: (q: Quality) => void
}

const scope = params.get('galerie') || (params.has('apercu') ? 'apercu' : '')
const CART_KEY = 'artin-berry-panier' + (scope ? '-' + scope : '')
export function loadCart(): Record<string, number> {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CART_KEY) ?? '{}')
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {}
    return Object.fromEntries(Object.entries(parsed).filter(([, qty]) => typeof qty === 'number' && Number.isSafeInteger(qty) && qty > 0 && qty <= 999)) as Record<string, number>
  } catch {
    return {}
  }
}
function saveCart(cart: Record<string, number>) {
  try {
    window.localStorage.setItem(CART_KEY, JSON.stringify(cart))
  } catch {
    /* stockage indisponible : le panier vit le temps de la visite */
  }
}

export const useGallery = create<GalleryState>((set, get) => ({
  cart: {},
  cartOpen: false,
  burst: null,
  addToCart: (id) => {
    const cart = { ...get().cart, [id]: (get().cart[id] ?? 0) + 1 }
    saveCart(cart)
    set({ cart, burst: { id, at: performance.now() } })
  },
  setQty: (id, qty) => {
    const cart = { ...get().cart }
    if (qty <= 0) delete cart[id]
    else cart[id] = qty
    saveCart(cart)
    set({ cart })
  },
  clearCart: () => {
    saveCart({})
    set({ cart: {} })
  },
  setCart: (v) => set({ cartOpen: v, mapOpen: false, menuOpen: false, helpOpen: false }),
  phase: 'landing',
  ready: false,
  selectedId: null,
  hoveredId: null,
  nearId: null,
  detailId: null,
  lightbox: false,
  mapOpen: false,
  setMap: (v) => set({ mapOpen: v, menuOpen: false, helpOpen: false, cartOpen: false }),
  menuOpen: false,
  helpOpen: false,
  veil: false,
  hintShown: false,
  quality: isTouch ? 'low' : forced && ['high', 'medium', 'low'].includes(forced) ? forced : 'medium',
  qualityLocked: !isTouch && !!forced && ['low', 'medium', 'high'].includes(forced),
  isTouch,
  setReady: () => set({ ready: true }),
  enter: () => set({ phase: 'visiting', mapOpen: false, ready: false, veil: false, cartOpen: false, nearId: null, detailId: null, hoveredId: null, burst: null, menuOpen: false, helpOpen: false, selectedId: null, lightbox: false }),
  goHome: () => set({ phase: 'landing', mapOpen: false, ready: false, veil: false, cartOpen: false, hoveredId: null, menuOpen: false, helpOpen: false, selectedId: null, lightbox: false, nearId: null, detailId: null }),
  select: (id) => set({ selectedId: id, mapOpen: false, cartOpen: false, lightbox: false, menuOpen: false, helpOpen: false, hoveredId: null }),
  setHovered: (id) => set({ hoveredId: id }),
  setNear: (id, detailed = true) => {
    const detailId = detailed ? id : null
    if (get().nearId !== id || get().detailId !== detailId) set({ nearId: id, detailId })
  },
  setLightbox: (v) => set({ lightbox: v }),
  setMenu: (v) => set({ menuOpen: v, mapOpen: false, helpOpen: false }),
  setHelp: (v) => set({ helpOpen: v, mapOpen: false, menuOpen: false }),
  setVeil: (v) => set({ veil: v }),
  dismissHint: () => set({ hintShown: true }),
  degrade: () => {
    const { quality, qualityLocked } = get()
    if (qualityLocked) return
    if (quality === 'high') set({ quality: 'medium' })
    else if (quality === 'medium') set({ quality: 'low' })
  },
  // choix manuel : désactive l'adaptation automatique
  setQuality: (q) => set({ quality: isTouch ? 'low' : q, qualityLocked: true }),
}))

/** Manette tactile : valeurs lues à chaque image par le contrôleur de déplacement. */
export const joystick = { x: 0, y: 0 }
/** Manette tactile du regard (à droite) : x = gauche / droite, y = haut / bas. */
export const lookStick = { x: 0, y: 0 }
