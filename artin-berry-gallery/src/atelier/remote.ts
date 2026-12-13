import type { SupabaseClient } from '@supabase/supabase-js'
import type { Entry, Exhibition } from './model'

const endpoint = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
// Une configuration partielle doit échouer explicitement, sans basculer en démonstration.
export const configured = Boolean(endpoint || key)

type StoredWork = Omit<Entry, 'image' | 'preview' | 'price'> & { cents?: number }
interface Snapshot { gallery_id: string; title: string; works: StoredWork[] }
interface Account { gallery: string; revision: string }
let account: Account | null = null
let client: Promise<SupabaseClient> | undefined
const uploaded = new Set<string>()
let recovering = false

async function connect() {
  if (!endpoint?.startsWith('https://') || !key?.startsWith('sb_publishable_')) {
    throw new Error('La configuration de l’atelier est incomplète. Contactez l’administrateur.')
  }
  const { createClient } = await import('@supabase/supabase-js')
  const supabase = createClient(endpoint, key, {
    auth: { storage: window.sessionStorage, detectSessionInUrl: new URLSearchParams(location.search).has('atelier') },
  })
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') recovering = true
    if (event === 'SIGNED_OUT') {
      recovering = false
      account = null
      uploaded.clear()
    }
  })
  return supabase
}

function database() {
  client ??= connect()
  return client
}

export async function login(email: string, password: string) {
  const db = await database()
  const { error } = await db.auth.signInWithPassword({ email, password })
  if (error) throw new Error('Connexion impossible. Vérifiez votre adresse e-mail et votre mot de passe.')
}

export async function logout() {
  const db = await database()
  const { error } = await db.auth.signOut({ scope: 'local' })
  if (error) throw new Error('Déconnexion impossible. Vérifiez votre connexion et réessayez.')
}

export async function requestReset(email: string) {
  const db = await database()
  const redirectTo = new URL('?atelier&recovery=1', location.href).href
  const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo })
  if (error) throw new Error('La demande a échoué. Réessayez dans quelques minutes.')
}

export function recoveryPending() { return recovering }

export async function changePassword(password: string) {
  if (!recovering) throw new Error('Le lien de réinitialisation a expiré. Demandez un nouveau lien.')
  const db = await database()
  const { error } = await db.auth.updateUser({ password })
  if (error) throw new Error('Ce mot de passe ne peut pas être enregistré. Demandez un nouveau lien si nécessaire.')
  recovering = false
}

function path(gallery: string, id: string, preview = false) {
  return gallery + '/' + id + (preview ? '-preview.jpg' : '.jpg')
}

// Les URL signées ne sont jamais inscrites dans le brouillon ou la publication.
async function exhibition(snapshot: Snapshot, seconds: number): Promise<Exhibition> {
  const { title, gallery_id: gallery, works } = snapshot
  if (!works.length) return { title, works: [] }
  const db = await database()
  const paths = works.flatMap(w => [path(gallery, w.id), path(gallery, w.id, true)])
  const { data, error } = await db.storage.from('atelier').createSignedUrls(paths, seconds)
  if (error) throw new Error('Les images sont temporairement indisponibles. Réessayez.')
  const urls = new Map(data.map(file => [file.path, file.signedUrl]))
  return {
    title,
    works: works.map(({ cents, ...entry }) => {
      const image = urls.get(path(gallery, entry.id))
      const preview = urls.get(path(gallery, entry.id, true))
      if (!image || !preview) throw new Error('Une image de cette galerie est indisponible.')
      return { ...entry, image, preview, price: cents === undefined ? undefined : cents / 100 }
    }),
  }
}

export async function loadAccount(): Promise<{ draft: Exhibition; publishedId: string | null } | null> {
  const db = await database()
  const { data: { session }, error: sessionError } = await db.auth.getSession()
  if (sessionError || !session) return null
  const { data, error } = await db.from('atelier_drafts').select('gallery_id, revision, title, works')
    .eq('owner_id', session.user.id).maybeSingle()
  if (error) throw new Error('Impossible de charger l’atelier. Vérifiez votre accès.')
  if (!data) {
    await logout()
    throw new Error('Aucun atelier n’est associé à ce compte. Contactez l’administrateur.')
  }
  const gallery = data.gallery_id as string
  const { data: published, error: publishError } = await db.from('atelier_publications')
    .select('gallery_id').eq('gallery_id', gallery).maybeSingle()
  if (publishError) throw new Error('Impossible de vérifier le statut de publication.')
  const draft = await exhibition(data as Snapshot, 4 * 3600)
  account = { gallery, revision: data.revision }
  return { draft, publishedId: published ? gallery : null }
}

function storedWork({ price, image: _image, preview: _preview, ...entry }: Entry): StoredWork {
  return price === undefined ? entry : { ...entry, cents: Math.round(price * 100) }
}

function current() {
  if (!account) throw new Error('Votre session a expiré. Rechargez la page pour vous reconnecter.')
  return account
}

async function upload(db: SupabaseClient, file: string, source: Blob | string) {
  if (!(source instanceof Blob) || uploaded.has(file)) return
  const bucket = db.storage.from('atelier')
  const { error } = await bucket.upload(file, source, { contentType: 'image/jpeg', cacheControl: '60' })
  // Une coupure après le transfert peut laisser un objet immuable déjà enregistré.
  if (error && !(await bucket.exists(file)).data) throw new Error('L’envoi de l’image a échoué. Réessayez.')
  uploaded.add(file)
}

export async function saveDraft(draft: Exhibition) {
  const db = await database()
  const session = current()
  for (const work of draft.works) {
    await upload(db, path(session.gallery, work.id), work.image)
    await upload(db, path(session.gallery, work.id, true), work.preview)
  }
  const revision = crypto.randomUUID()
  const { data, error } = await db.from('atelier_drafts')
    .update({ title: draft.title, works: draft.works.map(storedWork), revision })
    .eq('gallery_id', session.gallery).eq('revision', session.revision).select('revision').maybeSingle()
  if (error) throw new Error('Enregistrement impossible. Vérifiez les champs de l’œuvre et votre connexion.')
  if (!data) throw new Error('Le brouillon a changé ou la session a expiré. Rechargez avant de modifier la galerie.')
  session.revision = revision
}

export async function publish(draft: Exhibition) {
  const db = await database()
  const { gallery } = current()
  const works = draft.works.filter(w => w.active).map(storedWork)
  if (!works.length) throw new Error('Ajoutez au moins une œuvre à l’exposition.')
  const { error } = await db.from('atelier_publications').upsert({ gallery_id: gallery, title: draft.title, works })
  if (error) throw new Error('La galerie n’a pas pu être publiée. Réessayez.')
  return gallery
}

export async function unpublish() {
  const db = await database()
  const { gallery } = current()
  const { error } = await db.from('atelier_publications').delete().eq('gallery_id', gallery)
  if (error) throw new Error('Impossible de retirer la galerie. Réessayez.')
}

export async function loadPublic(id: string) {
  const db = await database()
  const { data, error } = await db.from('atelier_publications').select('gallery_id,title,works')
    .eq('gallery_id', id).maybeSingle()
  if (error || !data) throw new Error('Cette galerie est indisponible ou a été retirée.')
  return exhibition(data as Snapshot, 3600)
}
