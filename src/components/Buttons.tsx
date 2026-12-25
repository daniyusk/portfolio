import type { CSSProperties, MouseEventHandler, ReactNode, RefObject } from "react"
import { useEffect, useMemo, useRef } from "react"
import { useMediaPreferences } from "@/hooks/useMediaPreferences"
import { colors } from "@/styles/tokens"
import { cn } from "@/styles/utils"
import { registerSpecularTarget, type SpecularRegistration } from "@/utils/specularTracker"

export type ButtonSize = "sm" | "md" | "lg"

export interface SpecularButtonProps {
    children?: ReactNode
    size?: ButtonSize
    radius?: number
    tint?: string
    tintOpacity?: number
    blur?: number
    textColor?: string
    lineColor?: string
    baseColor?: string
    intensity?: number
    shineSize?: number
    shineFade?: number
    thickness?: number
    speed?: number
    followMouse?: boolean
    proximity?: number
    autoAnimate?: boolean
    disabled?: boolean
    onClick?: MouseEventHandler<HTMLButtonElement>
    className?: string
    type?: "button" | "submit" | "reset"
}

export interface ButtonLinkProps {
    children?: ReactNode
    href: string
    variant?: "primary" | "secondary"
    className?: string
    radius?: number
    lineColor?: string
    baseColor?: string
    intensity?: number
    shineSize?: number
    shineFade?: number
    thickness?: number
    speed?: number
    followMouse?: boolean
    proximity?: number
    autoAnimate?: boolean
    target?: string
    rel?: string
}

interface SpecularEffectConfig {
    intensity: number
    speed: number
    followMouse: boolean
    proximity: number
    autoAnimate: boolean
}

const SIZES: Record<ButtonSize, string> = {
    sm: "text-[0.85rem] px-[22px] py-[10px]",
    md: "text-[1rem] px-[30px] py-[14px]",
    lg: "text-[1.15rem] px-10 py-[18px]",
}

function buildSpecularGradient(lineColor: string, shineSize: number, shineFade: number): string {
    const coreHalf = Math.max(0, Math.min(40, shineSize * 0.5))
    const outerHalf = Math.max(coreHalf + 1, Math.min(88, coreHalf + shineFade))
    const s1Start = (90 - outerHalf).toFixed(2)
    const s1CoreA = (90 - coreHalf).toFixed(2)
    const s1CoreB = (90 + coreHalf).toFixed(2)
    const s1End = (90 + outerHalf).toFixed(2)
    const s2Start = (270 - outerHalf).toFixed(2)
    const s2CoreA = (270 - coreHalf).toFixed(2)
    const s2CoreB = (270 + coreHalf).toFixed(2)
    const s2End = (270 + outerHalf).toFixed(2)

    return `conic-gradient(from 0deg, transparent ${s1Start}deg, ${lineColor} ${s1CoreA}deg, ${lineColor} ${s1CoreB}deg, transparent ${s1End}deg, transparent ${s2Start}deg, ${lineColor} ${s2CoreA}deg, ${lineColor} ${s2CoreB}deg, transparent ${s2End}deg)`
}

function useSpecularEffect(
    targetRef: RefObject<HTMLElement | null>,
    fxRef: RefObject<HTMLSpanElement | null>,
    beamRef: RefObject<HTMLSpanElement | null>,
    config: SpecularEffectConfig,
) {
    const { prefersReducedMotion, canHoverFinePointer } = useMediaPreferences()
    const enabled = !prefersReducedMotion && (config.autoAnimate || (config.followMouse && canHoverFinePointer))
    const registrationRef = useRef<SpecularRegistration | null>(null)
    const latestConfigRef = useRef({ ...config, enabled })
    latestConfigRef.current = { ...config, enabled }

    useEffect(() => {
        const target = targetRef.current
        const fx = fxRef.current
        const beam = beamRef.current
        if (!target || !fx || !beam) return

        const registration = registerSpecularTarget(target, fx, beam, latestConfigRef.current)
        registrationRef.current = registration

        return () => {
            registration.unregister()
            registrationRef.current = null
        }
    }, [targetRef, fxRef, beamRef])

    useEffect(() => {
        registrationRef.current?.update({
            intensity: config.intensity,
            speed: config.speed,
            followMouse: config.followMouse,
            proximity: config.proximity,
            autoAnimate: config.autoAnimate,
            enabled,
        })
    }, [config.intensity, config.speed, config.followMouse, config.proximity, config.autoAnimate, enabled])
}

interface SpecularRimOverlayProps {
    fxRef: RefObject<HTMLSpanElement | null>
    beamRef: RefObject<HTMLSpanElement | null>
    radius: number
    thickness: number
    baseColor: string
    lineColor: string
    shineSize: number
    shineFade: number
}

function SpecularRimOverlay({
    fxRef,
    beamRef,
    radius,
    thickness,
    baseColor,
    lineColor,
    shineSize,
    shineFade,
}: SpecularRimOverlayProps) {
    const beamBackground = useMemo(
        () => buildSpecularGradient(lineColor, shineSize, shineFade),
        [lineColor, shineSize, shineFade],
    )
    const rimWidth = Math.max(1, thickness)

    return (
        <>
            <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-[1]"
                style={{
                    borderRadius: `${radius}px`,
                    boxShadow: `inset 0 0 0 1px color-mix(in srgb, ${baseColor} 45%, transparent)`,
                }}
            />
            <span
                ref={fxRef}
                aria-hidden="true"
                data-specular-rim="true"
                className="specular-rim-mask pointer-events-none absolute inset-0 z-10 overflow-hidden"
                style={{
                    borderRadius: `${radius}px`,
                    padding: `${rimWidth}px`,
                    opacity: 0,
                }}
            >
                <span
                    ref={beamRef}
                    className="absolute top-1/2 left-1/2 aspect-square w-[max(220%,260px)]"
                    style={{
                        background: beamBackground,
                        transform: "translate(-50%, -50%) rotate(-47.51deg)",
                    }}
                />
            </span>
        </>
    )
}

