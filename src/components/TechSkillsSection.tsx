import { ChevronDown } from "lucide-react"
import { useState } from "react"
import { secondarySkillCount, secondarySkillGroups, skillPillars } from "@/data/skills"
import { useScrollReveal } from "@/hooks/useScrollReveal"
import type { SkillPillar } from "@/types/skills"

interface SkillPillarColumnProps {
    pillar: SkillPillar
}

function SkillPillarColumn({ pillar }: SkillPillarColumnProps) {
    return (
        <article
            data-skills-reveal
            className="min-w-0 py-8 first:pt-0 last:pb-0 lg:px-8 lg:py-2 lg:first:pt-2 lg:first:pl-0 lg:last:pb-2 lg:last:pr-0"
        >
            <h3 className="font-jetbrains text-xs font-medium tracking-[0.1em] text-violet-300 uppercase">
                {pillar.title}
            </h3>

            <ul aria-label={pillar.title} className="mt-4 flex flex-col gap-3">
                {pillar.skills.map((skill) => (
                    <li key={skill.id} className="flex min-w-0 items-center gap-3">
                        <skill.Icon
                            size={16}
                            color="currentColor"
                            title=""
                            aria-hidden="true"
                            focusable="false"
                            className="shrink-0 text-zinc-400"
                        />
                        <span className="truncate text-[0.95rem] font-medium leading-snug text-zinc-100">
                            {skill.name}
                        </span>
                    </li>
                ))}
            </ul>
        </article>
    )
}

export function TechSkillsSection() {
    const [isExpanded, setIsExpanded] = useState(false)

    const containerRef = useScrollReveal<HTMLDivElement>({
        selector: "[data-skills-reveal]",
        y: 24,
        scale: 0.99,
        duration: 0.75,
        stagger: 0.08,
        threshold: 0.1,
    })

    return (
        <section
            id="skills"
            aria-labelledby="skills-heading"
            className="relative z-20 w-full bg-background px-5 py-24 sm:px-8 sm:py-32 lg:px-12 [contain:layout_style]"
        >
            <div ref={containerRef} className="mx-auto max-w-7xl">
                <header data-skills-reveal className="mb-10 border-b border-white/10 pb-8 sm:mb-12">
                    <div className="max-w-2xl">
                        <h2
                            id="skills-heading"
                            className="text-3xl font-extrabold tracking-[-0.025em] text-white sm:text-4xl lg:text-5xl"
                        >
                            Technologies &amp; Skills
                        </h2>
                        <p className="mt-4 max-w-xl text-sm leading-relaxed text-zinc-300 sm:text-base">
                            The main languages, frameworks, and tools I work with.
                        </p>
                    </div>
                </header>

                <div className="grid grid-cols-1 divide-y divide-white/10 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                    {skillPillars.map((pillar) => (
                        <SkillPillarColumn key={pillar.id} pillar={pillar} />
                    ))}
                </div>

                <div data-skills-reveal className="mt-10 sm:mt-12">
                    <button
                        type="button"
                        aria-expanded={isExpanded}
                        aria-controls="secondary-skills-panel"
                        onClick={() => setIsExpanded((prev) => !prev)}
                        className="group inline-flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-left text-sm font-semibold text-zinc-200 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-violet-300"
                    >
                        <span>Also worked with</span>
                        <span className="font-jetbrains text-xs font-medium text-violet-300">
                            {secondarySkillCount} tools
                        </span>
                        <ChevronDown
                            aria-hidden="true"
                            className={`h-4 w-4 text-zinc-400 transition-transform duration-200 group-hover:text-violet-300 ${
                                isExpanded ? "rotate-180" : ""
                            }`}
                        />
                    </button>

                    {isExpanded && (
                        <div
                            id="secondary-skills-panel"
                            className="mt-5 grid grid-cols-1 gap-8 md:grid-cols-3 lg:gap-10"
                        >
                            {secondarySkillGroups.map((group) => (
                                <div key={group.id} className="min-w-0">
                                    <h3 className="font-jetbrains text-xs font-medium tracking-[0.08em] text-zinc-400 uppercase">
                                        {group.title}
                                    </h3>
                                    <ul aria-label={group.title} className="mt-4 flex flex-wrap gap-x-5 gap-y-2.5">
                                        {group.skills.map((skill) => (
                                            <li
                                                key={skill.id}
                                                className="inline-flex items-center gap-2 text-sm text-zinc-300"
                                            >
                                                <skill.Icon
                                                    size={15}
                                                    color="currentColor"
                                                    title=""
                                                    aria-hidden="true"
                                                    focusable="false"
                                                    className="shrink-0 text-zinc-400"
                                                />
                                                <span>{skill.name}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </section>
    )
}
