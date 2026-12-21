import { ChevronLeft, ChevronRight, ExternalLink, MessageCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Logo } from '@/components/Logo'
import { useTalkToUs } from '@/features/talkToUs/TalkToUsContext'
import { REPLY_PROMISE } from '@/features/talkToUs/talkToUs'
import { type NavGroup, type NavItem } from '@/layouts/navConfig'
import { useNavAccess, visibleNavGroups } from '@/layouts/navAccess'

export interface SidebarProps {
  collapsed: boolean
  onToggleCollapse: () => void
  mobileOpen: boolean
  onCloseMobile: () => void
}

// The active item is a filled pill (B2) — the green left stripe it replaces was one of the
// border accents Impeccable flags as template-generic (plan §1.3).
const itemClassName = (isActive: boolean) =>
  `group flex items-center gap-3 rounded-md px-3 py-2.5 text-sm font-medium transition-colors ${
    isActive ? 'bg-primary-100 text-primary-900' : 'text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900'
  }`

/** ⌘ on a Mac, Ctrl elsewhere, as the key itself says. */
const ON_A_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)

/** How long the pointer rests on the collapsed strip before it opens: Baymard's 300-500 ms, at the calm end. */
const PEEK_OPEN_MS = 500
/** How long after the pointer leaves before it closes, so a slip off the edge doesn't snap it shut (NN/g). */
const PEEK_CLOSE_MS = 300

