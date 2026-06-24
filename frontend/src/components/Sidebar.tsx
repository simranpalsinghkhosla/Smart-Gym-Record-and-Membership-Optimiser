"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { 
  LayoutDashboard, 
  Users, 
  CreditCard, 
  CalendarCheck, 
  MessageSquareCode, 
  LogOut, 
  Sun, 
  Moon, 
  Activity 
} from "lucide-react";
import { authService } from "@/lib/api";

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [isDark, setIsDark] = useState(false);
  const [userName, setUserName] = useState("Gym Owner");
  const [userRole, setUserRole] = useState("OWNER");

  useEffect(() => {
    // Theme setup
    const isDarkTheme = document.documentElement.classList.contains("dark");
    setIsDark(isDarkTheme);
    
    // Fetch profile info from token/localStorage
    const fetchUser = async () => {
      try {
        const profile = await authService.getCurrentUser();
        setUserName(profile.full_name);
        setUserRole(profile.role);
      } catch (err) {
        // Not authenticated, redirect to login
        router.push("/login");
      }
    };
    fetchUser();
  }, [router]);

  const toggleTheme = () => {
    if (isDark) {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
      setIsDark(false);
    } else {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
      setIsDark(true);
    }
  };

  const handleLogout = () => {
    authService.logout();
    router.push("/login");
  };

  const menuItems = [
    { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
    { label: "Customers", href: "/customers", icon: Users },
    { label: "Payments", href: "/payments", icon: CreditCard },
    { label: "Attendance", href: "/attendance", icon: CalendarCheck },
    { label: "AI Assistant", href: "/assistant", icon: MessageSquareCode },
  ];

  return (
    <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col h-screen border-r border-slate-800 shrink-0">
      {/* Brand Header */}
      <div className="p-6 border-b border-slate-800 flex items-center gap-3">
        <div className="bg-blue-600 p-2 rounded-lg text-white">
          <Activity size={20} className="animate-pulse" />
        </div>
        <div>
          <h1 className="font-bold text-lg leading-tight text-white tracking-wide">SmartGym AI</h1>
          <span className="text-[10px] text-slate-400 font-semibold uppercase tracking-wider">Multi-Agent SaaS</span>
        </div>
      </div>

      {/* Nav links */}
      <nav className="flex-1 px-4 py-6 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon;
          const isActive = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group ${
                isActive 
                  ? "bg-blue-600 text-white font-medium shadow-md shadow-blue-500/20" 
                  : "text-slate-400 hover:text-slate-100 hover:bg-slate-800/50"
              }`}
            >
              <Icon size={18} className={isActive ? "text-white" : "text-slate-400 group-hover:text-slate-200"} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* User Section & Theme Toggle */}
      <div className="p-4 border-t border-slate-800 bg-slate-950/40">
        <div className="flex items-center justify-between mb-4">
          <div className="flex flex-col">
            <span className="text-xs font-semibold text-slate-300">{userName}</span>
            <span className="text-[10px] font-bold text-blue-400 uppercase">{userRole}</span>
          </div>
          <button 
            onClick={toggleTheme}
            className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 transition-colors"
            title="Toggle theme"
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg text-xs font-semibold bg-rose-950/20 text-rose-400 hover:bg-rose-900/30 border border-rose-950/30 hover:border-rose-900/50 transition-all duration-150"
        >
          <LogOut size={14} />
          <span>Sign Out</span>
        </button>
      </div>
    </aside>
  );
}
