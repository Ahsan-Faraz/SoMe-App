'use server'

import { updateTag } from 'next/cache'
import { isBool, isRecord } from '@/lib/guards'
import { t } from '@/lib/i18n'
import { LEGAL_TEXT_MAX, START_ABOUT_MAX, START_PARAGRAPHS_MAX, START_SUBTITLE_MAX, START_TITLE_MAX } from '@/lib/limits'
import { deleteStartImage } from '@/lib/supabase/private-files'
import { createClient } from '@/lib/supabase/server'
import { communityTag, getCommunity, type LegalTexts } from './queries'
import { COLOR_SCHEMES, type ColorScheme } from './types'

export type SettingsResult = { error: string } | undefined

// What the community admin sets on the settings screen. Required profile fields stay in the builder.
// stateLabels: the names of the three "profile state" columns of the member list (D24); '' hides one.
// age18: sign-up asks "I am 18 or older". keepImages: an approved application keeps its images.
export type CommunitySettings = {
  applicationTexts: [string, string, string, string] // the application screen's texts 1-4 (client feedback 261204)
  welcomeMessage: string // posted to a new member on approval (client feedback 261204); '' = none
  colorScheme: ColorScheme // what visitors see until they pick light or dark (client feedback 261205)
  image: boolean
  text: boolean
  names: boolean
  directJoin: boolean
  age18: boolean
  keepImages: boolean
  stateLabels: [string, string, string]
}

const APPLICATION_TEXT_MAX = 4000 // communities.application_text, application_text_2..4, welcome_message
const STATE_LABEL_MAX = 40 // communities.state_label_1..3

// Community settings (client feedback 261102): one RPC, save_community_settings, which checks the
// community admin. The community row is cached for days, so its tag is cleared here.
export async function saveCommunitySettingsAction(slug: string, settings: CommunitySettings): Promise<SettingsResult> {
  if (
    !isRecord(settings) ||
    !Array.isArray(settings.applicationTexts) ||
    settings.applicationTexts.length !== 4 ||
    !settings.applicationTexts.every((text) => typeof text === 'string' && text.length <= APPLICATION_TEXT_MAX) ||
    typeof settings.welcomeMessage !== 'string' ||
    !COLOR_SCHEMES.includes(settings.colorScheme) ||
    settings.welcomeMessage.length > APPLICATION_TEXT_MAX ||
    ![settings.image, settings.text, settings.names, settings.directJoin, settings.age18, settings.keepImages].every(isBool) ||
    !Array.isArray(settings.stateLabels) ||
    settings.stateLabels.length !== 3 ||
    !settings.stateLabels.every((label) => typeof label === 'string' && label.trim().length <= STATE_LABEL_MAX)
  ) {
    return { error: t.settings.invalid }
  }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { error } = await supabase.rpc('save_community_settings', {
    p_community: community.id,
    p_settings: {
      application_text: settings.applicationTexts[0],
      application_texts: settings.applicationTexts.slice(1),
      welcome_message: settings.welcomeMessage,
      color_scheme: settings.colorScheme,
      require_app_image: settings.image,
      require_app_text: settings.text,
      require_app_names: settings.names,
      direct_join: settings.directJoin,
      require_age_18: settings.age18,
      keep_application_images: settings.keepImages,
      state_labels: settings.stateLabels.map((label) => label.trim()),
    },
  })
  if (error) return { error: error.code === '42501' ? t.settings.notAllowed : t.common.error }
  updateTag(communityTag(community))
}

// The start page (client guide 261123): headline (empty = the community's name), subheadline,
// info text (paragraphs split on empty lines) and image. image: left out keeps the current one, null
// goes back to the built-in picture, a path is a file the admin has just uploaded (uploadStartImage).
// aboutImage: the second image (client feedback 261205), the same way.
// listed: shown on the main domain's community list (/communities) to logins that aren't members.
export type CommunityStartPage = { title: string; headline: string; about: string; listed: boolean; image?: string | null; aboutImage?: string | null }

export async function saveCommunityStartAction(slug: string, start: CommunityStartPage): Promise<SettingsResult> {
  if (!isRecord(start) || typeof start.title !== 'string' || typeof start.headline !== 'string' || typeof start.about !== 'string' || !isBool(start.listed)) {
    return { error: t.settings.invalid }
  }
  const about = splitParagraphs(start.about)
  const image = start.image
  const aboutImage = start.aboutImage
  const isImage = (value: unknown) => value === undefined || value === null || typeof value === 'string'
  if (
    start.title.trim().length > START_TITLE_MAX ||
    start.headline.trim().length > START_SUBTITLE_MAX ||
    about.length > START_PARAGRAPHS_MAX ||
    about.join('').length > START_ABOUT_MAX ||
    !isImage(image) ||
    !isImage(aboutImage)
  ) {
    return { error: t.settings.startTooLong }
  }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('save_start_page', {
    p_community: community.id,
    p_start: {
      title: start.title,
      headline: start.headline,
      about,
      listed: start.listed,
      ...(image === undefined ? {} : { image }),
      ...(aboutImage === undefined ? {} : { about_image: aboutImage }),
    },
  })
  if (error) return { error: error.code === '42501' ? t.settings.notAllowed : error.code === '22001' ? t.settings.startTooLong : t.common.error }
  for (const path of data ?? []) deleteStartImage(path)
  updateTag(communityTag(community))
}

// The community's own terms of use and privacy terms (client feedback 261219); '' = the default page.
// The database gives a changed privacy text a new version to agree to at sign-up.
export async function saveLegalTextsAction(slug: string, texts: LegalTexts): Promise<SettingsResult> {
  if (!isRecord(texts) || typeof texts.terms !== 'string' || typeof texts.privacy !== 'string') return { error: t.settings.invalid }
  if (texts.terms.length > LEGAL_TEXT_MAX || texts.privacy.length > LEGAL_TEXT_MAX) return { error: t.legal.tooLong }
  const community = await getCommunity(slug)
  if (!community) return { error: t.common.error }

  const { error } = await (await createClient()).rpc('save_legal_texts', { p_community: community.id, p_terms: texts.terms, p_privacy: texts.privacy })
  if (error) return { error: error.code === '42501' ? t.settings.notAllowed : error.code === '22001' ? t.legal.tooLong : t.common.error }
  updateTag(communityTag(community))
}

const splitParagraphs = (text: string) =>
  text
    .split(/\n\s*\n/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