export function Sidebar({ collapsed, onToggleCollapse, mobileOpen, onCloseMobile }: SidebarProps) {
  // Collapsed, it opens over the page while the pointer rests on it, and closes when it leaves (owner, 2026-11-10).
  // A peek never changes the choice: » still keeps it open. A mouse only - a touch screen has no hover.
  const [peek, setPeek] = useState(false)
  const timer = useRef<number | null>(null)
  const asideRef = useRef<HTMLElement>(null)
  const clearTimer = () => {
    if (timer.current != null) window.clearTimeout(timer.current)
    timer.current = null
  }
  const later = (ms: number, open: boolean) => {
    clearTimer()
    timer.current = window.setTimeout(() => setPeek(open), ms)
  }
  useEffect(() => clearTimer, [])
  // Pinned open or closed with the button: no peek left over.
  useEffect(() => {
    clearTimer()
    setPeek(false)
  }, [collapsed])
  const showLabels = !collapsed || peek
  // Who sees what: the same answer Search uses (navAccess.ts), so the two never disagree.
  const groups: NavGroup[] = visibleNavGroups(useNavAccess())
  const { client } = useAuth()

  function renderItem(item: NavItem, showLabels: boolean) {
    // The marketplace link leaves the workspace entirely, so NavLink's active state would be
    // meaningless (and `/` would match nothing here anyway).
    if (item.leavesWorkspace) {
      return (
        <Link
          key={item.path}
          to={item.path}
          onClick={() => {
            onCloseMobile()
            setPeek(false)
          }}
          title={showLabels ? undefined : item.soon ? `${item.label} (opening soon)` : item.label}
          className={itemClassName(false)}
        >
          <item.icon className="h-5 w-5 shrink-0" />
          {showLabels && (
            <>
              <span className="truncate">{item.label}</span>
              {item.soon ? (
                // A word, not a colour: it has to read on its own (DESIGN.md, "say a state once").
                <span className="ml-auto shrink-0 rounded-sm bg-primary-50 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-primary-700">
                  Soon
                </span>
              ) : (
                <ExternalLink className="ml-auto h-3.5 w-3.5 shrink-0 text-neutral-500" aria-hidden="true" />
              )}
            </>
          )}
        </Link>
      )
    }

    return (
      <NavLink
        key={item.path}
        to={item.path}
        end={item.exact}
        // The demo's guide points the way from here (TRY_THE_DEMO_PLAN.md, version 5): nav-purchase-orders, nav-sell...
        data-tour={`nav-${item.path.replace(/^\/app\/?/, '') || 'dashboard'}`}
        onClick={() => {
          onCloseMobile()
          setPeek(false)
        }}
        title={showLabels ? undefined : item.label}
        className={({ isActive }) => itemClassName(isActive)}
      >
        <item.icon className="h-5 w-5 shrink-0" />
        {showLabels && <span className="truncate">{item.label}</span>}
        {/* A laptop's key for it; a phone has no keyboard to press it on. */}
        {showLabels && item.shortcut && (
          <kbd className="ml-auto hidden shrink-0 rounded border border-neutral-300 px-1.5 font-sans text-xs leading-5 text-neutral-500 md:inline">
            {ON_A_MAC ? '⌘K' : 'Ctrl K'}
          </kbd>
        )}
      </NavLink>
    )
  }

  function renderNav(showLabels: boolean) {
    return groups.map((group, index) => (
      <div key={group.label ?? `group-${index}`} className={index > 0 ? 'mt-4' : ''}>
        {group.label &&
          (showLabels ? (
            <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-neutral-500">{group.label}</p>
          ) : (
            // Collapsed rail: a divider stands in for the heading so the grouping survives.
            <div className="mx-3 mb-2 border-t border-neutral-200" aria-hidden="true" />
          ))}
        <div className="flex flex-col gap-1">{group.items.map((item) => renderItem(item, showLabels))}</div>
      </div>
    ))
  }

  // Talk to us, on every page (owner, 2026-12-21): at the foot of the menu, never a bubble over the page, so it can't
  // cover the till's Charge button. WhatsApp first; the sheet says Olalekan replies in under 2 hours.
  const talk = useTalkToUs()

  function renderTalkToUs(showLabels: boolean, closeMenuFirst: boolean) {
    if (!talk) return null
    return (
      <div className="border-t border-neutral-200 px-3 pt-2.5">
        <button
          type="button"
          onClick={() => {
            if (closeMenuFirst) onCloseMobile()
            talk.open()
          }}
          title={showLabels ? undefined : 'Talk to us'}
          aria-label={showLabels ? undefined : 'Talk to us'}
          className={`flex w-full items-center gap-3 rounded-lg border border-accent-200 bg-accent-50 text-left hover:bg-accent-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-700 ${
            showLabels ? 'min-h-12 px-2.5 py-1.5' : 'h-11 justify-center'
          }`}
        >
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent-700 text-white">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
          </span>
          {showLabels && (
            <span className="flex min-w-0 flex-col">
              <span className="text-sm font-semibold text-neutral-900">Talk to us</span>
              <span className="truncate text-xs text-neutral-600">Reply {REPLY_PROMISE}</span>
            </span>
          )}
        </button>
      </div>
    )
  }

  function renderFooter(showLabels: boolean) {
    const tenantLabel = client?.name ?? client?.identifier ?? ''
    return (
      <div className="border-t border-neutral-200 px-4 py-3">
        {showLabels ? (
          <p className="truncate text-xs font-medium text-neutral-500" title={tenantLabel}>
            {tenantLabel}
          </p>
        ) : (
          <div className="flex justify-center" title={tenantLabel}>
            <div className="h-2 w-2 rounded-full bg-neutral-300" />
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {/* Desktop sidebar. The outer box keeps the strip's place in the page; the panel inside opens over the page when
          it peeks, so the page never shifts sideways. */}
      <div
        className={`relative hidden shrink-0 transition-[width] duration-200 ease-out md:block ${collapsed ? 'md:w-20' : 'md:w-64'}`}
        onPointerEnter={(event) => {
          if (collapsed && event.pointerType === 'mouse') later(peek ? 0 : PEEK_OPEN_MS, true)
        }}
        onPointerLeave={(event) => {
          if (collapsed && event.pointerType === 'mouse') later(PEEK_CLOSE_MS, false)
        }}
        // A keyboard opens it too: tabbing into the strip, and Esc or tabbing out closes it.
        onFocus={(event) => {
          // Keyboard focus only: a mouse click focuses the icon too, and mustn't flash the panel open.
          if (collapsed && (event.target as HTMLElement).matches(':focus-visible')) {
            clearTimer()
            setPeek(true)
          }
        }}
        onBlur={(event) => {
          if (collapsed && !asideRef.current?.contains(event.relatedTarget as Node | null)) {
            clearTimer()
            setPeek(false)
          }
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && peek) {
            clearTimer()
            setPeek(false)
            ;(document.activeElement as HTMLElement | null)?.blur()
          }
        }}
      >
        <aside
          ref={asideRef}
          data-sidebar-peek={peek || undefined}
          className={`absolute inset-y-0 left-0 flex flex-col border-r border-neutral-200 bg-white transition-[width,box-shadow] duration-200 ease-out ${
            showLabels ? 'w-64' : 'w-20'
          } ${peek ? 'z-40 shadow-xl' : ''}`}
        >
          <div className="flex items-center justify-between gap-2 px-4 py-4">
            <Logo variant={showLabels ? 'full' : 'icon'} size={26} />
            <button
              type="button"
              onClick={onToggleCollapse}
              className="rounded-md p-1.5 text-neutral-500 hover:bg-neutral-100 hover:text-neutral-600"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Keep the menu open' : undefined}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          </div>
          <nav className="flex-1 overflow-x-hidden overflow-y-auto px-3 pb-3">{renderNav(showLabels)}</nav>
          {renderTalkToUs(showLabels, false)}
          {renderFooter(showLabels)}
        </aside>
      </div>

      {/* Mobile backdrop */}
      <div
        onClick={onCloseMobile}
        aria-hidden="true"
        className={`fixed inset-0 z-30 bg-neutral-900/40 transition-opacity duration-200 ease-out md:hidden ${
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0'
        }`}
      />

      {/* Mobile drawer */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-neutral-200 bg-white transition-transform duration-200 ease-out md:hidden ${
          mobileOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center px-4 py-4">
          <Logo variant="full" size={26} />
        </div>
        <nav className="flex-1 overflow-y-auto px-3 pb-3">{renderNav(true)}</nav>
        {renderTalkToUs(true, true)}
        {renderFooter(true)}
      </aside>
    </>
  )
}
