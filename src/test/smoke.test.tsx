import { fireEvent, render, screen, within } from "@testing-library/react"
import { MemoryRouter } from "react-router-dom"
import { describe, expect, it, vi } from "vitest"
import { ButtonLink } from "@/components/Buttons"
import { ProfileTilt } from "@/components/ProfileTilt"
import { Home } from "@/pages/Home"

// Mock Dither to avoid WebGL complex rendering in unit tests
vi.mock("@/components/Dither", () => ({
    Dither: () => <div data-testid="dither-mock" />,
}))

describe("Smoke Tests - Core Components", () => {
    it("renders Home page with title and navigation buttons", () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>,
        )

        expect(screen.getByRole("heading", { name: /daniyusk/i })).toBeInTheDocument()
        expect(screen.getByRole("link", { name: /view projects/i })).toHaveAttribute("href", "#projects")
        expect(screen.getByRole("link", { name: /contact me/i })).toHaveAttribute("href", "#contact")
    })

    it("renders ButtonLink component correctly", () => {
        render(
            <ButtonLink href="https://example.com" variant="primary">
                Click here
            </ButtonLink>,
        )

        const link = screen.getByRole("link", { name: /click here/i })
        expect(link).toBeInTheDocument()
        expect(link).toHaveAttribute("href", "https://example.com")
    })

    it("renders ProfileTilt with accessible GitHub link", () => {
        render(<ProfileTilt />)

        const githubLink = screen.getByRole("link", { name: /daniyusk.*github/i })
        expect(githubLink).toBeInTheDocument()
        expect(githubLink).toHaveAttribute("href", "https://github.com/daniyusk")
        expect(githubLink).toHaveAttribute("target", "_blank")
    })

    it("renders ContactSection with pixel art links and heading", () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>,
        )

        expect(screen.getByRole("heading", { name: /let's build something together/i })).toBeInTheDocument()
        expect(screen.getByRole("link", { name: /linkedin/i })).toHaveAttribute(
            "href",
            "https://www.linkedin.com/in/daniel-senzaki-132905407/",
        )
        expect(
            screen.getAllByRole("link", { name: /github/i })[1] ?? screen.getByRole("link", { name: /github/i }),
        ).toHaveAttribute("href", "https://github.com/daniyusk")
        expect(screen.getByRole("link", { name: /discord/i })).toHaveAttribute(
            "href",
            "https://discord.com/users/670030102490382346",
        )
        expect(screen.getByRole("link", { name: /email/i })).toHaveAttribute("href", "mailto:daniyusk.dev@gmail.com")
        expect(screen.getByText(/© 2026 daniel senzaki · daniyusk/i)).toBeInTheDocument()
    })

    it("renders AboutSection with education and olympiad awards", () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>,
        )

        const aboutHeading = screen.getByRole("heading", { name: /^daniel senzaki$/i })
        expect(aboutHeading).toBeInTheDocument()
        const aboutSection = aboutHeading.closest("section") as HTMLElement
        const about = within(aboutSection)

        expect(about.getAllByText(/cotuca \(unicamp\)/i).length).toBeGreaterThan(0)
        expect(about.getByText(/former student · 2025–2026/i)).toBeInTheDocument()
        expect(about.getByText(/bronze · 17th and 19th editions/i)).toBeInTheDocument()
        expect(about.getByText(/honorable mention · 18th edition/i)).toBeInTheDocument()
        expect(about.getByText(/state silver medal · 2024/i)).toBeInTheDocument()
        expect(about.queryByText(/project: far/i)).not.toBeInTheDocument()
        expect(about.queryByText(/steal a garden/i)).not.toBeInTheDocument()

        const proofLinks = about.getAllByRole("link", {
            name: /official results.*opens in a new tab/i,
        })
        expect(proofLinks).toHaveLength(4)
        for (const link of proofLinks) {
            expect(link).toHaveAttribute("target", "_blank")
            expect(link).toHaveAttribute("rel", "noreferrer")
        }
    })

    it("renders TechSkillsSection with 3 core groups and expandable secondary tools", () => {
        render(
            <MemoryRouter>
                <Home />
            </MemoryRouter>,
        )

        const heading = screen.getByRole("heading", { name: /technologies & skills/i })
        expect(heading).toBeInTheDocument()
        const skillsSection = heading.closest("section") as HTMLElement
        const skills = within(skillsSection)

        expect(skills.getByRole("heading", { name: "Game Systems" })).toBeInTheDocument()
        expect(skills.getByRole("heading", { name: "Web & Full-Stack" })).toBeInTheDocument()
        expect(skills.getByRole("heading", { name: "Systems & Tooling" })).toBeInTheDocument()

        // Core stack items visible by default (including Luau)
        expect(skills.getByText("Luau")).toBeInTheDocument()
        expect(skills.getByText("Roblox Studio")).toBeInTheDocument()
        expect(skills.getByText("TypeScript")).toBeInTheDocument()
        expect(skills.getByText("React")).toBeInTheDocument()
        expect(skills.getByText("PostgreSQL")).toBeInTheDocument()
        expect(skills.getByText("Godot")).toBeInTheDocument()
        expect(skills.getByText("Docker")).toBeInTheDocument()

        // Secondary tools stay collapsed until requested
        const toggleButton = skills.getByRole("button", { name: /also worked with/i })
        expect(toggleButton).toHaveAttribute("aria-expanded", "false")
        expect(skills.queryByText("Obsidian")).not.toBeInTheDocument()

        fireEvent.click(toggleButton)
        expect(toggleButton).toHaveAttribute("aria-expanded", "true")
        expect(skills.getByText("Obsidian")).toBeInTheDocument()
        expect(skills.getByText("HaxeFlixel")).toBeInTheDocument()
        expect(skills.getByText("IntelliJ IDEA")).toBeInTheDocument()
    })
})
