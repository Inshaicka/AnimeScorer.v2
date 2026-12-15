import { useRef, useState } from 'react'
import { ImageOff, ImagePlus, Trash2, Upload, Eye } from 'lucide-react'
import { Poster } from '../ui/Poster.jsx'
import { MAX_POSTER_SIZE } from '../../config.js'
import { readFileAsDataURL } from '../../lib/utils.js'

export function PosterUploader({ poster, title, onChange, onPreview, onError }) {
  const inputRef = useRef(null)
  const [drag, setDrag] = useState(false)

  const handleFile = async (file) => {
    try {
      const dataUrl = await readFileAsDataURL(file, MAX_POSTER_SIZE)
      onChange(dataUrl)
    } catch (error) {
      onError?.(error.message)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div
        onDragOver={(event) => { event.preventDefault(); setDrag(true) }}
        onDragLeave={() => setDrag(false)}
        onDrop={(event) => {
          event.preventDefault()
          setDrag(false)
          const file = event.dataTransfer.files?.[0]
          if (file) handleFile(file)
        }}
        className={`group relative overflow-hidden rounded-2xl border border-dashed transition-all duration-200 ${
          drag ? 'border-brand bg-brand/10' : 'border-line-strong bg-black/20 hover:border-brand/50 light:bg-white/40'
        }`}
      >
        <Poster src={poster} title={title || 'Обложка'} className="aspect-[2/3] w-full" />
        <div className="absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/85 via-black/55 to-transparent p-2 pt-6 opacity-0 transition group-hover:opacity-100">
          <button type="button" onClick={() => inputRef.current?.click()} className="btn btn-soft btn-icon !h-8 !w-8 !border-white/20 !bg-white/10 !text-white" aria-label="Загрузить постер">
            <Upload size={14} />
          </button>
          {poster ? (
            <>
              <button type="button" onClick={() => onPreview?.(poster)} className="btn btn-soft btn-icon !h-8 !w-8 !border-white/20 !bg-white/10 !text-white" aria-label="Посмотреть постер">
                <Eye size={14} />
              </button>
              <button type="button" onClick={() => onChange('')} className="btn btn-soft btn-icon !h-8 !w-8 !border-white/20 !bg-white/10 !text-white hover:!text-rose" aria-label="Удалить постер">
                <Trash2 size={14} />
              </button>
            </>
          ) : null}
        </div>
        {!poster ? (
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center"
          >
            <span className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-white/5 text-muted">
              <ImagePlus size={19} />
            </span>
            <span className="text-[0.72rem] font-semibold text-muted">Загрузить постер</span>
            <span className="text-[0.62rem] leading-tight text-faint">PNG, JPG или WebP · до 5 МБ</span>
          </button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0]
          if (file) handleFile(file)
          event.target.value = ''
        }}
      />
      {poster ? (
        <p className="flex items-center gap-1 text-[0.64rem] text-faint">
          <ImageOff size={11} />
          {poster.startsWith('data:') ? 'Файл сохранён в заметке (base64)' : 'Постер с Shikimori'}
        </p>
      ) : null}
    </div>
  )
}
