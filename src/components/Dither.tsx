import { Canvas, useFrame, useThree } from "@react-three/fiber"
import { useEffect, useMemo, useRef, useState } from "react"
import * as THREE from "three"

const vertexShader = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`

const fragmentShader = `
precision highp float;
uniform vec2 resolution;
uniform float time;
uniform vec2 mousePos;
uniform vec3 waveColor;
varying vec2 vUv;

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

  vec2 mouse = mousePos / resolution;
  mouse.y = 1.0 - mouse.y;
  vec2 mousePoint = mouse - 0.5;
  mousePoint.x *= resolution.x / resolution.y;
  float influence = 1.0 - smoothstep(0.0, 0.52, distance(point, mousePoint));
  field -= influence * 0.22;

  float threshold = bayer8(floor(gl_FragCoord.xy / 2.35)) - 0.25;
  float quantized = floor(clamp(field + threshold * 0.28, 0.0, 1.0) * 3.0 + 0.5) / 3.0;
  vec3 color = mix(vec3(0.018, 0.014, 0.035), waveColor, quantized);
  gl_FragColor = vec4(color, 1.0);
}
`

interface DitherPlaneProps {
    waveColor?: [number, number, number]
    disableAnimation?: boolean
}

function DitherPlane({ waveColor = [0.48, 0.23, 0.93], disableAnimation = false }: DitherPlaneProps) {
    const materialRef = useRef<THREE.ShaderMaterial>(null)
    const targetMouse = useRef(new THREE.Vector2())
    const { viewport, size, gl } = useThree()

    const uniforms = useMemo(
        () => ({
            time: { value: 0 },
            resolution: { value: new THREE.Vector2(1, 1) },
            mousePos: { value: new THREE.Vector2(0, 0) },
            waveColor: { value: new THREE.Color() },
        }),
        [],
    )

    useEffect(() => {
        uniforms.waveColor.value.set(...waveColor)
    }, [waveColor, uniforms])

    useEffect(() => {
        const handlePointerMove = (event: PointerEvent) => {
            targetMouse.current.set(event.clientX, event.clientY)
        }
        window.addEventListener("pointermove", handlePointerMove, { passive: true })
        return () => window.removeEventListener("pointermove", handlePointerMove)
    }, [])

    useEffect(() => {
        const dpr = gl.getPixelRatio()
        uniforms.resolution.value.set(size.width * dpr, size.height * dpr)
        if (targetMouse.current.lengthSq() === 0) {
            targetMouse.current.set(size.width * 0.72, size.height * 0.4)
            uniforms.mousePos.value.copy(targetMouse.current)
        }
    }, [gl, size, uniforms])

    useFrame(({ clock }, delta) => {
        if (!materialRef.current) return
        if (!disableAnimation) {
            uniforms.time.value = clock.elapsedTime
        }
        uniforms.mousePos.value.lerp(targetMouse.current, Math.min(1, delta * 4))
    })

    return (
        <mesh scale={[viewport.width, viewport.height, 1]}>
            <planeGeometry args={[1, 1]} />
            <shaderMaterial
                ref={materialRef}
                fragmentShader={fragmentShader}
                uniforms={uniforms}
                vertexShader={vertexShader}
            />
        </mesh>
    )
}

export interface DitherProps {
    waveColor?: [number, number, number]
    className?: string
    disableAnimation?: boolean
}

export function Dither({ waveColor = [0.48, 0.23, 0.93], className = "", disableAnimation = false }: DitherProps) {
    const [isPageVisible, setIsPageVisible] = useState(() =>
        typeof document !== "undefined" ? !document.hidden : true,
    )

    useEffect(() => {
        const handleVisibilityChange = () => {
            setIsPageVisible(!document.hidden)
        }
        document.addEventListener("visibilitychange", handleVisibilityChange)
        return () => document.removeEventListener("visibilitychange", handleVisibilityChange)
    }, [])

    const shouldAnimate = !disableAnimation && isPageVisible

    return (
        <div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-0 opacity-80 ${className}`}>
            <Canvas
                camera={{ position: [0, 0, 1] }}
                dpr={[1, 1.5]}
                gl={{ antialias: false, powerPreference: "high-performance" }}
            >
                <DitherPlane waveColor={waveColor} disableAnimation={!shouldAnimate} />
            </Canvas>
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_72%_42%,transparent_0%,rgba(10,10,15,0.18)_32%,rgba(10,10,15,0.88)_82%)]" />
        </div>
    )
}

export default Dither
