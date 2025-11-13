import { ThemeToggle } from "@/components/theme-toggle";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="border-b">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <h1 className="text-xl font-bold">KeyVault</h1>
          </div>
          <ThemeToggle />
        </div>
      </header>

      {/* Main content */}
      <main>{children}</main>
    </div>
  );
}
