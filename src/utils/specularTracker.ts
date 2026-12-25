export interface SpecularTrackerConfig {
    intensity: number
    speed: number
    followMouse: boolean
    proximity: number
    autoAnimate: boolean
    enabled: boolean
}

export interface SpecularRegistration {
    update: (config: SpecularTrackerConfig) => void
    unregister: () => void
}

interface TrackedEntry {
    target: HTMLElement
    fxEl: HTMLElement
    beamEl: HTMLElement
    config: SpecularTrackerConfig
    rect: DOMRect | null
    rectDirty: boolean
    inViewport: boolean
    pointerAngle: number | null
    proximityT: number
    angle: number
    idleAngle: number
    bright: number
    lastWrittenOpacity: number
    lastWrittenAngle: number
}

const DEFAULT_ANGLE = 2.4
const SETTLE_EPSILON = 0.002
const ANGLE_EPSILON = 0.003

const entries = new Set<TrackedEntry>()
const elementToEntry = new WeakMap<Element, TrackedEntry>()

let listenersAttached = false
let intersectionObserver: IntersectionObserver | null = null
let resizeObserver: ResizeObserver | null = null
let rafId: number | null = null
let lastFrameTime = 0
let lastPointer: { x: number; y: number } | null = null

function applyStyles(entry: TrackedEntry, opacity: number, angleRad: number): void {
    const clampedOpacity = Math.max(0, Math.min(1, opacity))
    const angleDeg = (-angleRad * 180) / Math.PI + 90

    if (
        Math.abs(clampedOpacity - entry.lastWrittenOpacity) > 0.001 ||
        (clampedOpacity === 0 && entry.lastWrittenOpacity !== 0)
    ) {
        entry.fxEl.style.opacity = clampedOpacity === 0 ? "0" : clampedOpacity.toFixed(3)
        entry.lastWrittenOpacity = clampedOpacity
    }

    if (clampedOpacity > 0 && Math.abs(angleDeg - entry.lastWrittenAngle) > 0.05) {
        entry.beamEl.style.transform = `translate(-50%, -50%) rotate(${angleDeg.toFixed(2)}deg)`
        entry.lastWrittenAngle = angleDeg
    }
}

function getEntryRect(entry: TrackedEntry): DOMRect {
    if (!entry.rect || entry.rectDirty) {
        entry.rect = entry.target.getBoundingClientRect()
        entry.rectDirty = false
    }
    return entry.rect
}

function updateEntryPointer(entry: TrackedEntry, clientX: number, clientY: number): boolean {
    if (!entry.config.enabled || !entry.config.followMouse || !entry.inViewport) {
        entry.proximityT = 0
        return false
    }

    const rect = getEntryRect(entry)
    if (rect.width <= 0 || rect.height <= 0) {
        entry.proximityT = 0
        return false
    }

    const cx = rect.left + rect.width / 2
    const cy = rect.top + rect.height / 2
    const dx = Math.max(rect.left - clientX, 0, clientX - rect.right)
    const dy = Math.max(rect.top - clientY, 0, clientY - rect.bottom)
    const dist = Math.hypot(dx, dy)

    if (dist === 0) {
        const nx = (clientX - cx) / (rect.width / 2)
        const ny = (cy - clientY) / (rect.height / 2)
        entry.pointerAngle = Math.atan2(2 / rect.height, -2 / rect.width) + nx * 0.3 + ny * 0.15
    } else {
        entry.pointerAngle = Math.atan2(cy - clientY, clientX - cx)
    }

    const t = Math.max(0, 1 - dist / Math.max(entry.config.proximity, 1))
    entry.proximityT = t * t * (3 - 2 * t)
    return entry.proximityT > 0 || entry.bright > SETTLE_EPSILON
}

function stopLoop(): void {
    if (rafId !== null) {
        cancelAnimationFrame(rafId)
        rafId = null
    }
}

function ensureLoop(): void {
    if (rafId !== null) return
    if (typeof document !== "undefined" && document.hidden) return
    lastFrameTime = performance.now()
    rafId = requestAnimationFrame(tick)
}

function tick(now: number): void {
    rafId = null
    if (typeof document !== "undefined" && document.hidden) return

    const dt = Math.min(Math.max((now - lastFrameTime) / 1000, 0), 0.05)
    lastFrameTime = now

    let needsAnotherFrame = false

    for (const entry of entries) {
        if (!entry.config.enabled || !entry.inViewport) {
            if (entry.lastWrittenOpacity !== 0) {
                entry.bright = 0
                applyStyles(entry, 0, entry.angle)
            }
            continue
        }

        const p = entry.config
        if (p.autoAnimate) {
            entry.idleAngle += p.speed * dt
        }

        const steer = p.followMouse && entry.pointerAngle !== null && (!p.autoAnimate || entry.proximityT > 0)
        const targetAngle = steer && entry.pointerAngle !== null ? entry.pointerAngle : entry.idleAngle
        const diff = ((targetAngle - entry.angle + Math.PI * 3) % (Math.PI * 2)) - Math.PI
        entry.angle += diff * (1 - Math.exp(-dt * 7))

        const brightTarget = p.autoAnimate ? 1 : entry.proximityT
        entry.bright += (brightTarget - entry.bright) * (1 - Math.exp(-dt * 8))

        const brightSettled = Math.abs(brightTarget - entry.bright) <= SETTLE_EPSILON
        if (brightSettled) {
            entry.bright = brightTarget
        }

        const angleSettled = Math.abs(diff) <= ANGLE_EPSILON
        if (angleSettled) {
            entry.angle = targetAngle
        }

        applyStyles(entry, p.intensity * entry.bright, entry.angle)

        if (p.autoAnimate || !brightSettled || (entry.bright > SETTLE_EPSILON && !angleSettled)) {
            needsAnotherFrame = true
        }
    }

    if (needsAnotherFrame) {
        rafId = requestAnimationFrame(tick)
    }
}

