import { lazy, Suspense } from "react"
import { createBrowserRouter, Outlet } from "react-router-dom"
import { ScrollToTop } from "@/components/ScrollToTop"
import { Home } from "@/pages/Home"

const Projects = lazy(() => import("@/pages/Projects").then((module) => ({ default: module.Projects })))

function RootLayout() {
    return (
        <>
            <ScrollToTop />
            <Outlet />
        </>
    )
}

export const router = createBrowserRouter([
    {
        element: <RootLayout />,
        children: [
            {
                path: "/",
                element: <Home />,
            },
            {
                path: "/projects",
                element: (
                    <Suspense fallback={null}>
                        <Projects />
                    </Suspense>
                ),
            },
        ],
    },
])
