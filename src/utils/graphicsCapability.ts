export type GraphicsTier = "hardware" | "software" | "none"

const SOFTWARE_RENDERER_PATTERN = /swiftshader|llvmpipe|softpipe|microsoft basic render driver|software/i
const WEBGL_CONTEXT_IDS = ["webgl2", "webgl", "experimental-webgl"] as const

let cachedTier: GraphicsTier | null = null

interface WebGLProbeResult {
    available: boolean
    isKnownSoftwareRenderer: boolean
}

function isSoftwareRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
    try {
        const debugInfo = gl.getExtension?.("WEBGL_debug_renderer_info")
        if (!debugInfo) return false

        const renderer = gl.getParameter?.(debugInfo.UNMASKED_RENDERER_WEBGL)
        return typeof renderer === "string" && SOFTWARE_RENDERER_PATTERN.test(renderer)
    } catch {
        return false
    }
}

function releaseContext(gl: WebGLRenderingContext | WebGL2RenderingContext): void {
    try {
        gl.getExtension?.("WEBGL_lose_context")?.loseContext?.()
    } catch {
        // Ignore cleanup errors on mocked or already-lost contexts.
    }
}

function probeWebGL(attributes?: WebGLContextAttributes): WebGLProbeResult {
    if (typeof document === "undefined") {
        return { available: false, isKnownSoftwareRenderer: false }
    }

    const canvas = document.createElement("canvas")
    canvas.width = 1
    canvas.height = 1

    for (const contextId of WEBGL_CONTEXT_IDS) {
        try {
            const context = canvas.getContext(contextId, attributes) as
                | WebGLRenderingContext
                | WebGL2RenderingContext
                | null
            if (!context) continue

            const knownSoftware = isSoftwareRenderer(context)
            releaseContext(context)
            return { available: true, isKnownSoftwareRenderer: knownSoftware }
        } catch {
            // Try the next context identifier.
        }
    }

    return { available: false, isKnownSoftwareRenderer: false }
}

/**
 * Detects whether the current browser provides hardware-accelerated WebGL,
 * software-emulated WebGL (e.g. SwiftShader when hardware acceleration is off),
 * or no WebGL support at all.
 *
 * The probe runs once per session and immediately releases the probe context.
 */
export function getGraphicsTier(): GraphicsTier {
    if (cachedTier !== null) {
        return cachedTier
    }

    if (typeof document === "undefined") {
        return "none"
    }

    const hardwareProbe = probeWebGL({ failIfMajorPerformanceCaveat: true })
    if (hardwareProbe.available) {
        cachedTier = hardwareProbe.isKnownSoftwareRenderer ? "software" : "hardware"
        return cachedTier
    }

    const softwareProbe = probeWebGL()
    cachedTier = softwareProbe.available ? "software" : "none"
    return cachedTier
}

export function isHardwareAccelerated(): boolean {
    return getGraphicsTier() === "hardware"
}

/**
 * Clears the memoized graphics tier result. Intended for unit tests.
 */
export function resetGraphicsTierCache(): void {
    cachedTier = null
}
