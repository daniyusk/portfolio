import { act, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { ContactSection } from "@/components/ContactSection"
import { ProfileTilt } from "@/components/ProfileTilt"
import { resetGraphicsTierCache } from "@/utils/graphicsCapability"

function mockMediaQueries(matchesMap: Record<string, boolean>) {
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
        matches: matchesMap[query] ?? false,
        media: query,
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    }))
}

describe("Offscreen animation pausing and cleanup", () => {
    const originalIntersectionObserver = globalThis.IntersectionObserver
    const originalMatchMedia = window.matchMedia
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    const originalHiddenDescriptor = Object.getOwnPropertyDescriptor(Document.prototype, "hidden")

    beforeEach(() => {
        resetGraphicsTierCache()
    })

    afterEach(() => {
        resetGraphicsTierCache()
        globalThis.IntersectionObserver = originalIntersectionObserver
        window.matchMedia = originalMatchMedia
        HTMLCanvasElement.prototype.getContext = originalGetContext
        if (originalHiddenDescriptor) {
            Object.defineProperty(document, "hidden", originalHiddenDescriptor)
        } else {
            Object.defineProperty(document, "hidden", { configurable: true, value: false })
        }
    })

    it("pauses ProfileTilt ring spin offscreen, caches pointer rect, and cleans up listeners", () => {
        const observers: Array<{ target: Element | null; cb: IntersectionObserverCallback }> = []
        globalThis.IntersectionObserver = class MockIntersectionObserver {
            private entry: { target: Element | null; cb: IntersectionObserverCallback }
            constructor(cb: IntersectionObserverCallback) {
                this.entry = { target: null, cb }
                observers.push(this.entry)
            }
            observe(target: Element) {
                this.entry.target = target
            }
            unobserve() {}
            disconnect() {}
        } as unknown as typeof IntersectionObserver

        mockMediaQueries({
            "(prefers-reduced-motion: reduce)": false,
            "(hover: hover) and (pointer: fine)": true,
        })

        const { container, unmount } = render(<ProfileTilt />)
        const figure = container.querySelector("figure") as HTMLElement
        const ring = container.querySelector('[data-profile-ring="true"]') as HTMLElement
        const avatar = container.querySelector("img") as HTMLImageElement

        expect(avatar).toHaveAttribute("width", "512")
        expect(avatar).toHaveAttribute("height", "512")
        expect(avatar).toHaveAttribute("decoding", "async")
        expect(ring.style.animationPlayState).toBe("running")

        const rectSpy = vi.spyOn(figure, "getBoundingClientRect").mockReturnValue({
            left: 0,
            top: 0,
            right: 300,
            bottom: 300,
            width: 300,
            height: 300,
            x: 0,
            y: 0,
            toJSON: () => ({}),
        })

        const removeFigureListenerSpy = vi.spyOn(figure, "removeEventListener")

        act(() => {
            figure.dispatchEvent(new MouseEvent("pointerenter"))
            figure.dispatchEvent(new MouseEvent("pointermove", { clientX: 120, clientY: 140 }))
            figure.dispatchEvent(new MouseEvent("pointermove", { clientX: 160, clientY: 150 }))
        })
        expect(rectSpy).toHaveBeenCalledTimes(1)

        // Leaving viewport pauses the spinning conic ring
        act(() => {
            const targetObserver = observers.find((o) => o.target === figure)
            targetObserver?.cb([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver)
        })
        expect(ring.style.animationPlayState).toBe("paused")

        unmount()
        expect(removeFigureListenerSpy).toHaveBeenCalledWith("pointermove", expect.any(Function))
        removeFigureListenerSpy.mockRestore()
    })

    it("pauses SubtleStars offscreen and on hidden tab, and reduces star count on software WebGL", () => {
        const observers: Array<{ target: Element | null; cb: IntersectionObserverCallback }> = []
        globalThis.IntersectionObserver = class MockIntersectionObserver {
            private entry: { target: Element | null; cb: IntersectionObserverCallback }
            constructor(cb: IntersectionObserverCallback) {
                this.entry = { target: null, cb }
                observers.push(this.entry)
            }
            observe(target: Element) {
                this.entry.target = target
            }
            unobserve() {}
            disconnect() {}
        } as unknown as typeof IntersectionObserver

        let isHidden = false
        Object.defineProperty(document, "hidden", {
            configurable: true,
            get: () => isHidden,
        })

        // Simulate software-only WebGL (reject failIfMajorPerformanceCaveat)
        HTMLCanvasElement.prototype.getContext = vi.fn((contextId: string, attrs?: WebGLContextAttributes) => {
            if (attrs?.failIfMajorPerformanceCaveat) return null
            if (contextId === "webgl2") {
                return {
                    getExtension: vi.fn((name: string) =>
                        name === "WEBGL_lose_context" ? { loseContext: vi.fn() } : null,
                    ),
                    getParameter: vi.fn(),
                }
            }
            return null
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const { container } = render(<ContactSection />)
        const section = container.querySelector("section") as HTMLElement
        const starsContainer = container.querySelector("[data-stars-active]") as HTMLElement

        expect(starsContainer).toHaveAttribute("data-stars-active", "false")
        expect(starsContainer.querySelectorAll("span")).toHaveLength(36)

        // Enter viewport -> stars animate
        act(() => {
            const targetObserver = observers.find((o) => o.target === section)
            targetObserver?.cb([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver)
        })
        expect(starsContainer).toHaveAttribute("data-stars-active", "true")

        // Tab hidden -> stars pause
        act(() => {
            isHidden = true
            document.dispatchEvent(new Event("visibilitychange"))
        })
        expect(starsContainer).toHaveAttribute("data-stars-active", "false")
    })
})
