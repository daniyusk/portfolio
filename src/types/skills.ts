import type { ComponentType, SVGProps } from "react"

export type SkillPillarId = "game-systems" | "web-fullstack" | "systems-foundations"

export type SecondarySkillGroupId = "languages" | "frameworks-data" | "engines-workspace"

export type IconComponent = ComponentType<
    SVGProps<SVGSVGElement> & {
        size?: number | string
        color?: string
        title?: string
    }
>

export interface SkillItem {
    id: string
    name: string
    Icon: IconComponent
}

export interface SkillPillar {
    id: SkillPillarId
    title: string
    skills: SkillItem[]
}

export interface SecondarySkillGroup {
    id: SecondarySkillGroupId
    title: string
    skills: SkillItem[]
}
