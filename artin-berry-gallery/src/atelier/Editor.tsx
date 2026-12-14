import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ARTWORKS, asset, type FrameStyle } from '../data/artworks'
import { availableSlot, frameNames, type Entry } from './model'
import { Placement } from './Placement'
import { preparePicture } from './images'

export function Thumbnail({ source, alt }: { source: Entry['preview']; alt: string }) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (typeof source === 'string') { setUrl(source); return }
    const local = URL.createObjectURL(source)
    setUrl(local)
    return () => URL.revokeObjectURL(local)
  }, [source])
  return url ? <img loading="lazy" decoding="async" src={url} alt={alt} /> : null
}

type Picture = Pick<Entry, 'id' | 'image' | 'preview' | 'aspect'>

interface Props {
  item?: Entry
  works: Entry[]
  local: boolean
  busy: boolean
  onSubmit: (work: Entry) => Promise<void>
  onCancel: () => void
}

export function Editor({ item, works, local, busy, onCancel, onSubmit }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [picture, setPicture] = useState<Picture | undefined>(item)
  const [title, setTitle] = useState(item?.title ?? '')
  const [artist, setArtist] = useState(item?.artist ?? '')
  const [description, setDescription] = useState(item?.description ?? '')
  const [year, setYear] = useState(item?.year ?? '')
  const [dimensions, setDimensions] = useState(item?.dimensions ?? '')
  const [frame, setFrame] = useState<FrameStyle>(item?.frame ?? 'oak')
  const [error, setError] = useState('')
  const [preparing, setPreparing] = useState(false)
  const [slot, setSlot] = useState(item ? item.active ? item.slot : -1 : availableSlot(works))
  const disabled = busy || preparing
  useEffect(() => {
    const d = dialog.current!
    d.showModal()
    return () => d.close()
  }, [])

  async function importFile(file?: File) {
    setError('')
    setPreparing(true)
    try {
      if (!file) {
        const sample = ARTWORKS.find(a => a.id === 'klee-senecio')
        if (!sample) throw new Error('L’exemple est indisponible.')
        const response = await fetch(asset(sample.image))
        if (!response.ok) throw new Error('Impossible de charger l’exemple.')
        file = new File([await response.blob()], 'senecio.jpg', { type: 'image/jpeg' })
        setTitle(sample.title)
        setArtist(sample.artist ?? '')
        setDescription(sample.description ?? '')
        setYear(sample.year ?? '')
        setDimensions(sample.dimensions ?? '')
      }
      setPicture(await preparePicture(file))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Impossible d’importer cette image.')
    } finally { setPreparing(false) }
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!picture) { setError('Choisissez une image pour cette œuvre.'); return }
    if (!title.trim()) { setError('Indiquez le titre de l’œuvre.'); return }
    const amount = new FormData(event.currentTarget).get('price')
    const price = amount ? Number(amount) : undefined
    try {
      await onSubmit({
        ...picture, title: title.trim(), artist: artist.trim(), year: year.trim(), dimensions: dimensions.trim(),
        description: description.trim(), price, frame, slot: slot < 0 ? item?.slot ?? 0 : slot, active: slot >= 0,
      })
    } catch (e) { setError(e instanceof Error ? e.message : 'Enregistrement impossible.') }
  }

  return <dialog className="studio-editor" ref={dialog} onCancel={e => { e.preventDefault(); if (!disabled) onCancel() }} aria-labelledby="editor-heading">
    <form onSubmit={save}>
      <div className="studio-editor-head">
        <h2 id="editor-heading">{item ? 'Modifier l’œuvre' : 'Nouvelle œuvre'}</h2>
        <button type="button" className="studio-close" aria-label="Annuler les modifications" onClick={onCancel} disabled={disabled}>×</button>
      </div>
      <div className="studio-form">
        <section>
          <div className="studio-wall">
            {picture ? <div className={'studio-frame studio-' + frame}><Thumbnail alt={title || 'Aperçu de l’œuvre'} source={picture.preview} /></div>
              : <span>Votre œuvre encadrée apparaîtra ici</span>}
          </div>
          <label className="studio-file">
            <input type="file" accept="image/jpeg,image/png" disabled={disabled} onChange={(e) => {
              const file = e.target.files?.[0]
              e.target.value = ''
              if (file) void importFile(file)
            }} />
            {preparing ? 'Préparation en cours…' : picture ? 'Remplacer l’image' : 'Choisir une image'}
          </label>
          <small>JPEG ou PNG · 10 Mo et 16 mégapixels maximum</small>
          {local && !picture && <button className="studio-link" disabled={disabled} type="button" onClick={() => importFile()}>Essayer avec Senecio de Paul Klee</button>}
          <fieldset>
            <legend>Finition du cadre</legend>
            <div className="studio-swatches">
              {(Object.keys(frameNames) as FrameStyle[]).map(style => <button key={style} type="button"
                aria-pressed={frame === style} onClick={() => setFrame(style)}><i className={'studio-' + style} />{frameNames[style]}</button>)}
            </div>
          </fieldset>
        </section>
        <section className="studio-fields">
          <label>Titre de l’œuvre<input required maxLength={120} value={title} onChange={e => setTitle(e.target.value)} /></label>
          <label>Artiste<input value={artist} maxLength={100} onChange={e => setArtist(e.target.value)} /></label>
          <div className="studio-pair">
            <label>Année<input value={year} maxLength={30} onChange={e => setYear(e.target.value)} /></label>
            <label>Dimensions<input maxLength={70} placeholder="50 × 70 cm" value={dimensions} onChange={e => setDimensions(e.target.value)} /></label>
          </div>
          <label>Description<textarea value={description} onChange={e => setDescription(e.target.value)} maxLength={1800} rows={4} /></label>
          <label>Prix en euros<input name="price" type="number" step="0.01" min="0" max="9999999.99" inputMode="decimal" defaultValue={item?.price} placeholder="Laisser vide pour une œuvre hors commerce" /></label>
          <Placement item={item} works={works} selected={slot} choose={setSlot} />
        </section>
      </div>
      {error && <p className="studio-error" role="alert">{error}</p>}
      <footer>
        <button type="button" onClick={onCancel} disabled={disabled}>Annuler</button>
        <button className="studio-primary" type="submit" disabled={disabled}>{busy ? 'Enregistrement…' : item ? 'Enregistrer' : 'Ajouter à la collection'}</button>
      </footer>
    </form>
  </dialog>
}
