import { useEffect, useRef, useState } from "react"
import { useDocumentVisibility } from "@/hooks/useDocumentVisibility"
import { useMediaPreferences } from "@/hooks/useMediaPreferences"
import { getGraphicsTier } from "@/utils/graphicsCapability"

const VERTEX_SHADER = `
attribute vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform vec2 mouseUv;
uniform vec3 waveColor;

vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.792842842 - 0.853734721 * r; }
vec2 fade(vec2 t) { return t * t * t * (t * (t * 6.0 - 15.0) + 10.0); }

float cnoise(vec2 p) {
  vec4 pi = floor(p.xyxy) + vec4(0.0, 0.0, 1.0, 1.0);
  vec4 pf = fract(p.xyxy) - vec4(0.0, 0.0, 1.0, 1.0);
  pi = mod289(pi);
  vec4 ix = pi.xzxz;
  vec4 iy = pi.yyww;
  vec4 fx = pf.xzxz;
  vec4 fy = pf.yyww;
  vec4 i = permute(permute(ix) + iy);
  vec4 gx = fract(i * (1.0 / 41.0)) * 2.0 - 1.0;
  vec4 gy = abs(gx) - 0.5;
  vec4 tx = floor(gx + 0.5);
  gx = gx - tx;
  vec2 g00 = vec2(gx.x, gy.x);
  vec2 g10 = vec2(gx.y, gy.y);
  vec2 g01 = vec2(gx.z, gy.z);
  vec2 g11 = vec2(gx.w, gy.w);
  vec4 norm = taylorInvSqrt(vec4(dot(g00,g00), dot(g01,g01), dot(g10,g10), dot(g11,g11)));
  g00 *= norm.x; g01 *= norm.y; g10 *= norm.z; g11 *= norm.w;
  float n00 = dot(g00, vec2(fx.x, fy.x));
  float n10 = dot(g10, vec2(fx.y, fy.y));
  float n01 = dot(g01, vec2(fx.z, fy.z));
  float n11 = dot(g11, vec2(fx.w, fy.w));
  vec2 faded = fade(pf.xy);
  return 2.3 * mix(mix(n00, n10, faded.x), mix(n01, n11, faded.x), faded.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amplitude = 1.0;
  for (int i = 0; i < 4; i++) {
    value += amplitude * abs(cnoise(p));
    p *= 2.65;
    amplitude *= 0.34;
  }
  return value;
}

float bayer2(vec2 a) {
  a = floor(a);
  vec2 b = mod(a, 2.0);
  return (2.0 * b.y + 3.0 * b.x - 4.0 * b.x * b.y) * 0.25;
}

float bayer8(vec2 position) {
  return bayer2(position) + bayer2(position * 0.5) * 0.25 + bayer2(position * 0.25) * 0.0625;
}

void main() {
  vec2 uv = gl_FragCoord.xy / resolution.xy;
  vec2 point = uv - 0.5;
  point.x *= resolution.x / resolution.y;
  vec2 drift = point + vec2(time * -0.035, time * -0.026);
  float field = fbm(point * 2.2 + fbm(drift * 2.4));

  vec2 mouse = vec2(mouseUv.x, 1.0 - mouseUv.y);
  vec2 mousePoint = mouse - 0.5;
  mousePoint.x *= resolution.x / resolution.y;
  float influence = 1.0 - smoothstep(0.0, 0.52, distance(point, mousePoint));
  field -= influence * 0.22;

  float threshold = bayer8(floor(gl_FragCoord.xy)) - 0.25;
  float quantized = floor(clamp(field + threshold * 0.28, 0.0, 1.0) * 3.0 + 0.5) / 3.0;
  vec3 color = mix(vec3(0.018, 0.014, 0.035), waveColor, quantized);
  gl_FragColor = vec4(color, 1.0);
}
`

