import { ThemeToggle } from "@/components/theme/theme-toggle";
import { StealthGateTrigger } from "@/components/navigation/stealth-gate-trigger";
import { PublicHeaderLogo } from "@/components/navigation/public-header-logo";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#F4F5F6] dark:bg-[#111315] text-[#17191C] dark:text-[#F1F2F3] flex flex-col justify-between transition-colors">
      <StealthGateTrigger />
      {/* Minimal Monochrome Public Navigation */}
      <header className="border-b border-[#E5E7EA] dark:border-[#30353A] bg-white/85 dark:bg-[#151719]/85 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <PublicHeaderLogo />

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline text-xs text-[#656B73] dark:text-[#9CA3AF] font-medium">
              Official Event Portal
            </span>
            <ThemeToggle />
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8">
        {children}
      </main>

      {/* Public Footer */}
      <footer className="border-t border-[#E5E7EA] dark:border-[#30353A] bg-white dark:bg-[#151719] py-6 text-center text-xs text-[#656B73] dark:text-[#9CA3AF]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-1">
          <p>© {new Date().getFullYear()} SketchHUB Events. Organized for students, creators, and technologists.</p>
          <p className="text-[11px] text-[#656B73] dark:text-[#8A9098]">
            Tickets and credentials are sent directly via email. No student account required.
          </p>
        </div>
      </footer>
    </div>
  );
}
