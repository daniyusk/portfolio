import { act, render, renderHook, screen } from "@testing-library/react"
import { useRef } from "react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useDocumentVisibility } from "@/hooks/useDocumentVisibility"
import { useInViewport } from "@/hooks/useInViewport"
import { useMediaPreferences } from "@/hooks/useMediaPreferences"
import { getGraphicsTier, isHardwareAccelerated, resetGraphicsTierCache } from "@/utils/graphicsCapability"

describe("graphicsCapability", () => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext

    beforeEach(() => {
        resetGraphicsTierCache()
    })

    afterEach(() => {
        resetGraphicsTierCache()
        HTMLCanvasElement.prototype.getContext = originalGetContext
    })

    it("detects hardware WebGL, releases the probe context, and memoizes the result", () => {
        const loseContext = vi.fn()
        const getContextMock = vi.fn().mockReturnValue({
            getExtension: vi.fn((name: string) => {
                if (name === "WEBGL_lose_context") return { loseContext }
                return null
            }),
            getParameter: vi.fn(),
        })
        HTMLCanvasElement.prototype.getContext =
            getContextMock as unknown as typeof HTMLCanvasElement.prototype.getContext

        expect(getGraphicsTier()).toBe("hardware")
        expect(isHardwareAccelerated()).toBe(true)
        expect(getContextMock).toHaveBeenCalledTimes(1)
        expect(getContextMock).toHaveBeenCalledWith("webgl2", { failIfMajorPerformanceCaveat: true })
        expect(loseContext).toHaveBeenCalledTimes(1)
    })

    it("classifies WebGL as software when failIfMajorPerformanceCaveat rejects it", () => {
        const loseContext = vi.fn()
        const getContextMock = vi.fn((contextId: string, attrs?: WebGLContextAttributes) => {
            if (attrs?.failIfMajorPerformanceCaveat) return null
            if (contextId === "webgl2") {
                return {
                    getExtension: vi.fn((name: string) => (name === "WEBGL_lose_context" ? { loseContext } : null)),
                    getParameter: vi.fn(),
                }
            }
            return null
        })
        HTMLCanvasElement.prototype.getContext =
            getContextMock as unknown as typeof HTMLCanvasElement.prototype.getContext

        expect(getGraphicsTier()).toBe("software")
        expect(isHardwareAccelerated()).toBe(false)
        expect(loseContext).toHaveBeenCalledTimes(1)
    })

    it("classifies known software renderer strings (e.g. SwiftShader) as software", () => {
        const loseContext = vi.fn()
        const getContextMock = vi.fn().mockReturnValue({
            getExtension: vi.fn((name: string) => {
                if (name === "WEBGL_debug_renderer_info") return { UNMASKED_RENDERER_WEBGL: 0x9246 }
                if (name === "WEBGL_lose_context") return { loseContext }
                return null
            }),
            getParameter: vi.fn().mockReturnValue("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))"),
        })
        HTMLCanvasElement.prototype.getContext =
            getContextMock as unknown as typeof HTMLCanvasElement.prototype.getContext

        expect(getGraphicsTier()).toBe("software")
        expect(isHardwareAccelerated()).toBe(false)
        expect(loseContext).toHaveBeenCalledTimes(1)
    })

    it("returns none when WebGL is unavailable or getContext throws", () => {
        const getContextMock = vi.fn(() => {
            throw new Error("WebGL disabled")
        })
        HTMLCanvasElement.prototype.getContext =
            getContextMock as unknown as typeof HTMLCanvasElement.prototype.getContext

        expect(getGraphicsTier()).toBe("none")
        expect(isHardwareAccelerated()).toBe(false)
    })
})

describe("useDocumentVisibility", () => {
    const originalHiddenDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "hidden")

    afterEach(() => {
        if (originalHiddenDescriptor) {
            Object.defineProperty(document, "hidden", originalHiddenDescriptor)
        } else {
            Object.defineProperty(document, "hidden", { configurable: true, value: false })
        }
    })

    it("tracks visibilitychange transitions and cleans up the listener on unmount", () => {
        let isHidden = false
        Object.defineProperty(document, "hidden", {
            configurable: true,
            get: () => isHidden,
        })

        const removeListenerSpy = vi.spyOn(document, "removeEventListener")
        const { result, unmount } = renderHook(() => useDocumentVisibility())

        expect(result.current).toBe(true)

        act(() => {
            isHidden = true
            document.dispatchEvent(new Event("visibilitychange"))
        })
        expect(result.current).toBe(false)

        act(() => {
            isHidden = false
            document.dispatchEvent(new Event("visibilitychange"))
        })
        expect(result.current).toBe(true)

        unmount()
        expect(removeListenerSpy).toHaveBeenCalledWith("visibilitychange", expect.any(Function))
        removeListenerSpy.mockRestore()
    })
})