const DITHER_CELL_CSS_PX = 2.25
const MAX_RENDER_WIDTH = 960
const MAX_RENDER_HEIGHT = 540
const DEFAULT_MOUSE_UV: [number, number] = [0.72, 0.4]
const FULLSCREEN_TRIANGLE = new Float32Array([-1, -1, 3, -1, -1, 3])
const WEBGL_CONTEXT_IDS = ["webgl2", "webgl", "experimental-webgl"] as const
const TARGET_FRAME_INTERVAL_MS = 1000 / 30
const SLOW_FRAME_THRESHOLD_MS = 65
const MAX_WATCHDOG_FRAME_GAP_MS = 500
const MAX_CONSECUTIVE_SLOW_FRAMES = 6
const WATCHDOG_WARMUP_DRAWS = 2

interface NativeDitherRenderer {
    resize: (width: number, height: number) => void
    render: (time: number, mouseX: number, mouseY: number, waveColor: [number, number, number]) => void
    dispose: () => void
}

function computeBufferDimensions(cssWidth: number, cssHeight: number): [number, number] {
    const safeW = Math.max(1, cssWidth)
    const safeH = Math.max(1, cssHeight)
    const rawW = Math.max(1, Math.round(safeW / DITHER_CELL_CSS_PX))
    const rawH = Math.max(1, Math.round(safeH / DITHER_CELL_CSS_PX))
    const scale = Math.min(1, MAX_RENDER_WIDTH / rawW, MAX_RENDER_HEIGHT / rawH)
    return [Math.max(1, Math.round(rawW * scale)), Math.max(1, Math.round(rawH * scale))]
}

function compileShader(
    gl: WebGLRenderingContext | WebGL2RenderingContext,
    type: number,
    source: string,
): WebGLShader | null {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        gl.deleteShader?.(shader)
        return null
    }
    return shader
}

function createNativeDitherRenderer(
    canvas: HTMLCanvasElement,
    preserveDrawingBuffer = false,
): NativeDitherRenderer | null {
    const attributes: WebGLContextAttributes = {
        alpha: false,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "high-performance",
        preserveDrawingBuffer,
    }

    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null
    for (const contextId of WEBGL_CONTEXT_IDS) {
        try {
            gl = canvas.getContext(contextId, attributes) as WebGLRenderingContext | WebGL2RenderingContext | null
            if (gl) break
        } catch {
            // Try next WebGL context id.
        }
    }
    if (!gl) return null

    const vertexShader = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fragmentShader = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    if (!vertexShader || !fragmentShader) {
        if (vertexShader) gl.deleteShader?.(vertexShader)
        if (fragmentShader) gl.deleteShader?.(fragmentShader)
        return null
    }

    const program = gl.createProgram()
    if (!program) {
        gl.deleteShader?.(vertexShader)
        gl.deleteShader?.(fragmentShader)
        return null
    }

    gl.attachShader(program, vertexShader)
    gl.attachShader(program, fragmentShader)
    gl.linkProgram(program)
    gl.deleteShader?.(vertexShader)
    gl.deleteShader?.(fragmentShader)

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        gl.deleteProgram?.(program)
        return null
    }

    const positionBuffer = gl.createBuffer()
    if (!positionBuffer) {
        gl.deleteProgram?.(program)
        return null
    }

    gl.bindBuffer(gl.ARRAY_BUFFER, positionBuffer)
    gl.bufferData(gl.ARRAY_BUFFER, FULLSCREEN_TRIANGLE, gl.STATIC_DRAW)

    const positionLocation = gl.getAttribLocation(program, "aPosition")
    const resolutionLocation = gl.getUniformLocation(program, "resolution")
    const timeLocation = gl.getUniformLocation(program, "time")
    const mouseUvLocation = gl.getUniformLocation(program, "mouseUv")
    const waveColorLocation = gl.getUniformLocation(program, "waveColor")

    gl.useProgram(program)
    if (positionLocation >= 0) {
        gl.enableVertexAttribArray?.(positionLocation)
        gl.vertexAttribPointer?.(positionLocation, 2, gl.FLOAT, false, 0, 0)
    }

    let bufferWidth = 1
    let bufferHeight = 1

    const resize = (cssWidth: number, cssHeight: number) => {
        const [nextW, nextH] = computeBufferDimensions(cssWidth, cssHeight)
        if (canvas.width !== nextW || canvas.height !== nextH) {
            canvas.width = nextW
            canvas.height = nextH
        }
        bufferWidth = nextW
        bufferHeight = nextH
        gl.viewport(0, 0, nextW, nextH)
    }

    const render = (time: number, mouseX: number, mouseY: number, waveColor: [number, number, number]) => {
        gl.useProgram(program)
        gl.uniform2f?.(resolutionLocation, bufferWidth, bufferHeight)
        gl.uniform1f?.(timeLocation, time)
        gl.uniform2f?.(mouseUvLocation, mouseX, mouseY)
        gl.uniform3f?.(waveColorLocation, waveColor[0], waveColor[1], waveColor[2])
        gl.drawArrays?.(gl.TRIANGLES, 0, 3)
    }

    const dispose = () => {
        gl.deleteBuffer?.(positionBuffer)
        gl.deleteProgram?.(program)
        gl.getExtension?.("WEBGL_lose_context")?.loseContext?.()
    }

    return { resize, render, dispose }
}