function handlePointerMove(event: PointerEvent): void {
    lastPointer = { x: event.clientX, y: event.clientY }
    let shouldWake = false

    for (const entry of entries) {
        if (updateEntryPointer(entry, event.clientX, event.clientY)) {
            shouldWake = true
        }
    }

    if (shouldWake) {
        ensureLoop()
    }
}

function markAllRectsDirty(): void {
    for (const entry of entries) {
        entry.rectDirty = true
    }
}

function handleVisibilityChange(): void {
    if (document.hidden) {
        stopLoop()
        return
    }

    for (const entry of entries) {
        if (entry.config.enabled && entry.inViewport && (entry.config.autoAnimate || entry.bright > SETTLE_EPSILON)) {
            ensureLoop()
            break
        }
    }
}

function attachGlobalListeners(): void {
    if (listenersAttached || typeof window === "undefined") return
    listenersAttached = true

    window.addEventListener("pointermove", handlePointerMove, { passive: true })
    window.addEventListener("resize", markAllRectsDirty, { passive: true })
    window.addEventListener("scroll", markAllRectsDirty, { passive: true, capture: true })
    document.addEventListener("visibilitychange", handleVisibilityChange)

    if (typeof IntersectionObserver !== "undefined") {
        intersectionObserver = new IntersectionObserver(
            (observedEntries) => {
                let shouldWake = false
                for (const ioEntry of observedEntries) {
                    const tracked = elementToEntry.get(ioEntry.target)
                    if (!tracked) continue
                    tracked.inViewport = ioEntry.isIntersecting
                    tracked.rectDirty = true
                    if (tracked.inViewport && tracked.config.enabled) {
                        if (lastPointer) {
                            updateEntryPointer(tracked, lastPointer.x, lastPointer.y)
                        }
                        if (tracked.config.autoAnimate || tracked.proximityT > 0) {
                            shouldWake = true
                        }
                    } else if (!tracked.inViewport) {
                        tracked.proximityT = 0
                        if (tracked.lastWrittenOpacity !== 0) {
                            tracked.bright = 0
                            applyStyles(tracked, 0, tracked.angle)
                        }
                    }
                }
                if (shouldWake) ensureLoop()
            },
            { rootMargin: "260px" },
        )
    }

    if (typeof ResizeObserver !== "undefined") {
        resizeObserver = new ResizeObserver((observedEntries) => {
            for (const roEntry of observedEntries) {
                const tracked = elementToEntry.get(roEntry.target)
                if (tracked) tracked.rectDirty = true
            }
        })
    }
}

function detachGlobalListeners(): void {
    if (!listenersAttached || typeof window === "undefined") return
    listenersAttached = false

    stopLoop()
    window.removeEventListener("pointermove", handlePointerMove)
    window.removeEventListener("resize", markAllRectsDirty)
    window.removeEventListener("scroll", markAllRectsDirty, { capture: true })
    document.removeEventListener("visibilitychange", handleVisibilityChange)

    intersectionObserver?.disconnect()
    intersectionObserver = null
    resizeObserver?.disconnect()
    resizeObserver = null
    lastPointer = null
}

/**
 * Registers a button's specular rim overlay with the shared pointer proximity scheduler.
 * Automatically pauses offscreen, on hidden tabs, and whenever all buttons settle.
 */
export function registerSpecularTarget(
    target: HTMLElement,
    fxEl: HTMLElement,
    beamEl: HTMLElement,
    initialConfig: SpecularTrackerConfig,
): SpecularRegistration {
    const entry: TrackedEntry = {
        target,
        fxEl,
        beamEl,
        config: initialConfig,
        rect: null,
        rectDirty: true,
        inViewport: true,
        pointerAngle: null,
        proximityT: 0,
        angle: DEFAULT_ANGLE,
        idleAngle: DEFAULT_ANGLE,
        bright: 0,
        lastWrittenOpacity: -1,
        lastWrittenAngle: Number.NaN,
    }

    attachGlobalListeners()
    entries.add(entry)
    elementToEntry.set(target, entry)
    intersectionObserver?.observe(target)
    resizeObserver?.observe(target)

    if (!initialConfig.enabled) {
        applyStyles(entry, 0, entry.angle)
    } else if (initialConfig.autoAnimate) {
        ensureLoop()
    } else {
        applyStyles(entry, 0, entry.angle)
    }

    return {
        update(nextConfig: SpecularTrackerConfig) {
            entry.config = nextConfig
            if (!nextConfig.enabled) {
                entry.proximityT = 0
                entry.bright = 0
                applyStyles(entry, 0, entry.angle)
                return
            }
            if (nextConfig.autoAnimate && entry.inViewport) {
                ensureLoop()
            }
        },
        unregister() {
            entries.delete(entry)
            elementToEntry.delete(target)
            intersectionObserver?.unobserve(target)
            resizeObserver?.unobserve(target)
            if (entries.size === 0) {
                detachGlobalListeners()
            }
        },
    }
}

export function getActiveSpecularTargetCount(): number {
    return entries.size
}
