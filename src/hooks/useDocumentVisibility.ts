import { useEffect, useState } from "react"

function getDocumentVisible(): boolean {
    return typeof document !== "undefined" ? !document.hidden : true
}

/**
 * Tracks whether the current browser tab is visible via the Page Visibility API.
 */
export function useDocumentVisibility(): boolean {
    const [isVisible, setIsVisible] = useState<boolean>(getDocumentVisible)

    useEffect(() => {
        if (typeof document === "undefined") return

        const handleVisibilityChange = () => {
            setIsVisible(!document.hidden)
        }

        handleVisibilityChange()
        document.addEventListener("visibilitychange", handleVisibilityChange)
        return () => {
            document.removeEventListener("visibilitychange", handleVisibilityChange)
        }
    }, [])

    return isVisible
}