export function SpecularButton({
    children = "Get Started",
    size = "lg",
    radius = 18,
    tint = "#ffffff",
    tintOpacity = 0,
    blur = 0,
    textColor = "#f5f5f5",
    lineColor = "#ffffff",
    baseColor = "#525252",
    intensity = 1,
    shineSize = 10,
    shineFade = 40,
    thickness = 1,
    speed = 0.35,
    followMouse = true,
    proximity = 250,
    autoAnimate = false,
    disabled = false,
    onClick,
    className = "",
    type = "button",
}: SpecularButtonProps) {
    const btnRef = useRef<HTMLButtonElement>(null)
    const fxRef = useRef<HTMLSpanElement>(null)
    const beamRef = useRef<HTMLSpanElement>(null)

    useSpecularEffect(btnRef, fxRef, beamRef, {
        intensity,
        speed,
        followMouse,
        proximity,
        autoAnimate,
    })

    return (
        <button
            ref={btnRef}
            type={type}
            disabled={disabled}
            onClick={onClick}
            className={cn(
                "relative m-0 inline-flex cursor-pointer items-center justify-center border-none font-medium leading-none tracking-[0.01em] outline-none transition-transform duration-150 active:scale-[0.97] disabled:cursor-default disabled:opacity-55 disabled:active:scale-100 [color:var(--sb-text-color)] [border-radius:var(--sb-radius)] [background:color-mix(in_srgb,var(--sb-tint)_calc(var(--sb-tint-opacity)*100%),transparent)] shadow-[inset_0_1px_0_rgba(255,255,255,0.04),0_8px_24px_rgba(0,0,0,0.25)] focus-visible:outline-2 focus-visible:outline-offset-[3px]",
                blur > 0 && "[backdrop-filter:blur(var(--sb-blur))]",
                SIZES[size] || SIZES.md,
                className,
            )}
            style={
                {
                    "--sb-radius": `${radius}px`,
                    "--sb-tint": tint,
                    "--sb-tint-opacity": tintOpacity,
                    ...(blur > 0 ? { "--sb-blur": `${blur}px` } : {}),
                    "--sb-text-color": textColor,
                } as CSSProperties
            }
        >
            <SpecularRimOverlay
                fxRef={fxRef}
                beamRef={beamRef}
                radius={radius}
                thickness={thickness}
                baseColor={baseColor}
                lineColor={lineColor}
                shineSize={shineSize}
                shineFade={shineFade}
            />
            <span className="relative z-20">{children}</span>
        </button>
    )
}

export function ButtonLink({
    children,
    className,
    href,
    variant = "primary",
    radius = 14,
    lineColor,
    baseColor,
    intensity = 1,
    shineSize = 10,
    shineFade = 40,
    thickness = 1.2,
    speed = 0.35,
    followMouse = true,
    proximity = 250,
    autoAnimate = false,
    target,
    rel,
}: ButtonLinkProps) {
    const anchorRef = useRef<HTMLAnchorElement>(null)
    const fxRef = useRef<HTMLSpanElement>(null)
    const beamRef = useRef<HTMLSpanElement>(null)

    const resolvedLineColor = lineColor ?? (variant === "primary" ? colors.white : colors.violet[300])
    const resolvedBaseColor = baseColor ?? (variant === "primary" ? colors.violet[600] : colors.violet[500])

    useSpecularEffect(anchorRef, fxRef, beamRef, {
        intensity,
        speed,
        followMouse,
        proximity,
        autoAnimate,
    })

    return (
        <a
            ref={anchorRef}
            className={cn(
                "group relative isolate inline-flex min-h-12 items-center justify-center gap-3 overflow-visible rounded-[14px] px-5 py-3 font-semibold leading-none tracking-tight text-white outline-none transition-[background-color,color,transform] duration-200 active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300",
                variant === "primary"
                    ? "bg-violet-600/90 shadow-[0_18px_45px_rgba(91,33,182,0.34),inset_0_1px_0_rgba(255,255,255,0.18)] hover:bg-violet-500/90"
                    : "bg-zinc-950/72 text-violet-100 shadow-[0_18px_45px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.08)] hover:bg-violet-950/65",
                className,
            )}
            href={href}
            rel={rel}
            target={target}
            style={
                {
                    "--button-glow": variant === "primary" ? colors.violet[400] : colors.violet[600],
                } as CSSProperties
            }
        >
            <SpecularRimOverlay
                fxRef={fxRef}
                beamRef={beamRef}
                radius={radius}
                thickness={thickness}
                baseColor={resolvedBaseColor}
                lineColor={resolvedLineColor}
                shineSize={shineSize}
                shineFade={shineFade}
            />
            <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-px -z-10 rounded-[13px] bg-gradient-to-b from-white/10 to-transparent opacity-80"
            />
            <span className="relative z-20 contents">{children}</span>
        </a>
    )
}

export default SpecularButton
