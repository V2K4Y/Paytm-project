import { AppbarClient } from "../../components/AppbarClient";
import { MobileNav, SidebarNav } from "../../components/NavLinks";

export default function Layout({ children }: { children: React.ReactNode }): JSX.Element {
  return (
    <div className="min-h-screen">
      <AppbarClient />
      <div className="mx-auto grid max-w-6xl md:grid-cols-[220px_minmax(0,1fr)]">
        <SidebarNav />
        <main id="main" className="min-w-0 px-4 py-6 pb-28 md:px-6 md:pb-12">
          {children}
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