describe("useInViewport", () => {
    const originalIntersectionObserver = globalThis.IntersectionObserver

    afterEach(() => {
        globalThis.IntersectionObserver = originalIntersectionObserver
    })

    it("updates intersection state from IntersectionObserver and disconnects on unmount", () => {
        let observerCallback: IntersectionObserverCallback | null = null
        let observedOptions: IntersectionObserverInit | undefined
        const observe = vi.fn()
        const disconnect = vi.fn()

        globalThis.IntersectionObserver = class MockIntersectionObserver {
            constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
                observerCallback = callback
                observedOptions = options
            }
            observe = observe
            unobserve = vi.fn()
            disconnect = disconnect
        } as unknown as typeof IntersectionObserver

        function ViewportProbe() {
            const targetRef = useRef<HTMLDivElement>(null)
            const inViewport = useInViewport(targetRef, { rootMargin: "150px", threshold: 0.1 })
            return <div ref={targetRef} data-testid="probe" data-in-view={String(inViewport)} />
        }

        const { unmount } = render(<ViewportProbe />)
        const probe = screen.getByTestId("probe")

        expect(observe).toHaveBeenCalledWith(probe)
        expect(observedOptions).toEqual({ rootMargin: "150px", threshold: 0.1 })
        expect(probe).toHaveAttribute("data-in-view", "true")

        act(() => {
            observerCallback?.([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
        })
        expect(probe).toHaveAttribute("data-in-view", "false")

        act(() => {
            observerCallback?.([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
        })
        expect(probe).toHaveAttribute("data-in-view", "true")

        unmount()
        expect(disconnect).toHaveBeenCalledTimes(1)
    })

    it("falls back to true when IntersectionObserver is unavailable", () => {
        globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver

        function ViewportProbe() {
            const targetRef = useRef<HTMLDivElement>(null)
            const inViewport = useInViewport(targetRef, { initialInView: false })
            return <div ref={targetRef} data-testid="probe" data-in-view={String(inViewport)} />
        }

        render(<ViewportProbe />)
        expect(screen.getByTestId("probe")).toHaveAttribute("data-in-view", "true")
    })
})

describe("useMediaPreferences", () => {
    const originalMatchMedia = window.matchMedia

    afterEach(() => {
        window.matchMedia = originalMatchMedia
    })

    it("tracks prefers-reduced-motion and fine-pointer hover changes reactively", () => {
        const listeners = new Map<string, Set<() => void>>()
        const state = new Map<string, boolean>([
            ["(prefers-reduced-motion: reduce)", false],
            ["(hover: hover) and (pointer: fine)", true],
        ])

        const removeListenerSpy = vi.fn()

        window.matchMedia = vi.fn().mockImplementation((query: string) => {
            if (!listeners.has(query)) {
                listeners.set(query, new Set())
            }
            return {
                get matches() {
                    return state.get(query) ?? false
                },
                media: query,
                onchange: null,
                addEventListener: vi.fn((_event: string, cb: () => void) => {
                    listeners.get(query)?.add(cb)
                }),
                removeEventListener: vi.fn((_event: string, cb: () => void) => {
                    listeners.get(query)?.delete(cb)
                    removeListenerSpy(query)
                }),
                addListener: vi.fn(),
                removeListener: vi.fn(),
                dispatchEvent: vi.fn(),
            }
        })

        const { result, unmount } = renderHook(() => useMediaPreferences())

        expect(result.current).toEqual({
            prefersReducedMotion: false,
            canHoverFinePointer: true,
        })

        act(() => {
            state.set("(prefers-reduced-motion: reduce)", true)
            for (const cb of listeners.get("(prefers-reduced-motion: reduce)") ?? []) cb()
        })
        expect(result.current.prefersReducedMotion).toBe(true)

        act(() => {
            state.set("(hover: hover) and (pointer: fine)", false)
            for (const cb of listeners.get("(hover: hover) and (pointer: fine)") ?? []) cb()
        })
        expect(result.current.canHoverFinePointer).toBe(false)

        unmount()
        expect(removeListenerSpy).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)")
        expect(removeListenerSpy).toHaveBeenCalledWith("(hover: hover) and (pointer: fine)")
    })
})
