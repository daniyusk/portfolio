import { type RefObject, useEffect, useState } from "react"

export interface UseInViewportOptions {
    rootMargin?: string
    threshold?: number | number[]
    initialInView?: boolean
}

/**
 * Tracks whether a referenced element currently intersects the viewport.
 * Falls back to `true` when IntersectionObserver is unavailable so content stays active.
 */
export function useInViewport(ref: RefObject<Element | null>, options: UseInViewportOptions = {}): boolean {
    const { rootMargin = "0px", threshold = 0, initialInView = true } = options
    const [isInViewport, setIsInViewport] = useState<boolean>(initialInView)

    const thresholdKey = Array.isArray(threshold) ? threshold.join(",") : String(threshold)

    useEffect(() => {
        const element = ref.current
        if (!element) return

        if (typeof window === "undefined" || typeof IntersectionObserver === "undefined") {
            setIsInViewport(true)
            return
        }

        const parsedThreshold = thresholdKey.includes(",") ? thresholdKey.split(",").map(Number) : Number(thresholdKey)

        const observer = new IntersectionObserver(
            (entries) => {
                const entry = entries[entries.length - 1]
                if (entry) {
                    setIsInViewport(entry.isIntersecting)
                }
            },
            { rootMargin, threshold: parsedThreshold },
        )

        observer.observe(element)
        return () => {
            observer.disconnect()
        }
    }, [ref, rootMargin, thresholdKey])

    return isInViewport
}
