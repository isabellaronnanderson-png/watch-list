import { useState } from 'react'

const STARS = [1, 2, 3, 4, 5]

// How much of star n is filled (0 to 1) for a rating like 3.5.
function fillOf(rating, n) {
  return Math.max(0, Math.min(1, rating - (n - 1)))
}

// Clickable stars with half-star steps: the left half of a star is n - 0.5,
// the right half is n. Tapping the current rating again clears it.
export default function StarRating({ rating = 0, onSetRating, variant }) {
  const [hover, setHover] = useState(0)
  const shown = hover || rating

  function valueAt(e, n) {
    // e.detail is 0 for keyboard-triggered clicks: treat those as a whole star.
    if (e.type === 'click' && e.detail === 0) return n
    const rect = e.currentTarget.getBoundingClientRect()
    return e.clientX - rect.left < rect.width / 2 ? n - 0.5 : n
  }

  return (
    <div
      className={`star-rating${variant ? ` star-rating-${variant}` : ''}`}
      onMouseLeave={() => setHover(0)}
    >
      {STARS.map((n) => (
        <button
          key={n}
          type="button"
          className="star-btn"
          onMouseMove={(e) => setHover(valueAt(e, n))}
          onClick={(e) => {
            const v = valueAt(e, n)
            onSetRating(v === rating ? 0 : v)
          }}
          aria-label={`Rate ${n} star${n > 1 ? 's' : ''} (click the left half of the star for a half star)`}
          title={`${n} star${n > 1 ? 's' : ''}`}
        >
          <span className="star-glyph">★</span>
          <span className="star-fill" style={{ width: `${fillOf(shown, n) * 100}%` }}>
            ★
          </span>
        </button>
      ))}
    </div>
  )
}

// Read-only version, used in the Diary.
export function StarDisplay({ rating = 0 }) {
  return (
    <span className="star-display" role="img" aria-label={`${rating} out of 5`}>
      {STARS.map((n) => (
        <span key={n} className="sd-star">
          <span className="sd-glyph">★</span>
          <span className="sd-fill" style={{ width: `${fillOf(rating, n) * 100}%` }}>
            ★
          </span>
        </span>
      ))}
    </span>
  )
}
