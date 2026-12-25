import { act, render } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { Dither } from "@/components/Dither"
import { resetGraphicsTierCache } from "@/utils/graphicsCapability"

function createSpyWebGLContext() {
    const loseContext = vi.fn()
    return {
        loseContext,
        gl: {
            VERTEX_SHADER: 0x8b31,
            FRAGMENT_SHADER: 0x8b30,
            COMPILE_STATUS: 0x8b81,
            LINK_STATUS: 0x8b82,
            ARRAY_BUFFER: 0x8892,
            STATIC_DRAW: 0x88e4,
            FLOAT: 0x1406,
            TRIANGLES: 0x0004,
            viewport: vi.fn(),
            getParameter: vi.fn(),
            getExtension: vi.fn((name: string) => (name === "WEBGL_lose_context" ? { loseContext } : null)),
            createShader: vi.fn(() => ({})),
            shaderSource: vi.fn(),
            compileShader: vi.fn(),
            getShaderParameter: vi.fn().mockReturnValue(true),
            deleteShader: vi.fn(),
            createProgram: vi.fn(() => ({})),
            attachShader: vi.fn(),
            linkProgram: vi.fn(),
            getProgramParameter: vi.fn().mockReturnValue(true),
            useProgram: vi.fn(),
            deleteProgram: vi.fn(),
            createBuffer: vi.fn(() => ({})),
            bindBuffer: vi.fn(),
            bufferData: vi.fn(),
            deleteBuffer: vi.fn(),
            getUniformLocation: vi.fn(() => ({})),
            getAttribLocation: vi.fn().mockReturnValue(0),
            enableVertexAttribArray: vi.fn(),
            vertexAttribPointer: vi.fn(),
            uniform1f: vi.fn(),
            uniform2f: vi.fn(),
            uniform3f: vi.fn(),
            drawArrays: vi.fn(),
        },
    }
}

