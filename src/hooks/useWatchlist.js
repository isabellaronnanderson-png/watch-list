import { useEffect, useState, useCallback } from 'react'
import { canonicalizeProvider } from '../utils/providers'
import { useAuthContext } from './AuthContext'
import { useCloudSync } from './useCloudSync'
import { stampCompletion } from '../utils/completion'

const STORAGE_KEY = 'marquee-watchlist:items'

function deriveStatus(seasons) {
  const watchedCount = seasons.filter(Boolean).length
  if (watchedCount === 0) return 'want'
  if (watchedCount === seasons.length) return 'watched'
  return 'watching'
}

// Drops season diary entries for seasons that are no longer ticked.
function pruneSeasonLogs(item) {
  if (!Array.isArray(item.seasonLogs) || !Array.isArray(item.seasons)) return item
  return { ...item, seasonLogs: item.seasonLogs.filter((l) => item.seasons[l.season - 1]) }
}

// Repairs items saved by older versions of the app.
function migrateItem(item) {
  const migrated = { ...item }

  if (!migrated.status) {
    migrated.status = migrated.watched ? 'watched' : 'want'
  }

  if (!migrated.providerIds && Array.isArray(migrated.providers)) {
    migrated.providerIds = Array.from(
      new Set(migrated.providers.map(canonicalizeProvider).filter(Boolean))
    )
  }
  if (!migrated.providerIds) migrated.providerIds = []
  if (!Array.isArray(migrated.tags)) migrated.tags = []
  if (typeof migrated.rating !== 'number') migrated.rating = 0

  // Re-seed per-season tracking for TV shows that predate it (or lost it in an
  // earlier migration). We don't know the true per-season history, so: shows
  // already marked fully watched keep that (all seasons true); anything else
  // starts from scratch (all false) rather than guessing.
  if (migrated.mediaType === 'tv' && !Array.isArray(migrated.seasons) && migrated.numberOfSeasons > 0) {
    const allTrue = migrated.status === 'watched'
    migrated.seasons = Array(migrated.numberOfSeasons).fill(allTrue)
  }

  if (migrated.mediaType === 'tv' && !Array.isArray(migrated.seasonLogs)) migrated.seasonLogs = []

  delete migrated.watched
  delete migrated.providers

  return migrated
}

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    return JSON.parse(raw).map(migrateItem)
  } catch {
    return []
  }
}

export function useWatchlist() {
  const [items, setItems] = useState(load)
  const { user } = useAuthContext()
  useCloudSync('watch', user, items, setItems)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  }, [items])

  const addItem = useCallback((item) => {
    setItems((prev) => {
      if (prev.some((p) => p.id === item.id)) return prev
      const seasons =
        item.mediaType === 'tv' && item.numberOfSeasons > 0
          ? Array(item.numberOfSeasons).fill(false)
          : null
      return [{ ...item, status: 'want', seasons, tags: [], rating: 0, addedAt: Date.now() }, ...prev]
    })
  }, [])

  const removeItem = useCallback((id) => {
    setItems((prev) => prev.filter((p) => p.id !== id))
  }, [])

  // Toggles a tag on/off for an item. Used for both the built-in "Favorite" tag
  // and any free-text custom tags (e.g. "autumn").
  const toggleTag = useCallback((id, tag) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        const has = p.tags?.includes(tag)
        const tags = has ? p.tags.filter((t) => t !== tag) : [...(p.tags || []), tag]
        return { ...p, tags }
      })
    )
  }, [])

  // Renames a tag everywhere it's used (merging into an existing tag of the new
  // name if one already exists, rather than creating a duplicate).
  const renameTag = useCallback((oldName, newName) => {
    setItems((prev) =>
      prev.map((p) => {
        if (!p.tags?.includes(oldName)) return p
        const tags = Array.from(new Set(p.tags.map((t) => (t === oldName ? newName : t))))
        return { ...p, tags }
      })
    )
  }, [])

  // Removes a tag from every item that has it.
  const deleteTag = useCallback((name) => {
    setItems((prev) =>
      prev.map((p) => {
        if (!p.tags?.includes(name)) return p
        return { ...p, tags: p.tags.filter((t) => t !== name) }
      })
    )
  }, [])

  // Movies use this directly (Want / Watching / Watched buttons).
  const setStatus = useCallback((id, status) => {
    setItems((prev) =>
      prev.map((p) => (p.id === id ? stampCompletion(p, { ...p, status }) : p))
    )
  }, [])

  // Lets the Diary correct the day something was finished.
  const setCompletedAt = useCallback((id, completedAt) => {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, completedAt } : p)))
  }, [])

  const setRating = useCallback((id, rating) => {
    setItems((prev) => prev.map((p) => (p.id === id ? { ...p, rating } : p)))
  }, [])

  // Older TV shows were saved without season tracking. Once TMDB tells us how many
  // seasons there are, give them a seasons array (all ticked if already Watched).
  const initSeasons = useCallback((id, count) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id || Array.isArray(p.seasons) || !(count > 0)) return p
        const seasons = Array(count).fill(p.status === 'watched')
        return { ...p, seasons, numberOfSeasons: count, seasonLogs: p.seasonLogs || [] }
      })
    )
  }, [])

  // TV diary: one entry per finished season (rating + date), kept in seasonLogs.
  const logSeason = useCallback((id, season, { rating, completedAt }) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id) return p
        const others = (p.seasonLogs || []).filter((l) => l.season !== season)
        const seasonLogs = [...others, { season, rating, completedAt }].sort(
          (a, b) => a.season - b.season
        )
        return { ...p, seasonLogs }
      })
    )
  }, [])

  // TV shows: toggle one season, status is derived from how many are checked.
  const toggleSeason = useCallback((id, seasonIndex) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id || !Array.isArray(p.seasons)) return p
        const seasons = p.seasons.map((s, i) => (i === seasonIndex ? !s : s))
        const next = stampCompletion(p, { ...p, seasons, status: deriveStatus(seasons) }, { stamp: false })
        return pruneSeasonLogs(next)
      })
    )
  }, [])

  // Called after re-checking TMDB for a TV show's current season count. If a new
  // season has aired, extend the seasons array with unwatched entries and let
  // status fall back out of "watched" so it resurfaces in the main list.
  const updateSeasonCount = useCallback((id, newCount) => {
    setItems((prev) =>
      prev.map((p) => {
        if (p.id !== id || !Array.isArray(p.seasons) || newCount <= p.seasons.length) return p
        const seasons = [...p.seasons, ...Array(newCount - p.seasons.length).fill(false)]
        return stampCompletion(
          p,
          { ...p, seasons, numberOfSeasons: newCount, status: deriveStatus(seasons) },
          { stamp: false }
        )
      })
    )
  }, [])

  return {
    items,
    addItem,
    removeItem,
    setStatus,
    setCompletedAt,
    setRating,
    logSeason,
    initSeasons,
    toggleSeason,
    updateSeasonCount,
    toggleTag,
    renameTag,
    deleteTag,
  }
}
