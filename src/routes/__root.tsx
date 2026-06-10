import { HeadContent, Scripts, createRootRoute } from '@tanstack/react-router'
import Sidebar from '../components/Sidebar'
import TopBar from '../components/TopBar'
import MobileNav from '../components/MobileNav'
import Footer from '../components/Footer'
import { SidebarProvider, useSidebar } from '../components/SidebarContext'

import appCss from '../styles.css?url'

const THEME_INIT_SCRIPT = `(function(){try{var stored=window.localStorage.getItem('theme');var mode=(stored==='light'||stored==='dark'||stored==='auto')?stored:'auto';var prefersDark=window.matchMedia('(prefers-color-scheme: dark)').matches;var resolved=mode==='auto'?(prefersDark?'dark':'light'):mode;var root=document.documentElement;root.classList.remove('light','dark');root.classList.add(resolved);if(mode==='auto'){root.removeAttribute('data-theme')}else{root.setAttribute('data-theme',mode)}root.style.colorScheme=resolved;}catch(e){}})();`

export const Route = createRootRoute({
  head: () => ({
    meta: [
      {
        charSet: 'utf-8',
      },
      {
        name: 'viewport',
        content: 'width=device-width, initial-scale=1',
      },
      {
        title: 'ATFAS KPI Overview',
      },
    ],
    links: [
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:wght,FILL@100..700,0..1&display=swap',
      },
      {
        rel: 'stylesheet',
        href: appCss,
      },
    ],
  }),
  shellComponent: RootDocument,
})

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const queryClient = new QueryClient()

function RootDocument({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
        <HeadContent />
      </head>
      <body className="font-body-md antialiased overflow-hidden flex h-screen text-on-background bg-background">
        <QueryClientProvider client={queryClient}>
          <SidebarProvider>
            <Sidebar />
            <MainContent>{children}</MainContent>
            <MobileNav />
          </SidebarProvider>
        </QueryClientProvider>
        <Scripts />
      </body>
    </html>
  )
}

function MainContent({ children }: { children: React.ReactNode }) {
  const { isOpen } = useSidebar()
  return (
    <div className={`flex-1 flex flex-col h-screen overflow-hidden transition-all duration-300 ${isOpen ? 'md:ml-72' : 'md:ml-0'}`}>
      <TopBar />
      <main className="flex-1 overflow-y-auto flex flex-col">
        <div className="flex-1">
          {children}
        </div>
        <Footer />
      </main>
    </div>
  )
}
