import { Link, useLocation } from "wouter";
import { 
  LayoutDashboard, 
  Fuel, 
  History, 
  Container, 
  CircleDollarSign,
  Settings2,
  Wallet,
} from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

  const navigation = [
    { name: "Dashboard", href: "/", icon: LayoutDashboard },
    { name: "Enter Readings", href: "/readings", icon: Fuel },
    { name: "Cash Collection", href: "/cash-collection", icon: Wallet },
    { name: "History", href: "/history", icon: History },
    { name: "Tank Stock", href: "/tanks", icon: Container },
    { name: "Fuel Prices", href: "/prices", icon: CircleDollarSign },
    { name: "Configuration", href: "/configuration", icon: Settings2 },
  ];

  return (
    <div className="min-h-screen flex w-full bg-slate-50 text-slate-900">
      <div className="w-64 bg-sidebar border-r border-sidebar-border text-sidebar-foreground flex-shrink-0 flex flex-col hidden md:flex">
        <div className="h-16 flex items-center px-6 border-b border-sidebar-border bg-sidebar font-bold text-lg tracking-tight">
          <div className="flex items-center gap-2">
            <Fuel className="text-secondary w-6 h-6" />
            <span className="text-sm leading-tight">Sai Pooja Adhoc<br /><span className="text-secondary">Petrol Pump</span></span>
          </div>
        </div>
        <nav className="flex-1 py-4 px-3 space-y-1">
          {navigation.map((item) => {
            const isActive = location === item.href;
            return (
              <Link 
                key={item.name} 
                href={item.href}
                data-testid={`link-nav-${item.name.toLowerCase().replace(' ', '-')}`}
                className={`flex items-center gap-3 px-3 py-2.5 rounded-md transition-colors text-sm font-medium ${
                  isActive 
                    ? "bg-sidebar-accent text-sidebar-accent-foreground" 
                    : "text-sidebar-foreground/70 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                }`}
              >
                <item.icon className={`w-4 h-4 ${isActive ? "text-secondary" : ""}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-sidebar-border text-xs text-sidebar-foreground/50 font-mono">
          System Normal
        </div>
      </div>
      
      <main className="flex-1 flex flex-col min-w-0">
        <div className="md:hidden h-16 bg-sidebar text-sidebar-foreground flex items-center px-4 border-b border-sidebar-border">
          <div className="flex items-center gap-2 font-bold tracking-tight">
            <Fuel className="text-secondary w-5 h-5" />
            <span>Sai Pooja Adhoc <span className="text-secondary">Petrol Pump</span></span>
          </div>
        </div>
        <div className="flex-1 p-4 md:p-8 overflow-auto">
          <div className="max-w-6xl mx-auto">
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
