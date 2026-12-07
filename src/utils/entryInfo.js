import { posterUrl } from '../api/tmdb'
import { coverUrl as openLibraryCoverUrl } from '../api/openLibrary'

// One place that knows how to describe an item from any tab (type label,
// byline, cover image). Used by the Diary and by the "Finished" popup.
export function describeEntry(kind, item) {
  switch (kind) {
    case 'watch':
      return {
        tag: item.mediaType === 'tv' ? 'TV' : 'Film',
        sub: item.year,
        cover: item.posterPath ? posterUrl(item.posterPath, 'w185') : null,
      }
    case 'read':
      return {
        tag: 'Book',
        sub: item.author,
        cover: item.coverUrl || (item.coverId ? openLibraryCoverUrl(item.coverId, 'M') : null),
      }
    case 'listen':
      return {
        tag: 'Listen',
        sub: item.author || item.subtitle,
        cover: item.coverUrl || (item.coverId ? openLibraryCoverUrl(item.coverId, 'M') : null),
      }
    case 'albums':
      return { tag: 'Album', sub: item.artist, cover: item.coverUrl }
    default:
      return { tag: 'Game', sub: item.year, cover: item.coverUrl }
  }
}
