import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { LogOut, ShieldCheck, GraduationCap, Menu, X } from 'lucide-react';
import type { User } from '../types';

interface NavbarProps {
  user: User;
  onLogout: () => void;
}

export function Navbar({ user, onLogout }: NavbarProps) {
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = user.role === 'admin';

  const navLinks = isAdmin
    ? [
        { to: '/admin', label: 'Admin Studio', icon: ShieldCheck },
        { to: '/dashboard', label: 'Student View', icon: GraduationCap },
      ]
    : [{ to: '/dashboard', label: 'Mock Tests', icon: GraduationCap }];

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <Link to={isAdmin ? '/admin' : '/dashboard'} className="flex items-center gap-3">
          <img src="/istqb-logo.svg" alt="ISTQB Official Logo" className="h-9 w-auto" />
          <div className="hidden sm:block border-l border-slate-200 pl-3">
            <p className="text-sm font-bold tracking-tight text-[#003764]">Mock Test Platform</p>
            <p className="text-[11px] font-medium text-slate-500">Certified Tester Preparation</p>
          </div>
        </Link>

        {/* Desktop Nav */}
        <div className="hidden md:flex items-center gap-6">
          <nav className="flex items-center gap-1.5">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-[#003764]/10 text-[#003764]'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="h-6 w-px bg-slate-200" />

          <div className="flex items-center gap-3">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-8 w-8 rounded-full border border-slate-200 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#003764] text-xs font-bold text-white">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="text-right">
              <p className="text-sm font-semibold text-slate-800 leading-none">{user.name}</p>
              <span
                className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                  isAdmin ? 'bg-[#C10230]/10 text-[#C10230]' : 'bg-emerald-50 text-emerald-700'
                }`}
              >
                {user.role}
              </span>
            </div>

            <button
              onClick={onLogout}
              title="Sign Out"
              className="ml-1 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              Sign out
            </button>
          </div>
        </div>

        {/* Mobile Menu Button */}
        <button
          onClick={() => setMobileOpen(!mobileOpen)}
          className="inline-flex items-center justify-center rounded-lg p-2 text-slate-600 hover:bg-slate-100 md:hidden"
          aria-label="Toggle Menu"
        >
          {mobileOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
        </button>
      </div>

      {/* Mobile Dropdown */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-4 md:hidden">
          <div className="flex items-center gap-3 pb-4 border-b border-slate-100">
            {user.avatar_url ? (
              <img
                src={user.avatar_url}
                alt={user.name}
                className="h-10 w-10 rounded-full border border-slate-200 object-cover"
                referrerPolicy="no-referrer"
              />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#003764] text-sm font-bold text-white">
                {user.name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900">{user.name}</p>
              <p className="truncate text-xs text-slate-500">{user.email}</p>
            </div>
            <span
              className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                isAdmin ? 'bg-[#C10230]/10 text-[#C10230]' : 'bg-emerald-50 text-emerald-700'
              }`}
            >
              {user.role}
            </span>
          </div>

          <div className="mt-3 space-y-1">
            {navLinks.map((item) => {
              const Icon = item.icon;
              const active = location.pathname.startsWith(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold ${
                    active ? 'bg-[#003764]/10 text-[#003764]' : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </Link>
              );
            })}
            <button
              onClick={() => {
                setMobileOpen(false);
                onLogout();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="h-4 w-4" />
              Sign out
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
