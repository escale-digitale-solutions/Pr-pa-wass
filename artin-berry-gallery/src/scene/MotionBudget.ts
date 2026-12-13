import { useGallery } from '../store'

/**
 * Mesure seulement les intervalles pendant lesquels la caméra a demandé
 * une image suivante. En rendu à la demande, le temps de lecture d'une œuvre
 * ne doit jamais provoquer une baisse de qualité.
 */
export class MotionBudget {
  frames = 0
  fps = 0
  private count = 0
  private elapsed = 0
  private slow = 0
  private fast = 0
  private reduced = false
  private sampling = false

  sample(delta: number, moving: boolean, onScale: (scale: number) => void) {
    this.frames++
    const state = useGallery.getState()
    const active = this.sampling && moving && !document.hidden && delta > 0 && delta < 1
    this.sampling = moving && state.ready
    if (state.qualityLocked && this.reduced) {
      this.reduced = false
      onScale(1)
    }
    if (!active) return
    this.count++
    this.elapsed += delta
    if (this.elapsed < 0.8) return
    this.fps = Math.round(this.count / this.elapsed)
    this.count = this.elapsed = 0
    if (state.qualityLocked) return
    this.slow = this.fps < 30 ? this.slow + 1 : 0
    this.fast = this.fps > 53 ? this.fast + 1 : 0
    if (this.slow >= 2) {
      this.slow = 0
      if (state.quality !== 'low') state.degrade()
      else if (!this.reduced) {
        this.reduced = true
        onScale(0.8)
      }
    } else if (this.reduced && this.fast >= 6) {
      this.reduced = false
      this.fast = 0
      onScale(1)
    }
  }
}
