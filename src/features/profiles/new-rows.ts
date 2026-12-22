// Which rows of your likes or visitors list were new, kept in this tab while you look at a profile you
// opened from it (SocialList shows them grey again when you come back).

type Kind = 'likes' | 'views'

// The new rows' ids, and when you last opened a profile from the list.
export const newRowsKey = (community: string, kind: Kind) => `social-new:${community}:${kind}`
export const openedKey = (community: string, kind: Kind) => `${newRowsKey(community, kind)}:opened`

// Your own profile shows: forget both lists (client feedback 261219).
export function forgetNewRows(community: string) {
  for (const kind of ['likes', 'views'] as const) {
    sessionStorage.removeItem(newRowsKey(community, kind))
    sessionStorage.removeItem(openedKey(community, kind))
  }
}
