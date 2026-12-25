import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import { ButtonLink, SpecularButton } from "@/components/Buttons"
import { getActiveSpecularTargetCount } from "@/utils/specularTracker"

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

describe("SpecularButton & ButtonLink", () => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    const originalMatchMedia = window.matchMedia
    const originalRaf = window.requestAnimationFrame
    const originalCancelRaf = window.cancelAnimationFrame

    afterEach(() => {
        HTMLCanvasElement.prototype.getContext = originalGetContext
        window.matchMedia = originalMatchMedia
        window.requestAnimationFrame = originalRaf
        window.cancelAnimationFrame = originalCancelRaf
    })

    it("renders CSS specular rims without creating any WebGL context or backdrop blur on secondary ButtonLink", () => {
        const getContextSpy = vi.fn()
        HTMLCanvasElement.prototype.getContext =
            getContextSpy as unknown as typeof HTMLCanvasElement.prototype.getContext

        const { container, unmount } = render(
            <div>
                <ButtonLink href="#projects" variant="primary">
                    View Projects
                </ButtonLink>
                <ButtonLink href="#contact" variant="secondary">
                    Contact me
                </ButtonLink>
                <SpecularButton>Launch</SpecularButton>
            </div>,
        )

        expect(getContextSpy).not.toHaveBeenCalled()
        expect(container.querySelector("canvas")).not.toBeInTheDocument()
        expect(container.querySelectorAll('[data-specular-rim="true"]')).toHaveLength(3)
        expect(screen.getByRole("link", { name: /contact me/i })).not.toHaveClass("backdrop-blur-md")
        expect(getActiveSpecularTargetCount()).toBe(3)

        unmount()
        expect(getActiveSpecularTargetCount()).toBe(0)
    })

    it("stays idle until pointer approaches, caches button bounds across pointermoves, and cleans up on unmount", () => {
        mockMediaQueries({
            "(prefers-reduced-motion: reduce)": false,
            "(hover: hover) and (pointer: fine)": true,
        })

        const rafCallbacks: FrameRequestCallback[] = []
        const rafSpy = vi.fn((cb: FrameRequestCallback) => {
            rafCallbacks.push(cb)
            return rafCallbacks.length
        })
        const cancelRafSpy = vi.fn()
        window.requestAnimationFrame = rafSpy
        window.cancelAnimationFrame = cancelRafSpy

        const removeListenerSpy = vi.spyOn(window, "removeEventListener")

        const { unmount } = render(
            <ButtonLink href="#projects" proximity={200}>
                View Projects
            </ButtonLink>,
        )

        // Default autoAnimate=false must not spin rAF while idle
        expect(rafSpy).not.toHaveBeenCalled()

        const link = screen.getByRole("link", { name: /view projects/i })
        const rectSpy = vi.spyOn(link, "getBoundingClientRect").mockReturnValue({
            left: 100,
            top: 100,
            right: 260,
            bottom: 148,
            width: 160,
            height: 48,
            x: 100,
            y: 100,
            toJSON: () => ({}),
        })

        // Move pointer 3 times near button without resizing/scrolling -> cached rect read only once
        act(() => {
            window.dispatchEvent(new MouseEvent("pointermove", { clientX: 150, clientY: 120 }))
            window.dispatchEvent(new MouseEvent("pointermove", { clientX: 160, clientY: 124 }))
            window.dispatchEvent(new MouseEvent("pointermove", { clientX: 170, clientY: 126 }))
        })

        expect(rectSpy).toHaveBeenCalledTimes(1)
        expect(rafSpy).toHaveBeenCalledTimes(1)

        // Resize invalidates the cached rect so the next pointermove re-measures
        act(() => {
            window.dispatchEvent(new Event("resize"))
            window.dispatchEvent(new MouseEvent("pointermove", { clientX: 175, clientY: 126 }))
        })
        expect(rectSpy).toHaveBeenCalledTimes(2)

        unmount()
        expect(getActiveSpecularTargetCount()).toBe(0)
        expect(removeListenerSpy).toHaveBeenCalledWith("pointermove", expect.any(Function))
        removeListenerSpy.mockRestore()
    })

    it("disables specular animation and keeps rim hidden when prefers-reduced-motion is active", () => {
        mockMediaQueries({
            "(prefers-reduced-motion: reduce)": true,
            "(hover: hover) and (pointer: fine)": true,
        })

        const rafSpy = vi.fn().mockReturnValue(1)
        window.requestAnimationFrame = rafSpy

        const { container } = render(
            <ButtonLink href="#projects" autoAnimate={true}>
                View Projects
            </ButtonLink>,
        )

        const rim = container.querySelector('[data-specular-rim="true"]') as HTMLElement
        expect(rim.style.opacity).toBe("0")
        expect(rafSpy).not.toHaveBeenCalled()
    })

    it("preserves SpecularButton click and disabled semantics", () => {
        const handleClick = vi.fn()
        const { rerender } = render(<SpecularButton onClick={handleClick}>Run</SpecularButton>)

        const button = screen.getByRole("button", { name: "Run" })
        fireEvent.click(button)
        expect(handleClick).toHaveBeenCalledTimes(1)

        rerender(
            <SpecularButton onClick={handleClick} disabled>
                Run
            </SpecularButton>,
        )
        expect(screen.getByRole("button", { name: "Run" })).toBeDisabled()
    })
})
