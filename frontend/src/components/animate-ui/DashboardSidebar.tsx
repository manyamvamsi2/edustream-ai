'use client';
import React from 'react';
import { Provider as SidebarProvider, Container as SidebarContainer, Gap as SidebarGap, Highlight as SidebarHighlight, TriggerIcon as SidebarTriggerIcon, useSidebar } from '@animate-ui/react/primitives/sidebar';
import { HugeiconsIcon } from '@hugeicons/react';
import { SidebarLeftIcon, Message01Icon, File01Icon, HelpCircleIcon, BookOpen01Icon, FlashIcon, Compass01Icon, SourceCodeIcon, SparklesIcon, Cancel01Icon } from '@hugeicons/core-free-icons';
import { AnimatePresence, motion } from 'motion/react';
export { SidebarProvider };
const TAB_ICON_MAP: Record<string, typeof Message01Icon> = { chat: Message01Icon, summary: File01Icon, quiz: HelpCircleIcon, problems: SourceCodeIcon, recommendations: SparklesIcon, notes: BookOpen01Icon, flashcards: FlashIcon, mindmap: Compass01Icon, code: SourceCodeIcon };
export function DashboardSidebarTrigger() {
  const { toggleSidebar } = useSidebar();
  return (
    <button type="button" onClick={toggleSidebar} aria-label="Toggle navigation sidebar" className="p-2 rounded-lg text-slate-600 hover:text-indigo-600 hover:bg-indigo-50 transition-colors flex items-center justify-center shrink-0">
      <SidebarTriggerIcon open={<HugeiconsIcon icon={SidebarLeftIcon} size={18} strokeWidth={1.8} />} closed={<HugeiconsIcon icon={SidebarLeftIcon} size={18} strokeWidth={1.8} />} />
    </button>
  );
}
interface DashboardSidebarProps { tabs: string[]; activeTab: string; onSelectTab: (tab: string) => void; title?: string; }
export function DashboardSidebar({ tabs, activeTab, onSelectTab, title }: DashboardSidebarProps) {
  const { state, openMobile, setOpenMobile } = useSidebar();
  const isExpanded = state === 'expanded';
  const getTabLabel = (tab: string) => tab === 'problems' ? 'Similar Problems' : tab === 'recommendations' ? 'Recommendations' : tab.charAt(0).toUpperCase() + tab.slice(1);
  const renderNavItems = (onItemClick?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-2.5 py-3 space-y-1">
      {tabs.map((tab) => {
        const icon = TAB_ICON_MAP[tab] || SparklesIcon;
        const isActive = activeTab === tab;
        return (
          <SidebarHighlight key={tab} className="rounded-xl">
            <button type="button" onClick={() => { onSelectTab(tab); onItemClick?.(); }} className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors relative ${isActive ? 'bg-indigo-600/20 text-indigo-300 border border-indigo-500/30 shadow-sm' : 'text-slate-300 hover:text-white hover:bg-slate-800/70 border border-transparent'}`}>
              <HugeiconsIcon icon={icon} size={18} strokeWidth={1.8} className={isActive ? 'text-indigo-400 shrink-0' : 'text-slate-400 shrink-0'} />
              <span className="truncate">{getTabLabel(tab)}</span>
              {isActive && <motion.span layoutId="sidebarActiveDot" className="ml-auto w-1.5 h-1.5 rounded-full bg-indigo-400 shrink-0" transition={{ type: 'spring', stiffness: 450, damping: 32 }} />}
            </button>
          </SidebarHighlight>
        );
      })}
    </nav>
  );
  return (
    <>
      <div className="hidden md:flex shrink-0 relative">
        <SidebarGap className={`transition-[width] duration-300 ease-out ${isExpanded ? 'w-60' : 'w-0'}`} />
        <SidebarContainer className={`fixed md:absolute top-0 bottom-0 left-0 z-30 bg-slate-900 text-slate-100 border-r border-slate-800 flex flex-col overflow-hidden transition-[width,opacity] duration-300 ease-out ${isExpanded ? 'w-60 opacity-100' : 'w-0 opacity-0 pointer-events-none'}`}>
          <div className="px-4 py-3 border-b border-slate-800/80 flex items-center justify-between gap-2 shrink-0">
            <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 truncate">{title || 'Workspace'}</span>
          </div>
          {renderNavItems()}
        </SidebarContainer>
      </div>
      <AnimatePresence>
        {openMobile && (
          <div className="md:hidden fixed inset-0 z-50 flex">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpenMobile(false)} className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs" />
            <motion.aside initial={{ x: '-100%' }} animate={{ x: 0 }} exit={{ x: '-100%' }} transition={{ type: 'spring', stiffness: 380, damping: 34 }} className="relative z-10 w-64 max-w-[80vw] h-full bg-slate-900 text-slate-100 border-r border-slate-800 flex flex-col shadow-2xl">
              <div className="px-4 py-3.5 border-b border-slate-800 flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-400 truncate">{title || 'Workspace'}</span>
                <button type="button" onClick={() => setOpenMobile(false)} aria-label="Close navigation sidebar" className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors">
                  <HugeiconsIcon icon={Cancel01Icon} size={16} />
                </button>
              </div>
              {renderNavItems(() => setOpenMobile(false))}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
