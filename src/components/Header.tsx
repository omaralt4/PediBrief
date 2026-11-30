export function Header() {
  return (
    <header className="no-print fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md border-b border-border">
      <div className="container px-4">
        <div className="flex items-center justify-between h-16">
          <a href="/" className="flex items-center gap-2.5 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <img src="/logo-mark.svg" alt="" width={48} height={38} className="h-9 w-auto" />
            <span className="text-xl font-bold text-primary">PediBrief</span>
          </a>
          
          <nav className="hidden md:flex items-center gap-6">
            <a 
              href="#how-it-works" 
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              How It Works
            </a>
            <a 
              href="#tool" 
              className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              Paste a note
            </a>
          </nav>
        </div>
      </div>
    </header>
  );
}
