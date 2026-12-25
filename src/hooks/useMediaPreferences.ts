import { useEffect, useState } from "react"

export interface MediaPreferences {
    prefersReducedMotion: boolean
    canHoverFinePointer: boolean
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)"
const FINE_POINTER_HOVER_QUERY = "(hover: hover) and (pointer: fine)"

function readMediaQuery(query: string, fallback: boolean): boolean {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
        return fallback
    }
    return window.matchMedia(query).matches
}

function subscribeMediaQuery(mediaQuery: MediaQueryList, listener: () => void): () => void {
    if (typeof mediaQuery.addEventListener === "function") {
        mediaQuery.addEventListener("change", listener)
        return () => mediaQuery.removeEventListener("change", listener)
    }

    mediaQuery.addListener(listener)
    return () => mediaQuery.removeListener(listener)
}

/**
 * Reactively tracks user motion and pointer-capability preferences.
 */
export function useMediaPreferences(): MediaPreferences {
    const [preferences, setPreferences] = useState<MediaPreferences>(() => ({
        prefersReducedMotion: readMediaQuery(REDUCED_MOTION_QUERY, false),
        canHoverFinePointer: readMediaQuery(FINE_POINTER_HOVER_QUERY, false),
    }))

    useEffect(() => {
        if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
            return
        }

        const reducedMotionQuery = window.matchMedia(REDUCED_MOTION_QUERY)
        const finePointerQuery = window.matchMedia(FINE_POINTER_HOVER_QUERY)

        const syncPreferences = () => {
            setPreferences((prev) => {
                const nextReducedMotion = reducedMotionQuery.matches
                const nextFinePointer = finePointerQuery.matches
                if (prev.prefersReducedMotion === nextReducedMotion && prev.canHoverFinePointer === nextFinePointer) {
                    return prev
                }
                return {
                    prefersReducedMotion: nextReducedMotion,
                    canHoverFinePointer: nextFinePointer,
                }
            })
        }

        syncPreferences()
        const unsubscribeReduced = subscribeMediaQuery(reducedMotionQuery, syncPreferences)
        const unsubscribePointer = subscribeMediaQuery(finePointerQuery, syncPreferences)

        return () => {
            unsubscribeReduced()
            unsubscribePointer()
        }
    }, [])

    return preferences
}
