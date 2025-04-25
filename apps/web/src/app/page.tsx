import Link from 'next/link'
import { ArrowRight, FileText, TrendingUp, Globe } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/logo'

function GridPattern() {
  return (
    <div
      className="absolute inset-0 pointer-events-none opacity-40"
      style={{
        backgroundImage: 'radial-gradient(circle, #d1d5db 1px, transparent 1px)',
        backgroundSize: '24px 24px',
      }}
    />
  )
}

export default function Home() {
  return (
    <div className="relative flex min-h-screen flex-col bg-background">
      <header className="flex items-center justify-between px-6 py-6 lg:px-20 border-b bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <Logo className="h-9" />
        <nav className="hidden md:flex items-center gap-10">
          <a className="text-slate-600 text-sm font-semibold hover:text-primary transition-colors" href="#features">Features</a>
          <a className="text-slate-600 text-sm font-semibold hover:text-primary transition-colors" href="#pricing">Pricing</a>
          <a className="text-slate-600 text-sm font-semibold hover:text-primary transition-colors" href="/docs">Docs</a>
        </nav>
        <div className="flex items-center gap-4">
          <Link href="/login" className="hidden sm:block text-sm font-bold px-4 py-2">Log In</Link>
          <Button asChild>
            <Link href="/login">Sign Up</Link>
          </Button>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero */}
        <section className="relative overflow-hidden py-24 lg:py-40 border-b">
          <GridPattern />
          <div className="max-w-7xl mx-auto px-6 text-center lg:text-left flex flex-col lg:flex-row items-center gap-16 relative">
            <div className="flex-1 space-y-8">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-bold uppercase tracking-widest">
                <span className="relative flex h-2 w-2">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-primary" />
                </span>
                v2.0 is now live
              </div>
              <h1 className="text-6xl lg:text-8xl font-black leading-[0.9] tracking-tighter">
                StrataPay
              </h1>
              <p className="text-slate-600 text-xl lg:text-2xl font-medium max-w-xl">
                Multi-tenant billing, done right.
              </p>
              <div className="flex flex-col sm:flex-row gap-4 pt-4">
                <Button asChild size="lg" className="text-lg px-10 py-5 h-auto shadow-lg hover:translate-y-[-1px] transition-all">
                  <Link href="/login">
                    Sign in <ArrowRight className="ml-2 h-5 w-5" />
                  </Link>
                </Button>
                <Button variant="outline" size="lg" className="text-lg px-10 py-5 h-auto bg-white">
                  View Demo
                </Button>
              </div>
            </div>
            <div className="flex-1 w-full max-w-2xl">
              <div className="bg-white rounded-lg shadow-2xl border overflow-hidden">
                <div className="flex items-center gap-2 px-4 py-3 bg-slate-50 border-b">
                  <div className="flex gap-1.5">
                    <div className="w-3 h-3 rounded-full bg-red-400" />
                    <div className="w-3 h-3 rounded-full bg-amber-400" />
                    <div className="w-3 h-3 rounded-full bg-emerald-400" />
                  </div>
                  <div className="mx-auto text-[10px] font-bold text-slate-400 uppercase tracking-widest">Billing Dashboard</div>
                </div>
                <div className="p-6 space-y-5">
                  <div className="flex items-center justify-between">
                    <p className="text-sm font-bold text-slate-800">Monthly Revenue</p>
                    <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">+12.4%</span>
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="rounded-lg border border-primary/15 bg-primary/5 p-3">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">MRR</p>
                      <p className="text-lg font-bold text-slate-900 mt-0.5">$42.5k</p>
                    </div>
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Tenants</p>
                      <p className="text-lg font-bold text-slate-900 mt-0.5">1,284</p>
                    </div>
                    <div className="rounded-lg border bg-slate-50 p-3">
                      <p className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">Churn</p>
                      <p className="text-lg font-bold text-slate-900 mt-0.5">0.8%</p>
                    </div>
                  </div>
                  {/* Mini chart */}
                  <div className="pt-1">
                    <svg viewBox="0 0 400 80" className="w-full h-16" preserveAspectRatio="none">
                      <path d="M0,60 C40,55 60,50 100,42 C140,34 160,38 200,30 C240,22 280,18 320,14 C360,10 380,6 400,4" fill="none" stroke="hsl(243 75% 59%)" strokeWidth="2.5" strokeLinecap="round" />
                      <path d="M0,60 C40,55 60,50 100,42 C140,34 160,38 200,30 C240,22 280,18 320,14 C360,10 380,6 400,4 L400,80 L0,80 Z" fill="hsl(243 75% 59% / 0.06)" />
                    </svg>
                    <div className="flex justify-between text-[9px] font-semibold text-slate-400 uppercase tracking-wider mt-1 px-0.5">
                      <span>Jan</span><span>Feb</span><span>Mar</span><span>Apr</span><span>May</span><span>Jun</span>
                    </div>
                  </div>
                  {/* Recent invoices */}
                  <div className="space-y-2">
                    <p className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">Recent Invoices</p>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <div className="h-5 w-5 rounded bg-slate-100 flex items-center justify-center text-[8px] font-bold text-slate-500">AC</div>
                        <span className="text-xs font-medium text-slate-700">Acme Corp</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">Paid</span>
                        <span className="text-xs font-semibold text-slate-800">$499.00</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-1.5 border-b border-slate-100">
                      <div className="flex items-center gap-2">
                        <div className="h-5 w-5 rounded bg-primary/10 flex items-center justify-center text-[8px] font-bold text-primary">GX</div>
                        <span className="text-xs font-medium text-slate-700">Globex Inc.</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-emerald-600 bg-emerald-50 px-1.5 py-0.5 rounded">Paid</span>
                        <span className="text-xs font-semibold text-slate-800">$199.00</span>
                      </div>
                    </div>
                    <div className="flex items-center justify-between py-1.5">
                      <div className="flex items-center gap-2">
                        <div className="h-5 w-5 rounded bg-amber-50 flex items-center justify-center text-[8px] font-bold text-amber-600">CS</div>
                        <span className="text-xs font-medium text-slate-700">Cool Startup</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded">Pending</span>
                        <span className="text-xs font-semibold text-slate-800">$49.00</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features */}
        <section id="features" className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-6">
            <div className="grid md:grid-cols-3 gap-12">
              <div className="space-y-4">
                <div className="w-12 h-12 flex items-center justify-center bg-primary/10 text-primary rounded-lg">
                  <FileText className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold">Automated Invoicing</h3>
                <p className="text-slate-600 leading-relaxed">Precision-engineered invoicing that scales with your infrastructure. One API for all your billing needs.</p>
              </div>
              <div className="space-y-4">
                <div className="w-12 h-12 flex items-center justify-center bg-primary/10 text-primary rounded-lg">
                  <TrendingUp className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold">Usage Tracking</h3>
                <p className="text-slate-600 leading-relaxed">Real-time metering for thousands of tenants. Meter anything from CPU cycles to API requests.</p>
              </div>
              <div className="space-y-4">
                <div className="w-12 h-12 flex items-center justify-center bg-primary/10 text-primary rounded-lg">
                  <Globe className="h-5 w-5" />
                </div>
                <h3 className="text-xl font-bold">Global Payments</h3>
                <p className="text-slate-600 leading-relaxed">Native support for 135+ currencies and local payment methods out of the box.</p>
              </div>
            </div>
          </div>
        </section>

        {/* CTA */}
        <section className="py-24 px-6">
          <div className="max-w-4xl mx-auto bg-slate-900 rounded-xl p-12 text-center space-y-8 relative overflow-hidden">
            <div className="absolute inset-0 opacity-10 pointer-events-none" style={{
              backgroundImage: 'radial-gradient(circle, #d1d5db 1px, transparent 1px)',
              backgroundSize: '24px 24px',
            }} />
            <h2 className="text-3xl md:text-5xl font-black text-white tracking-tight relative">Ready to scale your billing?</h2>
            <p className="text-slate-400 text-lg max-w-xl mx-auto relative">Join hundreds of high-growth companies using StrataPay to power their revenue infrastructure.</p>
            <div className="flex justify-center relative">
              <Button asChild size="lg" className="px-12 py-4 h-auto rounded-lg shadow-xl hover:scale-105 transition-transform">
                <Link href="/login">Get Started Now</Link>
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t py-12 px-6 bg-white">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-center gap-8">
          <div className="opacity-50 grayscale">
            <Logo className="h-7" />
          </div>
          <div className="flex gap-8">
            <a className="text-slate-500 hover:text-primary text-sm font-medium" href="#">Privacy</a>
            <a className="text-slate-500 hover:text-primary text-sm font-medium" href="#">Terms</a>
            <a className="text-slate-500 hover:text-primary text-sm font-medium" href="#">Security</a>
            <a className="text-slate-500 hover:text-primary text-sm font-medium" href="#">Contact</a>
          </div>
          <p className="text-slate-400 text-sm">&copy; 2024 StrataPay Inc.</p>
        </div>
      </footer>
    </div>
  )
}