describe("Dither Component", () => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext
    const originalMatchMedia = window.matchMedia
    const originalRaf = window.requestAnimationFrame
    const originalCancelRaf = window.cancelAnimationFrame

    beforeEach(() => {
        resetGraphicsTierCache()
    })

    afterEach(() => {
        resetGraphicsTierCache()
        HTMLCanvasElement.prototype.getContext = originalGetContext
        window.matchMedia = originalMatchMedia
        window.requestAnimationFrame = originalRaf
        window.cancelAnimationFrame = originalCancelRaf
    })

    it("renders a single static frame with zero rAF ticks when disableAnimation is true", () => {
        const probeCtx = createSpyWebGLContext()
        const mainCtx = createSpyWebGLContext()
        let callIndex = 0
        HTMLCanvasElement.prototype.getContext = vi.fn((id: string) => {
            if (id !== "webgl2") return null
            callIndex += 1
            return callIndex === 1 ? probeCtx.gl : mainCtx.gl
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const rafSpy = vi.fn().mockReturnValue(1)
        window.requestAnimationFrame = rafSpy

        const { container, unmount } = render(<Dither disableAnimation />)
        const wrapper = container.firstElementChild as HTMLElement

        expect(wrapper).toHaveAttribute("data-dither-mode", "static")
        expect(mainCtx.gl.drawArrays).toHaveBeenCalledTimes(1)
        expect(rafSpy).not.toHaveBeenCalled()

        unmount()
        expect(mainCtx.gl.deleteBuffer).toHaveBeenCalledTimes(1)
        expect(mainCtx.gl.deleteProgram).toHaveBeenCalledTimes(1)
        expect(mainCtx.loseContext).toHaveBeenCalledTimes(1)
    })

    it("pauses animation when active becomes false and resumes when active is true", () => {
        const probeCtx = createSpyWebGLContext()
        const mainCtx = createSpyWebGLContext()
        let callIndex = 0
        HTMLCanvasElement.prototype.getContext = vi.fn((id: string) => {
            if (id !== "webgl2") return null
            callIndex += 1
            return callIndex === 1 ? probeCtx.gl : mainCtx.gl
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const rafSpy = vi.fn().mockReturnValue(42)
        const cancelRafSpy = vi.fn()
        window.requestAnimationFrame = rafSpy
        window.cancelAnimationFrame = cancelRafSpy

        const { container, rerender, unmount } = render(<Dither active={true} />)
        const wrapper = container.firstElementChild as HTMLElement

        expect(wrapper).toHaveAttribute("data-dither-mode", "animated")
        expect(rafSpy).toHaveBeenCalledTimes(1)

        rerender(<Dither active={false} />)
        expect(wrapper).toHaveAttribute("data-dither-mode", "static")
        expect(cancelRafSpy).toHaveBeenCalledWith(42)
        // Context stays alive while scrolled offscreen so resuming avoids shader recompilation
        expect(mainCtx.loseContext).not.toHaveBeenCalled()

        unmount()
        expect(mainCtx.loseContext).toHaveBeenCalledTimes(1)
    })

    it("freezes on a single frame when prefers-reduced-motion is enabled", () => {
        window.matchMedia = vi.fn().mockImplementation((query: string) => ({
            matches: query === "(prefers-reduced-motion: reduce)",
            media: query,
            onchange: null,
            addEventListener: vi.fn(),
            removeEventListener: vi.fn(),
            addListener: vi.fn(),
            removeListener: vi.fn(),
            dispatchEvent: vi.fn(),
        }))

        const probeCtx = createSpyWebGLContext()
        const mainCtx = createSpyWebGLContext()
        let callIndex = 0
        HTMLCanvasElement.prototype.getContext = vi.fn((id: string) => {
            if (id !== "webgl2") return null
            callIndex += 1
            return callIndex === 1 ? probeCtx.gl : mainCtx.gl
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const rafSpy = vi.fn().mockReturnValue(1)
        window.requestAnimationFrame = rafSpy

        const { container } = render(<Dither />)
        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "static")
        expect(mainCtx.gl.drawArrays).toHaveBeenCalledTimes(1)
        expect(rafSpy).not.toHaveBeenCalled()
    })

    it("blits a static 2D snapshot and releases WebGL when hardware acceleration is disabled", () => {
        const probeCtx = createSpyWebGLContext()
        const snapshotCtx = createSpyWebGLContext()
        const drawImage = vi.fn()
        let softwareCallCount = 0

        HTMLCanvasElement.prototype.getContext = vi.fn((id: string, attrs?: WebGLContextAttributes) => {
            if (id === "2d") return { drawImage }
            if (attrs?.failIfMajorPerformanceCaveat) return null
            if (id === "webgl2") {
                softwareCallCount += 1
                return softwareCallCount === 1 ? probeCtx.gl : snapshotCtx.gl
            }
            return null
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const rafSpy = vi.fn().mockReturnValue(1)
        window.requestAnimationFrame = rafSpy

        const { container } = render(<Dither />)
        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "static")
        expect(snapshotCtx.gl.drawArrays).toHaveBeenCalledTimes(1)
        expect(drawImage).toHaveBeenCalledTimes(1)
        expect(snapshotCtx.loseContext).toHaveBeenCalledTimes(1)
        expect(rafSpy).not.toHaveBeenCalled()
    })

    it("renders CSS fallback when WebGL is unavailable", () => {
        HTMLCanvasElement.prototype.getContext = vi
            .fn()
            .mockReturnValue(null) as unknown as typeof HTMLCanvasElement.prototype.getContext

        const rafSpy = vi.fn()
        window.requestAnimationFrame = rafSpy

        const { container } = render(<Dither />)
        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "fallback")
        expect(container.querySelector('[data-dither-fallback="true"]')).toBeInTheDocument()
        expect(container.querySelector("canvas")).not.toBeInTheDocument()
        expect(rafSpy).not.toHaveBeenCalled()
    })

    it("shows CSS fallback on webglcontextlost and recovers on webglcontextrestored", () => {
        const probeCtx = createSpyWebGLContext()
        const firstCtx = createSpyWebGLContext()
        const restoredCtx = createSpyWebGLContext()
        let callIndex = 0

        HTMLCanvasElement.prototype.getContext = vi.fn((id: string) => {
            if (id !== "webgl2") return null
            callIndex += 1
            if (callIndex === 1) return probeCtx.gl
            if (callIndex === 2) return firstCtx.gl
            return restoredCtx.gl
        }) as unknown as typeof HTMLCanvasElement.prototype.getContext

        window.requestAnimationFrame = vi.fn().mockReturnValue(7)
        window.cancelAnimationFrame = vi.fn()

        const { container } = render(<Dither />)
        const canvas = container.querySelector("canvas") as HTMLCanvasElement
        expect(canvas).toBeInTheDocument()
        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "animated")

        const lostEvent = new Event("webglcontextlost", { cancelable: true })
        act(() => {
            canvas.dispatchEvent(lostEvent)
        })

        expect(lostEvent.defaultPrevented).toBe(true)
        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "fallback")
        expect(container.querySelector('[data-dither-fallback="true"]')).toBeInTheDocument()

        act(() => {
            canvas.dispatchEvent(new Event("webglcontextrestored"))
        })

        expect(container.firstElementChild).toHaveAttribute("data-dither-mode", "animated")
        expect(restoredCtx.gl.drawArrays).toHaveBeenCalledTimes(1)
    })
})
