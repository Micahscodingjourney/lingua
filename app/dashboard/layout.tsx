import BottomNav from "@/components/BottomNav";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col min-h-screen max-w-md mx-auto relative has-[[data-wide]]:max-w-none sm:has-[[data-wide]]:[&>nav]:rounded-t-2xl sm:has-[[data-wide]]:[&>nav]:border-x">
      <main className="flex-1 pb-24 has-[[data-focus]]:pb-0">{children}</main>
      <BottomNav />
    </div>
  );
}
