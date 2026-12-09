import Link from "next/link";
import { StealthGateTrigger } from "@/components/navigation/stealth-gate-trigger";
import { MemphisBrandStarburst } from "@/components/theme/memphis-ui";

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-[#FFF9EF] text-[#172033] flex flex-col justify-between">
      <StealthGateTrigger />

      {/* Memphis Public Topbar */}
      <header className="border-b border-[#E8E1D1] bg-[#FFFDF7] sticky top-0 z-30 print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1769E8]/30 rounded-xl"
          >
            <MemphisBrandStarburst
              size={28}
              className="transition-transform duration-300 group-hover:rotate-45"
            />
            <span className="text-lg sm:text-xl font-black tracking-tight text-[#172033]">
              SketchHUB
            </span>
          </Link>

          <span className="inline-flex items-center rounded-full border border-[#DDD6C5] bg-[#FFF9EF] px-3 py-1 text-[11px] font-bold text-[#172033] tracking-tight">
            Official Event Portal
          </span>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {children}
      </main>

      {/* Memphis Public Footer */}
      <footer className="border-t border-[#E8E1D1] bg-[#FFFDF7] py-6 text-center text-xs text-[#5C6475] print:hidden">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-1">
          <p className="font-semibold text-[#172033]">
            © {new Date().getFullYear()} SketchHUB Events · SRM RMP Sketch Club
          </p>
          <p className="text-[11px] text-[#5C6475]">
            Tickets and credentials are sent directly via email. No student account required.
          </p>
        </div>
      </footer>
    </div>
  );
}
