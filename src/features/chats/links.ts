import { withBack } from '@/lib/back'

// A DM button: opens the DM with that person. The DM page goes to the existing DM, or starts one on
// the first message (open_dm), so a profile needs no extra lookup to show the button.
// back: the profile it is on, so the DM's Back returns there (client feedback 261219); Chats without it.
export function dmHref(community: string, userId: string, back?: string): string {
  const path = `/${community}/chats/dm/${userId}`
  return back ? withBack(path, back) : path
}