/**
 * In software-rendered browsers (hardware acceleration disabled), renders a single
 * crisp dither frame via a short-lived WebGL context, copies it to a 2D bitmap canvas,
 * and immediately releases the WebGL context so idle CPU usage stays at zero.
 */
function renderSoftwareSnapshotTo2D(
    targetCanvas: HTMLCanvasElement,
    cssWidth: number,
    cssHeight: number,
    waveColor: [number, number, number],
): boolean {
    const ctx2d = targetCanvas.getContext("2d")
    if (!ctx2d) return false

    const offscreen = document.createElement("canvas")
    const tempRenderer = createNativeDitherRenderer(offscreen, true)
    if (!tempRenderer) return false

    try {
        tempRenderer.resize(cssWidth, cssHeight)
        tempRenderer.render(0, DEFAULT_MOUSE_UV[0], DEFAULT_MOUSE_UV[1], waveColor)
        if (targetCanvas.width !== offscreen.width || targetCanvas.height !== offscreen.height) {
            targetCanvas.width = offscreen.width
            targetCanvas.height = offscreen.height
        }
        ctx2d.drawImage(offscreen, 0, 0)
        return true
    } catch {
        return false
    } finally {
        tempRenderer.dispose()
    }
}

export interface DitherProps {
    waveColor?: [number, number, number]
    className?: string
    disableAnimation?: boolean
    active?: boolean
}

