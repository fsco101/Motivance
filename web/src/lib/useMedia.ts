import { useCallback, useSyncExternalStore } from 'react'

/** True while the window matches `query`, following resizes. */
export function useMedia(query: string) {
  const subscribe = useCallback((changed: () => void) => {
    const list = window.matchMedia(query)
    list.addEventListener('change', changed)
    return () => list.removeEventListener('change', changed)
  }, [query])
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches, () => true)
}

/** True from tablet width up; below it, the header has room only for the page's title. */
export const useTabletWindow = () => useMedia('(min-width: 48rem)')
