// "?back=" lets a screen return to where it was opened from (a chat, group info…).
// Only paths inside the current community are accepted, never another site.
export function backFrom(value: string | string[] | undefined, community: string, fallback: string): string {
  const back = Array.isArray(value) ? value[0] : value
  return back?.startsWith(`/${community}/`) && !back.startsWith('//') ? back : fallback
}

// A path with "?back=", for a screen to return to. A back link longer than this is dropped (a long
// chain of linked profiles): Back then goes to the screen's usual place.
const BACK_MAX = 1000
export function withBack(path: string, back: string): string {
  return back.length > BACK_MAX ? path : `${path}?back=${encodeURIComponent(back)}`
}
