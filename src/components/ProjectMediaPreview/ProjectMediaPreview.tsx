import { useEffect, useMemo, useRef, useState } from "react"
import { useMediaPreferences } from "@/hooks/useMediaPreferences"
import { cn } from "@/styles/utils"
import type { ProjectCover, ProjectMedia } from "@/types/project"
import { getPlaybackRange, getPreviewStart, getVideoSources } from "@/utils/projectMedia"

export interface ProjectMediaPreviewProps {
    media: ProjectMedia
    cover?: ProjectCover
    title: string
    className?: string
}

export function ProjectMediaPreview({ media, cover, title, className }: ProjectMediaPreviewProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const videoRef = useRef<HTMLVideoElement>(null)
    const { prefersReducedMotion, canHoverFinePointer } = useMediaPreferences()
    const [hasActivatedPreview, setHasActivatedPreview] = useState(false)
    const [isPlaying, setIsPlaying] = useState(false)
    const [hasVideoError, setHasVideoError] = useState(false)

    const videoMedia = media.type === "video" ? media : undefined
    const previewStart = videoMedia ? getPreviewStart(videoMedia) : 0
    const playbackRange = videoMedia ? getPlaybackRange(videoMedia) : undefined
    const videoSources = useMemo(() => (videoMedia ? getVideoSources(videoMedia) : []), [videoMedia])

    const mediaFallback = media.type === "video" ? undefined : media.thumbnailUrl || media.url
    const staticSource = cover?.url || mediaFallback
    const staticAlt = cover?.alt || media.alt || `${title} preview`
    const shouldMountVideo = media.type === "video" && !hasVideoError && (hasActivatedPreview || !staticSource)

    useEffect(() => {
        const container = containerRef.current
        if (!container) return
        const trigger = container.closest<HTMLElement>("[data-project-preview-trigger]") ?? container

        const startPreview = () => {
            if (prefersReducedMotion || media.type === "image" || hasVideoError) return
            if (media.type === "video" && staticSource && !canHoverFinePointer) return

            setHasActivatedPreview(true)
            setIsPlaying(true)
        }

        const resetPreview = () => {
            setIsPlaying(false)

            const video = videoRef.current
            if (!video) return

            video.pause()
            try {
                video.currentTime = previewStart
            } catch {
                // Ignore seek before metadata is loaded.
            }
        }

        trigger.addEventListener("mouseenter", startPreview)
        trigger.addEventListener("mouseleave", resetPreview)

        return () => {
            trigger.removeEventListener("mouseenter", startPreview)
            trigger.removeEventListener("mouseleave", resetPreview)
            resetPreview()
        }
    }, [canHoverFinePointer, hasVideoError, media.type, prefersReducedMotion, previewStart, staticSource])

    useEffect(() => {
        if (!isPlaying || !shouldMountVideo) return
        const video = videoRef.current
        if (!video) return

        video.muted = true
        try {
            if (video.readyState >= 1) {
                video.currentTime = previewStart
            }
        } catch {
            // Ignore seek before metadata is loaded.
        }

        const playPromise = video.play?.()
        if (playPromise && typeof playPromise.catch === "function") {
            void playPromise.catch(() => setIsPlaying(false))
        }
    }, [isPlaying, previewStart, shouldMountVideo])

    const handleLoadedMetadata = () => {
        const video = videoRef.current
        if (!video) return
        try {
            video.currentTime = previewStart
        } catch {
            // Ignore seek errors on unready media.
        }
    }

    const handleTimeUpdate = () => {
        const video = videoRef.current
        if (!video || !playbackRange) return
        if (video.currentTime >= playbackRange.end) {
            video.currentTime = playbackRange.start
        }
    }

    return (
        <div ref={containerRef} className={cn("relative h-full w-full overflow-hidden bg-zinc-950", className)}>
            {staticSource && (
                <img
                    src={staticSource}
                    alt={staticAlt}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    className="pointer-events-none h-full w-full select-none object-cover motion-safe:transition-transform motion-safe:duration-500 motion-safe:group-hover:scale-[1.025]"
                />
            )}

            {shouldMountVideo && (
                <video
                    ref={videoRef}
                    title={`${title} preview`}
                    aria-hidden={staticSource ? "true" : undefined}
                    aria-label={staticSource ? undefined : media.alt || `${title} preview video`}
                    muted
                    loop
                    playsInline
                    preload="metadata"
                    tabIndex={-1}
                    data-preview-video="true"
                    data-source={media.url}
                    data-preview-start={previewStart}
                    data-clip-end={playbackRange?.end}
                    onLoadedMetadata={handleLoadedMetadata}
                    onTimeUpdate={handleTimeUpdate}
                    onError={() => {
                        setIsPlaying(false)
                        setHasVideoError(true)
                    }}
                    className={cn(
                        "pointer-events-none absolute inset-0 h-full w-full select-none bg-zinc-950 object-cover outline-none",
                        "motion-safe:transition-opacity motion-safe:duration-200",
                        (isPlaying || !staticSource) && !hasVideoError ? "opacity-100" : "opacity-0",
                    )}
                >
                    {videoSources.map((source) => (
                        <source key={source.src} src={source.src} type={source.type} />
                    ))}
                </video>
            )}

            {media.type === "gif" && isPlaying && (
                <img
                    src={media.url}
                    alt=""
                    aria-hidden="true"
                    draggable={false}
                    className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
                />
            )}
        </div>
    )
}
