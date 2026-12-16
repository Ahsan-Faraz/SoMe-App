import type { Json } from '@/lib/supabase/database.types'

// Likes and views on a profile (client feedback 261214), from public.profile_social / set_like.
// likes: the total. iLike / likesMe: someone else's profile. newLikes / newViews: your own only
// (0 elsewhere), counted since you last opened each list.
export type Social = { likes: number; iLike: boolean; likesMe: boolean; newLikes: number; newViews: number }

export function toSocial(data: Json | null): Social | null {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const num = (value: Json | undefined) => (typeof value === 'number' ? value : 0)
  return {
    likes: num(data.likes),
    iLike: data.i_like === true,
    likesMe: data.likes_me === true,
    newLikes: num(data.new_likes),
    newViews: num(data.new_views),
  }
}
