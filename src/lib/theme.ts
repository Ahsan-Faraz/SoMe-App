// Light/dark theme. A member's own choice lives in localStorage per device ('some:theme'); "system"
// follows the OS. Without one, the page's default applies: each community's own (client feedback
// 261205, dark unless its admin picks another), learned on the first visit and kept per community
// so the next visit paints right at once; the site pages (login, join, the community list) follow
// the OS as before.
export type ThemeChoice = 'system' | 'light' | 'dark'

export const THEME_KEY = 'some:theme'
const DEFAULT_KEY = 'some:theme-default:'
export const THEME_COLORS = { light: '#fafafa', dark: '#111214' } as const

// The first path segments that are site pages, not communities (as the app's own routes).
const SITE_PAGES = ['', 'login', 'join', 'communities', 'platform', 'auth', 'open']

// Runs in <head> before first paint so the page never flashes the wrong theme. Kept in step with
// pageDefault and applyTheme below.
export const themeScript = `(function(){try{
var m=window.matchMedia('(prefers-color-scheme: dark)');
function choice(){var s=location.pathname.split('/')[1]||'';var c=localStorage.getItem('${THEME_KEY}');if(c==='light'||c==='dark'||c==='system')return c;
if(${JSON.stringify(SITE_PAGES)}.indexOf(s)>=0)return 'system';
c=localStorage.getItem('${DEFAULT_KEY}'+s);return c==='light'||c==='system'?c:'dark'}
function apply(){var c=choice();var d=c==='dark'||(c==='system'&&m.matches);
document.documentElement.dataset.theme=d?'dark':'light';
var e=document.getElementById('theme-color');
if(!e){e=document.createElement('meta');e.name='theme-color';e.id='theme-color';document.head.appendChild(e)}
e.content=d?'${THEME_COLORS.dark}':'${THEME_COLORS.light}'}
apply();m.addEventListener('change',apply);
}catch(e){}})()`

function isChoice(value: unknown): value is ThemeChoice {
  return value === 'light' || value === 'dark' || value === 'system'
}

function storedChoice(): ThemeChoice | null {
  try {
    const value = localStorage.getItem(THEME_KEY)
    return isChoice(value) ? value : null
  } catch {
    return null
  }
}

// The default of the page being shown: set by ThemeDefault on a community's pages.
let pageDefault: ThemeChoice | null = null

// What the picker shows: the member's own choice, else the page's default.
export function readTheme(): ThemeChoice {
  return storedChoice() ?? pageDefault ?? 'system'
}

const listeners = new Set<() => void>()

// For useSyncExternalStore: every picker and toggle on the page stays in step.
export function subscribeTheme(listener: () => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function isDark(): boolean {
  return document.documentElement.dataset.theme === 'dark'
}

function paint(choice: ThemeChoice): void {
  const dark = choice === 'dark' || (choice === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  const meta = document.getElementById('theme-color')
  if (meta instanceof HTMLMetaElement) meta.content = dark ? THEME_COLORS.dark : THEME_COLORS.light
  for (const listener of listeners) listener()
}

// The member picks a theme: kept on this device, and it wins over every community's default.
export function applyTheme(choice: ThemeChoice): void {
  try {
    localStorage.setItem(THEME_KEY, choice)
  } catch {}
  paint(choice)
}

// A community page tells the theme its default. Remembered for that community's next first paint,
// and shown now unless the member has their own choice.
export function setPageDefault(community: string, choice: ThemeChoice): void {
  pageDefault = choice
  try {
    if (localStorage.getItem(DEFAULT_KEY + community) !== choice) localStorage.setItem(DEFAULT_KEY + community, choice)
  } catch {}
  paint(storedChoice() ?? choice)
}
