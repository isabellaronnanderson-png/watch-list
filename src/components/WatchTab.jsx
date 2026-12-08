import { useEffect, useMemo, useRef, useState } from 'react'
import Header from './Header'
import FilterBar from './FilterBar'
import TicketGrid, { EmptyState } from './TicketGrid'
import { useWatchlist } from '../hooks/useWatchlist'
import { getGenreMaps, getDetails } from '../api/tmdb'
import { RUNTIME_BUCKETS } from '../utils/format'
import { openCompletion } from '../utils/completionStore'

const EMPTY_FILTERS = {
  genres: new Set(),
  runtimes: new Set(),
  providers: new Set(),
  mediaTypes: new Set(),
  statuses: new Set(),
  tags: new Set(),
  ratings: new Set(),
  sort: 'title',
}

export default function WatchTab() {
  const {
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
  } = useWatchlist()
  const [genreMaps, setGenreMaps] = useState(null)
  const [configError, setConfigError] = useState(null)
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const checkedTvIds = useRef(new Set())

  useEffect(() => {
    getGenreMaps()
      .then(setGenreMaps)
      .catch((err) => setConfigError(err.message))
  }, [])

  // Once per TV show per app load, quietly check TMDB: shows saved before season
  // tracking get their seasons set up, and shows with a newly aired season get it
  // added (unwatched) so they resurface in the main list.
  useEffect(() => {
    items.forEach((item) => {
      if (item.mediaType !== 'tv' || !item.tmdbId || checkedTvIds.current.has(item.id)) return
      checkedTvIds.current.add(item.id)
      getDetails('tv', item.tmdbId)
        .then((details) => {
          const count = details.numberOfSeasons
          if (!count) return
          if (!Array.isArray(item.seasons)) initSeasons(item.id, count)
          else if (count > item.seasons.length) updateSeasonCount(item.id, count)
        })
        .catch(() => {
          // Silently ignore - not worth surfacing an error banner for a background check.
        })
    })
  }, [items, initSeasons, updateSeasonCount])

  const existingIds = useMemo(() => new Set(items.map((i) => i.id)), [items])

  const allGenres = useMemo(() => {
    const s = new Set()
    items.forEach((i) => i.genres?.forEach((g) => s.add(g)))
    return Array.from(s).sort()
  }, [items])

  const allTags = useMemo(() => {
    const s = new Set()
    items.forEach((i) => i.tags?.forEach((t) => s.add(t)))
    return Array.from(s).sort()
  }, [items])

  const tagFilterOptions = useMemo(() => {
    const others = allTags.filter((t) => t !== 'Favorite')
    return ['Favorite', ...others]
  }, [allTags])

  function toggleSetValue(setName, value) {
    setFilters((prev) => {
      const next = new Set(prev[setName])
      if (next.has(value)) next.delete(value)
      else next.add(value)
      return { ...prev, [setName]: next }
    })
  }

  function saveCompletion(id, { rating, completedAt }) {
    setRating(id, rating)
    setCompletedAt(id, completedAt)
  }

  function handleSetStatus(id, status) {
    const current = items.find((i) => i.id === id)
    setStatus(id, status)
    if (status === 'watched' && current && current.status !== 'watched') {
      openCompletion({
        kind: 'watch',
        item: current,
        onSave: (v) => saveCompletion(id, v),
        onUndo: () => setStatus(id, current.status),
      })
    }
  }

  // Each season you tick off can be logged to the diary as its own entry
  // ("The Office - Season 1"). Unticking a season removes its entry.
  function handleToggleSeason(id, seasonIndex) {
    const item = items.find((i) => i.id === id)
    toggleSeason(id, seasonIndex)
    if (item?.seasons && !item.seasons[seasonIndex]) {
      const season = seasonIndex + 1
      openCompletion({
        mode: 'season',
        kind: 'watch',
        item: { ...item, title: `${item.title} – Season ${season}`, rating: 0, completedAt: undefined },
        onSave: (v) => logSeason(id, season, v),
        onUndo: () => toggleSeason(id, seasonIndex),
      })
    }
  }

  const hasActiveFilters =
    filters.genres.size > 0 ||
    filters.runtimes.size > 0 ||
    filters.providers.size > 0 ||
    filters.mediaTypes.size > 0 ||
    filters.statuses.size > 0 ||
    filters.tags.size > 0 ||
    filters.ratings.size > 0

  const visibleItems = useMemo(() => {
    let list = items.filter((item) => {
      if (filters.mediaTypes.size > 0 && !filters.mediaTypes.has(item.mediaType)) {
        return false
      }
      if (filters.statuses.size > 0) {
        if (!filters.statuses.has(item.status)) return false
      } else if (
        item.status === 'watched' &&
        filters.tags.size === 0
      ) {
        // Finished titles stay out of the way by default; select "Watched" to see
        // them, or filter by a tag - tagged items (rewatch favorites etc.) stay
        // visible regardless of watched status.
        return false
      }
      if (filters.genres.size > 0) {
        const hasGenre = item.genres?.some((g) => filters.genres.has(g))
        if (!hasGenre) return false
      }
      if (filters.tags.size > 0) {
        const hasTag = item.tags?.some((t) => filters.tags.has(t))
        if (!hasTag) return false
      }
      if (filters.runtimes.size > 0) {
        const bucketMatch = RUNTIME_BUCKETS.some(
          (b) => filters.runtimes.has(b.id) && b.test(item.runtimeMinutes)
        )
        if (!bucketMatch) return false
      }
      if (filters.providers.size > 0) {
        const hasProvider = item.providerIds?.some((pid) => filters.providers.has(pid))
        if (!hasProvider) return false
      }
      if (filters.ratings.size > 0 && !filters.ratings.has(Math.floor(item.rating))) return false
      return true
    })

    list = [...list].sort((a, b) => {
      if (filters.sort === 'title') return a.title.localeCompare(b.title)
      if (filters.sort === 'runtime')
        return (a.runtimeMinutes || 9999) - (b.runtimeMinutes || 9999)
      return b.addedAt - a.addedAt
    })

    return list
  }, [items, filters])

  const watchingItems = visibleItems.filter(
    (i) => i.status === 'watching'
  )
  const restItems = visibleItems.filter(
    (i) => i.status !== 'watching'
  )

  return (
    <>
      <Header onAdd={addItem} existingIds={existingIds} genreMaps={genreMaps} />

      {configError && (
        <div className="config-warning">
          {configError} — copy <code>.env.example</code> to <code>.env</code>, add your key, and
          restart the dev server.
        </div>
      )}

      <FilterBar
        pickItems={visibleItems}
        allGenres={allGenres}
        allTags={tagFilterOptions}
        filters={filters}
        onToggleGenre={(g) => toggleSetValue('genres', g)}
        onToggleRuntime={(r) => toggleSetValue('runtimes', r)}
        onToggleProvider={(p) => toggleSetValue('providers', p)}
        onToggleMediaType={(t) => toggleSetValue('mediaTypes', t)}
        onToggleStatus={(s) => toggleSetValue('statuses', s)}
        onToggleTag={(t) => toggleSetValue('tags', t)}
        onRenameTag={renameTag}
        onDeleteTag={deleteTag}
        onToggleRating={(r) => toggleSetValue('ratings', r)}
        onSortChange={(sort) => setFilters((prev) => ({ ...prev, sort }))}
        onClear={() => setFilters(EMPTY_FILTERS)}
        hasActiveFilters={hasActiveFilters}
      />

      {watchingItems.length > 0 && (
        <>
          <p className="section-heading section-heading-highlight">
            Currently watching · {watchingItems.length}
          </p>
          <TicketGrid
            items={watchingItems}
            onSetStatus={handleSetStatus}
            onToggleSeason={handleToggleSeason}
            onRemove={removeItem}
            onToggleTag={toggleTag}
            onSetRating={setRating}
            allTags={allTags}
            inWatchingSection
            dimDone={filters.tags.size === 0}
          />
          <div className="section-divider" />
        </>
      )}

      <p className="section-heading">
        {restItems.length} title{restItems.length === 1 ? '' : 's'} on the reel
      </p>

      {restItems.length > 0 ? (
        <TicketGrid
          items={restItems}
          onSetStatus={handleSetStatus}
          onToggleSeason={handleToggleSeason}
          onRemove={removeItem}
          onToggleTag={toggleTag}
          onSetRating={setRating}
          allTags={allTags}
          dimDone={filters.tags.size === 0}
        />
      ) : (
        watchingItems.length === 0 && <EmptyState hasAnyItems={items.length > 0} />
      )}
    </>
  )
}
