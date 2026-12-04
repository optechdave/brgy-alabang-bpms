import React, { useState, useEffect } from 'react';
import {
  Scroll,
  PieChart,
  ShoppingBag,
  Coins,
  Hammer,
  HeartPulse,
  Gift,
  Calendar,
  BarChart3,
  FolderArchive,
  UserCog,
  Settings,
  History,
  ChevronRight,
  ChevronDown,
  X,
} from 'lucide-react';
import { useBPMS } from '../../context/BPMSContext.tsx';

interface SidebarProps {
  collapsed: boolean;
  setCollapsed: (val: boolean) => void;
  isMobile?: boolean;
  onCloseMobile?: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ collapsed, setCollapsed, isMobile, onCloseMobile }) => {
  const {
    currentUser,
    activeModule,
    setActiveModule,
    canAccessModule,
    serviceRequests,
    blotter,
    luponCases,
    purchaseRequests,
    vouchers,
  } = useBPMS();

  // Badges
  const pendingClearances = serviceRequests.filter((r) => r.status === 'pending_approval' || r.status === 'pending_payment').length;
  const activeBlotter = blotter.filter((b) => b.status === 'intake' || b.status === 'in_investigation').length;
  const activeLupon = luponCases.filter((l) => l.stage === 'mediation' || l.stage === 'pangkat_conciliation').length;
  const pendingPrs = purchaseRequests.filter((p) => p.status === 'pr_submitted' || p.status === 'funds_certified').length;
  const pendingDvs = vouchers.filter((v) => !v.captainApproved).length;

  interface SidebarMenuItem {
    id: string;
    label: string;
    icon?: React.ComponentType<{ className?: string }>;
    iconSrc?: string;
    badge?: number;
  }

  const menuSections: { group: string; items: SidebarMenuItem[] }[] = [
    {
      group: 'Core Administration',
      items: [
        { id: 'dashboard', label: 'Dashboard', iconSrc: '/assets/aistudio/Dashboard_3edcc52a.png' },
        { id: 'residents', label: 'Resident Profiling (RBI)', iconSrc: '/assets/aistudio/Resident_Profiling_02edd77b.png' },
        { id: 'households', label: 'Household & Census', iconSrc: '/assets/aistudio/Household_Registry_2ad03092.png' },
        { id: 'frontline', label: 'Frontline Services', iconSrc: '/assets/aistudio/Frontline_Services_2ea61e67.png', badge: pendingClearances },
        { id: 'businesses', label: 'Business Permits', iconSrc: '/assets/aistudio/Business_Profile_f6bc145d.png' },
      ],
    },
    {
      group: 'Justice & Public Order',
      items: [
        { id: 'blotter', label: 'Blotter & Incidents', iconSrc: '/assets/aistudio/Blotter_997c337f.png', badge: activeBlotter },
        { id: 'lupon', label: 'Lupon / KP Cases', iconSrc: '/assets/aistudio/Lupon_3e7ccde9.png', badge: activeLupon },
        { id: 'tanod', label: 'Peace & Order / Tanod', iconSrc: '/assets/aistudio/Peace___Order_49ecf0ee.png' },
        { id: 'drrm', label: 'Disaster DRRM', iconSrc: '/assets/aistudio/Disaster_DRRM_a0227ec3.png' },
      ],
    },
    {
      group: 'Legislation & Finance',
      items: [
        { id: 'legislation', label: 'Sanggunian & Legislative', icon: Scroll },
        { id: 'budget', label: 'Plans & Budget (AIP)', icon: PieChart },
        { id: 'procurement', label: 'Procurement & BAC', icon: ShoppingBag, badge: pendingPrs },
        { id: 'treasury', label: 'Treasury & Accounting', icon: Coins, badge: pendingDvs },
        { id: 'projects', label: 'Projects & Infra', icon: Hammer },
      ],
    },
    {
      group: 'Community & Operations',
      items: [
        { id: 'health', label: 'Health & Community', icon: HeartPulse },
        { id: 'ayuda', label: 'Ayuda & Social Assistance', icon: Gift },
        { id: 'calendar', label: 'Calendar & Scheduling', icon: Calendar },
        { id: 'documents', label: 'Records & Documents', icon: FolderArchive },
        { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
      ],
    },
    {
      group: 'Governance & Security',
      items: [
        { id: 'users', label: 'User Roles & Access', icon: UserCog },
        { id: 'settings', label: 'Barangay Settings', icon: Settings },
        { id: 'audit', label: 'Audit Trail & Compliance', icon: History },
      ],
    },
  ];

  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    'Core Administration': true,
    'Justice & Public Order': false,
    'Legislation & Finance': false,
    'Community & Operations': false,
    'Governance & Security': false,
  });

  const toggleSection = (group: string) => {
    setOpenSections((prev) => ({
      ...prev,
      [group]: !prev[group],
    }));
  };

  // Auto-open relevant sections when user switches role
  useEffect(() => {
    setOpenSections((prev) => {
      const next = { ...prev };
      menuSections.forEach((sec) => {
        const hasAllowed = sec.items.some((item) => item.id !== 'dashboard' && canAccessModule(item.id));
        if (currentUser.role !== 'punong_barangay' && hasAllowed) {
          next[sec.group] = true;
        }
      });
      return next;
    });
  }, [currentUser.id, currentUser.role]);

  // Auto-expand section if active module is selected inside it
  useEffect(() => {
    const currentSection = menuSections.find((sec) =>
      sec.items.some((item) => item.id === activeModule)
    );
    if (currentSection && !openSections[currentSection.group]) {
      setOpenSections((prev) => ({
        ...prev,
        [currentSection.group]: true,
      }));
    }
  }, [activeModule]);

  return (
    <aside
      className={`bg-white border-r border-slate-200/80 transition-all duration-200 flex flex-col shrink-0 select-none ${
        isMobile ? 'w-full h-full' : collapsed ? 'w-16' : 'w-64'
      }`}
    >
      <div
        className={`px-3 py-2 border-b border-slate-100 flex items-center gap-2 ${
          collapsed && !isMobile ? 'justify-center' : 'justify-between'
        }`}
      >
        {(!collapsed || isMobile) && (
          <span className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
            Navigation
          </span>
        )}
        {isMobile && onCloseMobile ? (
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 active:bg-slate-300 text-slate-700 text-xs font-bold border border-slate-200 transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
            <span>Close</span>
          </button>
        ) : (
          !isMobile && (
            <button
              onClick={() => setCollapsed(!collapsed)}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors shrink-0 cursor-pointer"
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              <ChevronRight className={`w-4 h-4 transition-transform duration-200 ${collapsed ? '' : 'rotate-180'}`} />
            </button>
          )
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-3">
        {menuSections.map((section, idx) => {
          const accessibleItems = section.items.filter((item) => canAccessModule(item.id));
          if (accessibleItems.length === 0) {
            return null;
          }

          const isOpen = !!openSections[section.group];
          const sectionBadges = accessibleItems.reduce((sum, item) => sum + (item.badge || 0), 0);

          return (
            <div key={idx} className="space-y-1">
              {!collapsed ? (
                <button
                  type="button"
                  onClick={() => toggleSection(section.group)}
                  className="w-full flex items-center justify-between px-2 py-1.5 text-[11px] font-bold uppercase tracking-wider rounded-lg transition-colors group text-left text-slate-400 hover:text-slate-700 hover:bg-slate-50 cursor-pointer"
                  title={`${isOpen ? 'Fold' : 'Expand'} ${section.group}`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="truncate">{section.group}</span>
                    {!isOpen && sectionBadges > 0 && (
                      <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200 shrink-0">
                        {sectionBadges}
                      </span>
                    )}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform duration-200 shrink-0 ${
                      isOpen
                        ? 'text-slate-400 group-hover:text-slate-600'
                        : 'text-slate-400 group-hover:text-slate-600 -rotate-90'
                    }`}
                  />
                </button>
              ) : (
                idx > 0 && <div className="border-t border-slate-100 my-1 mx-2" />
              )}

              {(isOpen || collapsed) && (
                <div className="space-y-0.5">
                  {accessibleItems.map((item) => {
                    const Icon = item.icon;
                    const isActive = activeModule === item.id;

                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setActiveModule(item.id);
                          if (onCloseMobile) onCloseMobile();
                        }}
                        title={collapsed ? item.label : undefined}
                        className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-[13px] font-medium transition-all group cursor-pointer ${
                          isActive
                            ? 'bg-[#E5EFFB] text-[#233B63] font-semibold shadow-2xs border border-[#C7DCF8]/70'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {item.iconSrc ? (
                          <img
                            src={item.iconSrc}
                            alt=""
                            aria-hidden="true"
                            className={`w-4 h-4 shrink-0 object-contain transition-opacity ${
                              isActive
                                ? 'opacity-90'
                                : 'opacity-50 group-hover:opacity-80'
                            }`}
                          />
                        ) : (
                          Icon && (
                            <Icon
                              className={`w-4 h-4 shrink-0 transition-colors ${
                                isActive
                                  ? 'text-[#233B63]'
                                  : 'text-slate-400 group-hover:text-slate-600'
                              }`}
                            />
                          )
                        )}
                        {!collapsed && (
                          <span className="truncate flex-1 text-left">
                            {item.label}
                          </span>
                        )}
                        {!collapsed && !!item.badge && item.badge > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {!collapsed && (
        <div className="p-3 border-t border-slate-100 bg-slate-50/60 text-xs text-slate-500">
          <div className="flex items-center justify-between">
            <span>RA 7160 Compliant</span>
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
          </div>
        </div>
      )}
    </aside>
  );
};
