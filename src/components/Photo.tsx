import type { Backend } from '../api'
import { usePhoto } from '../photos'

export default function Photo({
  backend,
  photoRef,
  credit,
  className = '',
  alt = '',
}: {
  backend: Backend
  photoRef?: string
  credit?: string
  className?: string
  alt?: string
}) {
  const src = usePhoto(backend, photoRef)
  if (!photoRef) return null
  return (
    <figure className={`photo ${className}`}>
      {src ? <img src={src} alt={alt} loading="lazy" /> : <div className="photo-wait">사진 불러오는 중…</div>}
      {credit && <figcaption>{credit}</figcaption>}
    </figure>
  )
}
