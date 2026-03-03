import { Link, useLocation } from 'react-router';
import {
  LayoutDashboard,
  ShoppingBag,
  Trello,
  Calculator,
  Users,
  Package,
  BarChart3,
  Settings,
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/orders', label: 'Orders', icon: ShoppingBag },
  { path: '/board', label: 'Production Board', icon: Trello },
  { path: '/clients', label: 'Clients', icon: Users },
  { path: '/inventory', label: 'Inventory', icon: Package },
  { path: '/reports', label: 'Reports', icon: BarChart3 },
  { path: '/settings', label: 'Settings', icon: Settings },
];

export function LeftSidebar() {
  const location = useLocation();

  return (
    <aside className="fixed left-0 top-16 h-[calc(100vh-4rem)] w-64 bg-sidebar border-r border-sidebar-border">
      <nav className="p-4 space-y-2">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = location.pathname === item.path;

          return (
            <Link
              key={item.path}
              to={item.path}
              className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
                isActive
                  ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                  : 'text-sidebar-foreground hover:bg-sidebar-accent/50 hover:text-sidebar-accent-foreground'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="font-medium">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Pricing Calculator Quick Access */}
      <div className="absolute bottom-4 left-4 right-4">
        <div className="bg-sidebar-accent/30 rounded-lg p-4 border border-sidebar-border">
          <Calculator className="w-6 h-6 text-sidebar-primary mb-2" />
          <h3 className="font-semibold text-sm text-sidebar-foreground mb-1">
            Pricing Calculator
          </h3>
          <p className="text-xs text-sidebar-foreground/70 mb-3">
            Quick calculate job pricing
          </p>
          <Link to="/board">
            <button className="w-full px-3 py-2 bg-sidebar-primary text-sidebar-primary-foreground rounded-lg text-sm font-medium hover:opacity-90 transition-opacity">
              Open Calculator
            </button>
          </Link>
        </div>
      </div>
    </aside>
  );
}