import Link from "next/link";

export default function NotFound() {
  return (
    <div className="min-h-screen flex items-center justify-center px-4" style={{ background: "#09080F" }}>
      <div className="text-center">
        <span className="font-montserrat font-black text-white/20 text-sm tracking-widest block mb-8">PLATFORM</span>
        <h1 className="text-3xl font-bold text-white mb-3">Page not found</h1>
        <p className="text-white/40 text-sm mb-8">That media kit doesn&apos;t exist or may have been removed.</p>
        <Link href="/" className="inline-block bg-violet-600 hover:bg-violet-500 text-white font-semibold px-6 py-3 rounded-xl transition-colors text-sm">
          Go home
        </Link>
      </div>
    </div>
  );
}