export function Dither({
    waveColor = [0.48, 0.23, 0.93],
    className = "",
    disableAnimation = false,
    active = true,
}: DitherProps) {
    const containerRef = useRef<HTMLDivElement>(null)
    const canvasRef = useRef<HTMLCanvasElement>(null)
    const rendererRef = useRef<NativeDitherRenderer | null>(null)
    const waveColorRef = useRef<[number, number, number]>(waveColor)
    const elapsedSecRef = useRef(0)
    const targetMouseRef = useRef({ x: DEFAULT_MOUSE_UV[0], y: DEFAULT_MOUSE_UV[1] })
    const currentMouseRef = useRef({ x: DEFAULT_MOUSE_UV[0], y: DEFAULT_MOUSE_UV[1] })
    const [waveR, waveG, waveB] = waveColor
    const waveColorKey = `${waveR},${waveG},${waveB}`
    const waveColorKeyRef = useRef(waveColorKey)
    const lastRenderedWaveKeyRef = useRef<string | null>(null)
    const contextLostRef = useRef(false)
    const softwareBlitActiveRef = useRef(false)

    waveColorRef.current = waveColor
    waveColorKeyRef.current = waveColorKey

    const [graphicsTier] = useState(() => getGraphicsTier())
    const isPageVisible = useDocumentVisibility()
    const { prefersReducedMotion, canHoverFinePointer } = useMediaPreferences()
    const [useFallback, setUseFallback] = useState(() => graphicsTier === "none")
    const [isFrozenByWatchdog, setIsFrozenByWatchdog] = useState(false)

    const isSoftwareTier = graphicsTier === "software"
    const isStaticMode = disableAnimation || prefersReducedMotion || isSoftwareTier || isFrozenByWatchdog
    const shouldAnimate = !isStaticMode && active && isPageVisible && !useFallback && graphicsTier === "hardware"

    useEffect(() => {
        if (graphicsTier === "none") {
            setUseFallback(true)
            return
        }

        const container = containerRef.current
        const canvas = canvasRef.current
        if (!container || !canvas) return

        const getContainerSize = () => {
            const rect = container.getBoundingClientRect()
            return {
                width: rect.width || window.innerWidth || 1280,
                height: rect.height || window.innerHeight || 720,
            }
        }

        const syncSizeAndDraw = () => {
            const { width, height } = getContainerSize()

            if (softwareBlitActiveRef.current) {
                const ok = renderSoftwareSnapshotTo2D(canvas, width, height, waveColorRef.current)
                if (ok) {
                    lastRenderedWaveKeyRef.current = waveColorKeyRef.current
                } else {
                    setUseFallback(true)
                }
                return
            }

            const activeRenderer = rendererRef.current
            if (!activeRenderer || contextLostRef.current) return
            activeRenderer.resize(width, height)
            activeRenderer.render(
                elapsedSecRef.current,
                currentMouseRef.current.x,
                currentMouseRef.current.y,
                waveColorRef.current,
            )
            lastRenderedWaveKeyRef.current = waveColorKeyRef.current
        }

        const initRenderer = () => {
            rendererRef.current?.dispose()
            rendererRef.current = null
            softwareBlitActiveRef.current = false

            if (isSoftwareTier) {
                const { width, height } = getContainerSize()
                if (renderSoftwareSnapshotTo2D(canvas, width, height, waveColorRef.current)) {
                    softwareBlitActiveRef.current = true
                    lastRenderedWaveKeyRef.current = waveColorKeyRef.current
                    contextLostRef.current = false
                    setUseFallback(false)
                    return
                }
            }

            const nextRenderer = createNativeDitherRenderer(canvas, isStaticMode)
            rendererRef.current = nextRenderer
            if (!nextRenderer) {
                setUseFallback(true)
                return
            }
            contextLostRef.current = false
            setUseFallback(false)
            syncSizeAndDraw()
        }

        initRenderer()

        const resizeObserver = new ResizeObserver(syncSizeAndDraw)
        resizeObserver.observe(container)

        const handleContextLost = (event: Event) => {
            event.preventDefault()
            contextLostRef.current = true
            setUseFallback(true)
        }

        const handleContextRestored = () => {
            initRenderer()
        }

        canvas.addEventListener("webglcontextlost", handleContextLost)
        canvas.addEventListener("webglcontextrestored", handleContextRestored)

        return () => {
            resizeObserver.disconnect()
            canvas.removeEventListener("webglcontextlost", handleContextLost)
            canvas.removeEventListener("webglcontextrestored", handleContextRestored)
            rendererRef.current?.dispose()
            rendererRef.current = null
            softwareBlitActiveRef.current = false
        }
    }, [graphicsTier, isSoftwareTier, isStaticMode])

    useEffect(() => {
        if (useFallback || lastRenderedWaveKeyRef.current === waveColorKey) return

        if (softwareBlitActiveRef.current) {
            const container = containerRef.current
            const canvas = canvasRef.current
            if (!container || !canvas) return
            const rect = container.getBoundingClientRect()
            if (
                renderSoftwareSnapshotTo2D(
                    canvas,
                    rect.width || window.innerWidth || 1280,
                    rect.height || window.innerHeight || 720,
                    waveColorRef.current,
                )
            ) {
                lastRenderedWaveKeyRef.current = waveColorKey
            }
            return
        }

        const activeRenderer = rendererRef.current
        if (!activeRenderer || contextLostRef.current) return
        activeRenderer.render(
            elapsedSecRef.current,
            currentMouseRef.current.x,
            currentMouseRef.current.y,
            waveColorRef.current,
        )
        lastRenderedWaveKeyRef.current = waveColorKey
    }, [waveColorKey, useFallback])

    useEffect(() => {
        if (!shouldAnimate) return

        const handlePointerMove = (event: PointerEvent) => {
            const width = window.innerWidth || 1
            const height = window.innerHeight || 1
            targetMouseRef.current.x = Math.min(1, Math.max(0, event.clientX / width))
            targetMouseRef.current.y = Math.min(1, Math.max(0, event.clientY / height))
        }

        if (canHoverFinePointer) {
            window.addEventListener("pointermove", handlePointerMove, { passive: true })
        }

        let rafId: number | null = null
        let lastDrawTime = performance.now()
        let lastRafTime = lastDrawTime
        let drawCount = 0
        let consecutiveSlowFrames = 0

        const tick = (now: number) => {
            const activeRenderer = rendererRef.current
            if (!activeRenderer || contextLostRef.current) {
                rafId = null
                return
            }

            const rafGap = now - lastRafTime
            lastRafTime = now

            const elapsedSinceDraw = now - lastDrawTime
            if (elapsedSinceDraw >= TARGET_FRAME_INTERVAL_MS) {
                const delta = Math.min(elapsedSinceDraw / 1000, 0.1)
                lastDrawTime = now
                elapsedSecRef.current += delta

                const lerpFactor = Math.min(1, delta * 4)
                currentMouseRef.current.x += (targetMouseRef.current.x - currentMouseRef.current.x) * lerpFactor
                currentMouseRef.current.y += (targetMouseRef.current.y - currentMouseRef.current.y) * lerpFactor

                const renderStart = performance.now()
                activeRenderer.render(
                    elapsedSecRef.current,
                    currentMouseRef.current.x,
                    currentMouseRef.current.y,
                    waveColorRef.current,
                )
                const renderDuration = performance.now() - renderStart
                drawCount += 1

                if (drawCount > WATCHDOG_WARMUP_DRAWS) {
                    const isSlow =
                        renderDuration > SLOW_FRAME_THRESHOLD_MS ||
                        (rafGap > SLOW_FRAME_THRESHOLD_MS && rafGap < MAX_WATCHDOG_FRAME_GAP_MS)
                    if (isSlow) {
                        consecutiveSlowFrames += 1
                        if (consecutiveSlowFrames >= MAX_CONSECUTIVE_SLOW_FRAMES) {
                            setIsFrozenByWatchdog(true)
                            rafId = null
                            return
                        }
                    } else {
                        consecutiveSlowFrames = 0
                    }
                }
            }

            rafId = requestAnimationFrame(tick)
        }

        rafId = requestAnimationFrame(tick)

        return () => {
            if (canHoverFinePointer) {
                window.removeEventListener("pointermove", handlePointerMove)
            }
            if (rafId !== null) cancelAnimationFrame(rafId)
        }
    }, [shouldAnimate, canHoverFinePointer])

    const [r, g, b] = waveColor
    const fallbackRgb = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`
    const renderMode = useFallback ? "fallback" : shouldAnimate ? "animated" : "static"

    return (
        <div
            ref={containerRef}
            aria-hidden="true"
            data-dither-mode={renderMode}
            className={`pointer-events-none fixed inset-0 z-0 opacity-80 ${className}`}
        >
            {useFallback && (
                <div
                    data-dither-fallback="true"
                    className="absolute inset-0 h-full w-full"
                    style={{
                        background: `radial-gradient(ellipse 72% 62% at 72% 40%, rgba(${fallbackRgb}, 0.34) 0%, rgba(${fallbackRgb}, 0.12) 44%, rgb(5, 4, 9) 88%)`,
                    }}
                />
            )}
            {graphicsTier !== "none" && (
                <canvas
                    ref={canvasRef}
                    className={useFallback ? "hidden" : "block h-full w-full [image-rendering:pixelated]"}
                />
            )}
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_42%,transparent_0%,rgba(10,10,15,0.18)_32%,rgba(10,10,15,0.88)_82%)]" />
        </div>
    )
}

export default Dither
