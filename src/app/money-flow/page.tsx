import Link from "next/link";
import MoneyFlowDashboard from "@/components/MoneyFlowDashboard";

export default function Page() {
  return (
    <main className="min-h-screen bg-[#080a24]">
      <Link href="/" className="inline-block px-3 pt-3 text-sm text-slate-300 hover:text-white">← Về trang chính</Link>
      <MoneyFlowDashboard />
    </main>
  );
}
