import React from 'react';
import {BarChart3, CalendarDays, Home, Settings} from 'lucide-react';
import type {AppTab} from '../types/expense';

interface BottomNavProps {
  activeTab: AppTab;
  onChange: (tab: AppTab) => void;
}

const ITEMS: Array<{id: AppTab; label: string; icon: React.ComponentType<{className?: string; strokeWidth?: number}>}> = [
  {id: 'home', label: 'Home', icon: Home},
  {id: 'calendar', label: 'Calendar', icon: CalendarDays},
  {id: 'reports', label: 'Reports', icon: BarChart3},
  {id: 'settings', label: 'Settings', icon: Settings},
];

export const BottomNav: React.FC<BottomNavProps> = ({activeTab, onChange}) => {
  return (
    <nav
      aria-label="Main navigation"
      className="fixed bottom-0 left-0 right-0 z-40 bg-white/95 backdrop-blur-md border-t border-[#E6E3D8] pb-safe"
    >
      <div className="max-w-5xl mx-auto grid grid-cols-4 h-16">
        {ITEMS.map(({id, label, icon: Icon}) => {
          const isActive = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onChange(id)}
              aria-current={isActive ? 'page' : undefined}
              className={`min-h-[44px] flex flex-col items-center justify-center gap-1 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0F5C45]/40 ${
                isActive ? 'text-[#0F5C45]' : 'text-[#56635D] hover:text-[#17241F]'
              }`}
            >
              <Icon className="w-[21px] h-[21px]" strokeWidth={isActive ? 2.4 : 1.9} />
              <span className={`text-[11px] leading-none whitespace-nowrap ${isActive ? 'font-bold' : 'font-medium'}`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
};
