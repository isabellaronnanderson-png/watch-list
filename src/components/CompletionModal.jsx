import { useEffect, useRef, useState } from 'react'
import { useCompletion, closeCompletion } from '../utils/completionStore'
import { describeEntry } from '../utils/entryInfo'
import { burstConfetti } from '../utils/confetti'
import StarRating from './StarRating'

function toInputDate(ts) {
  const d = new Date(ts)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Noon local time, so the day never shifts because of time zones.
function fromInputDate(value) {
  const [y, m, d] = value.split('-').map(Number)
  return new Date(y, m - 1, d, 12, 0, 0).getTime()
}

export default function CompletionModal() {
  const request = useCompletion()
  if (!request) return null
  // Keyed so the form starts fresh for every item it is opened for.
  return <ModalBody key={`${request.kind}:${request.item.id}:${request.mode}:${request.item.title}`} request={request} />
}

function ModalBody({ request }) {
  const { kind, item, mode, onSave, onUndo } = request
  const info = describeEntry(kind, item)
  const startTs = typeof item.completedAt === 'number' ? item.completedAt : Date.now()

  const [rating, setRating] = useState(item.rating || 0)
  const [date, setDate] = useState(toInputDate(startTs))
  const saveRef = useRef(null)
  const isEdit = mode === 'edit'
  const isSeason = mode === 'season'

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') closeCompletion()
    }
    document.addEventListener('keydown', onKey)
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
    }
  }, [])

  // The X: back out completely. Undoes the "finished" change that opened the popup
  // (or, when editing a diary entry, simply closes it).
  function cancel() {
    if (!isEdit && onUndo) onUndo()
    closeCompletion()
  }

  function save() {
    if (!date) return
    // Keep the exact original time if the day wasn't changed, so the order of
    // things finished on the same day stays put.
    const completedAt = date === toInputDate(startTs) ? startTs : fromInputDate(date)
    if (rating > 0 && rating !== (item.rating || 0)) {
      const rect = saveRef.current?.getBoundingClientRect()
      if (rect) {
        const x = rect.left + rect.width / 2
        const y = rect.top
        burstConfetti(x, y)
        if (rating === 5) {
          burstConfetti(x - 70, y)
          burstConfetti(x + 70, y)
        }
      }
    }
    onSave({ rating, completedAt })
    closeCompletion()
  }

  return (
    <div className="cm-backdrop" onMouseDown={(e) => e.target === e.currentTarget && closeCompletion()}>
      <div className="cm-dialog" role="dialog" aria-modal="true" aria-labelledby="cm-heading">
        <button
          type="button"
          className="cm-close"
          onClick={cancel}
          aria-label={isEdit ? 'Close' : 'Cancel and undo'}
          title={isEdit ? 'Close' : 'Cancel – undo marking as finished'}
        >
          ×
        </button>
        <p className="cm-kicker">{isEdit ? 'Edit diary entry' : isSeason ? 'Season finished' : 'Added to your diary'}</p>
        <div className="cm-item">
          <div className="cm-cover">{info.cover ? <img src={info.cover} alt="" /> : null}</div>
          <div className="cm-item-text">
            <h2 className="cm-title" id="cm-heading">
              {item.title}
            </h2>
            <p className="cm-sub">
              <span className="cm-tag">{info.tag}</span>
              {info.sub ? <span>{info.sub}</span> : null}
            </p>
          </div>
        </div>

        <div className="cm-field">
          <span className="cm-label">Your rating</span>
          <StarRating rating={rating} onSetRating={setRating} variant="modal" />
        </div>

        <label className="cm-field">
          <span className="cm-label">{isEdit ? 'Date finished' : 'Finished on'}</span>
          <input
            type="date"
            className="cm-date"
            value={date}
            max={toInputDate(Date.now())}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>

        {isSeason ? (
          <p className="cm-hint">Skip to tick the season off without adding it to your diary.</p>
        ) : null}

        <div className="cm-actions">
          <button type="button" className="cm-secondary" onClick={closeCompletion}>
            {isEdit ? 'Cancel' : 'Skip'}
          </button>
          <button type="button" className="cm-primary" ref={saveRef} onClick={save} disabled={!date}>
            Save
          </button>
        </div>
      </div>
    </div>
  )
}
