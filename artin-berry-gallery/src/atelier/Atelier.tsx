import { useEffect, useState, type FormEvent } from 'react'
import { asset, formatPrice } from '../data/artworks'
import { availableSlot, emptyDraft, frameNames, localDraft, slotLabel, slots, type Entry, type Exhibition } from './model'
import { Editor, Thumbnail } from './Editor'
import * as remote from './remote'
import './atelier.css'

const local = !remote.configured
const galleryURL = (id: string) => new URL('?galerie=' + encodeURIComponent(id), location.href).href
const message = (e: unknown) => e instanceof Error ? e.message : 'L’opération a échoué. Réessayez.'

export default function Atelier() {
  const [draft, setDraft] = useState<Exhibition>()
  const [published, setPublished] = useState<string | null>(null)
  const [busy, setBusy] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [editor, edit] = useState<Entry | 'new' | null>(null)
  const [reserve, setReserve] = useState(false)
  const [rename, setRename] = useState(false)
  const [reset, setReset] = useState(false)
  const [recovery, setRecovery] = useState(false)
  const active = draft?.works.filter(w => w.active) ?? []

  async function run(task: () => Promise<void>) {
    setBusy(true)
    setNotice('')
    setError('')
    try { await task() }
    catch (e) { setError(message(e)) }
    finally { setBusy(false) }
  }
  async function load() {
    if (local) { setDraft(await localDraft()); return }
    const account = await remote.loadAccount()
    if (remote.recoveryPending()) { setRecovery(true); return }
    if (!account) return
    setDraft(account.draft ?? emptyDraft())
    setPublished(account.publishedId)
  }
  useEffect(() => {
    void run(load)
    // Un retour arrière ne doit pas montrer le brouillon mémorisé avant déconnexion.
    const recheck = (event: PageTransitionEvent) => { if (event.persisted) location.reload() }
    window.addEventListener('pageshow', recheck)
    return () => window.removeEventListener('pageshow', recheck)
  }, [])

  async function save(next: Exhibition) {
    if (local) await localDraft(next)
    else await remote.saveDraft(next)
    setDraft(next)
    setNotice(local ? 'Modifications enregistrées sur ce navigateur.' : 'Brouillon enregistré. Publiez pour partager ces changements.')
    setRename(false)
  }
  async function saveWork(work: Entry) {
    if (!draft) return
    setBusy(true)
    setNotice('')
    setError('')
    try {
      await save({ ...draft, works: editor === 'new' ? [...draft.works, work] : draft.works.map(w => w === editor ? work : w) })
      setReserve(!work.active)
      edit(null)
    } finally { setBusy(false) }
  }

  function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email') ?? '').trim()
    const password = String(form.get('password') ?? '')
    void run(async () => {
      if (recovery) {
        await remote.changePassword(password)
        location.replace('?atelier')
      } else if (reset) {
        await remote.requestReset(email)
        setNotice('Si ce compte existe, vous recevrez un lien par e-mail.')
        setReset(false)
      } else {
        await remote.login(email, password)
        await load()
      }
    })
  }
  const visible = draft?.works.filter(w => w.active !== reserve).sort((a, b) => a.slot - b.slot) ?? []

  return <main className="studio">
    <div className="studio-inner">
      <header className="studio-top">
        <a href="./"><img src={asset('logo/artin-berry-logo-ink.png')} alt="Artin Berry · Retour à la galerie" /></a>
        <span>Atelier</span>
        <a href="./">Retour à la galerie</a>
        {draft && !local && <button onClick={() => run(async () => { await remote.logout(); location.replace('?atelier') })} disabled={busy}>Déconnexion</button>}
      </header>
      {local && <p className="studio-banner">Atelier de démonstration · Vos essais restent sur ce navigateur. Ils sont visibles par les autres utilisateurs de cet appareil. La publication en ligne est désactivée.</p>}
      <div className="studio-message" aria-live="polite">
        {error ? <p className="studio-error" role="alert">{error}</p> : notice ? <p>{notice}</p> : busy ? <p>Chargement…</p> : null}
      </div>
      {!draft && !busy && (local ? <button className="studio-primary" onClick={() => run(load)}>Réessayer</button> :
        <form className="studio-login" onSubmit={signIn}>
          <div className="studio-kicker">Espace professionnel</div>
          <h1>{recovery ? 'Nouveau mot de passe' : reset ? 'Retrouver mon accès' : 'Mon atelier'}</h1>
          {!recovery && <label>Adresse e-mail<input type="email" name="email" required autoComplete="email" /></label>}
          {!reset && <label>Mot de passe<input type="password" name="password" required minLength={recovery ? 10 : 1} autoComplete={recovery ? 'new-password' : 'current-password'} /></label>}
          <button className="studio-primary" disabled={busy}>{recovery ? 'Valider le mot de passe' : reset ? 'Recevoir un lien' : 'Se connecter'}</button>
          {!recovery && <button type="button" className="studio-link" onClick={() => setReset(!reset)}>{reset ? 'Retour à la connexion' : 'Mot de passe oublié ?'}</button>}
        </form>)}
      {draft && <>
        <div className="studio-heading">
          <div>
            <div className="studio-kicker">{active.length} / {slots.length} emplacements occupés</div>
            {rename ? <form className="studio-rename" onSubmit={e => {
              e.preventDefault()
              const title = String(new FormData(e.currentTarget).get('title')).trim()
              if (title) void run(() => save({ ...draft, title }))
            }}><label>Nom de la galerie<input name="title" autoFocus defaultValue={draft.title} maxLength={120} required pattern=".*\S.*" /></label>
              <button disabled={busy}>Enregistrer</button><button type="button" onClick={() => setRename(false)}>Annuler</button></form>
              : <><h1>{draft.title}</h1><button className="studio-link" disabled={busy} onClick={() => setRename(true)}>Renommer</button></>}
          </div>
          <nav aria-label="Actions de la galerie">
            {active.length > 0 && !busy && <a className="studio-secondary" href="?apercu">Aperçu de la visite</a>}
            {!local && <button disabled={busy || !active.length} className="studio-primary" onClick={() => {
              if (confirm('Publier les œuvres exposées et leurs prix sur le lien public ? Les œuvres en réserve restent privées.')) void run(async () => {
                setPublished(await remote.publish({ ...draft, works: active }))
                setNotice('Galerie publiée. Vous pouvez partager son lien.')
              })
            }}>{published ? 'Mettre à jour la publication' : 'Publier la galerie'}</button>}
          </nav>
        </div>
        {published && <div className="studio-published">
          <a className="studio-link" href={galleryURL(published)}>Voir la galerie en ligne ↗</a>
          <button disabled={busy} onClick={() => run(async () => {
            try { await navigator.clipboard.writeText(galleryURL(published)); setNotice('Lien copié.') }
            catch { prompt('Copiez le lien de votre galerie', galleryURL(published)) }
          })}>Copier le lien</button>
          <button disabled={busy} onClick={() => {
            if (confirm('Retirer la galerie du public ? Votre brouillon sera conservé.')) void run(async () => {
              await remote.unpublish()
              setPublished(null)
              setNotice('Galerie retirée du public.')
            })
          }}>Dépublier</button>
        </div>}
        <div className="studio-tabs">
          <button aria-pressed={!reserve} onClick={() => setReserve(false)}>En salle ({active.length})</button>
          <button aria-pressed={reserve} onClick={() => setReserve(true)}>En réserve ({draft.works.length - active.length})</button>
          <button className="studio-primary" disabled={busy || draft.works.length >= 60} onClick={() => edit('new')}>+ Ajouter une œuvre</button>
        </div>
        {!visible.length && <div className="studio-empty">
          <h2>{reserve ? 'La réserve est vide' : 'Votre premier accrochage'}</h2>
          <p>{reserve ? 'Retirez une œuvre de la salle pour la conserver ici.' : 'Choisissez une image, sa finition et sa place sur les murs. Vous pourrez ensuite parcourir la galerie en 3D.'}</p>
          {!reserve && draft.works.length > 0 && <button className="studio-link" onClick={() => setReserve(true)}>Ouvrir la réserve</button>}
        </div>}
        <div className="studio-grid">{visible.map(work => <article key={work.id}>
          <div className="studio-wall"><div className={'studio-frame studio-' + work.frame}><Thumbnail source={work.preview} alt={work.title}/></div></div>
          <div className="studio-body">
            <small>{work.active ? slotLabel(work.slot) : 'En réserve'} · {frameNames[work.frame]}</small>
            <h2>{work.title}</h2>
            <p>{[work.artist, work.year, work.price == null ? 'Hors commerce' : formatPrice(work.price)].filter(Boolean).join(' · ')}</p>
            <div className="studio-actions">
              <button className="studio-link" disabled={busy} onClick={() => edit(work)}>Modifier</button>
              {work.active ? <button disabled={busy} onClick={() => run(() => save({ ...draft, works: draft.works.map(w => w === work ? { ...w, active: false } : w) }))}>Mettre en réserve</button>
                : <><button disabled={busy || availableSlot(draft.works) < 0} onClick={() => run(() => save({ ...draft, works: draft.works.map(w => w === work ? { ...w, active: true, slot: availableSlot(draft.works) } : w) }))}>Exposer</button>
                  <button disabled={busy} onClick={() => { if (confirm('Supprimer cette œuvre du brouillon ?')) void run(() => save({ ...draft, works: draft.works.filter(w => w !== work) })) }}>Supprimer</button></>}
            </div>
          </div>
        </article>)}</div>
        {draft.works.length >= 60 && <p>La collection contient 60 œuvres. Supprimez une œuvre en réserve pour ajouter une autre image.</p>}
        {editor && <Editor item={editor === 'new' ? undefined : editor} works={draft.works} busy={busy} local={local} onSubmit={saveWork} onCancel={() => edit(null)} />}
      </>}
    </div>
  </main>
}
