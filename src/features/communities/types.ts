// A community's default colour scheme (client feedback 261205); 'system' follows the phone.
export type ColorScheme = 'dark' | 'light' | 'system'
export const COLOR_SCHEMES: readonly ColorScheme[] = ['dark', 'light', 'system']

export type Community = {
  id: string
  site: string // the domain's world it belongs to (lib/sites.ts); its logins are this site's
  slug: string // unique inside its site
  name: string
  // The start page (/{community}), set by the community admin: headline, subheadline, image, info text.
  title: string // the headline: startTitle, or the name when that is empty
  startTitle: string // '' = use the name
  headline: string // the subheadline
  about: readonly string[] // the info text, one entry per paragraph
  heroSrc: string
  heroUploaded: boolean // heroSrc is the admin's own image, not the built-in picture
  // The second image, beside the info text on wide screens and below it on phones (client feedback
  // 261205): the admin's own, or the built-in picture.
  aboutSrc: string
  aboutUploaded: boolean
  colorScheme: ColorScheme // what a visitor sees until they pick light or dark themselves
  listed: boolean // visible on the main domain's /communities for logins that aren't members (261123)
  // The community application (A25): the admin's four texts (one above each part of the screen,
  // client feedback 261204; '' = none), and what it asks for.
  applicationTexts: [string, string, string, string]
  requires: { image: boolean; text: boolean; names: boolean; identity: boolean }
  welcomeMessage: string // posted to a new member on approval (client feedback 261204); '' = none
  directJoin: boolean // an application is approved as it's sent, with no images (client 261102)
  requireAge18: boolean // sign-up asks "I am 18 or older" (D31)
  keepApplicationImages: boolean // approved applications keep their images (261115); else deleted on decision
  privacyVersion: string // the privacy text members agree to at sign-up (D32)
  ownTerms: boolean // the admin wrote terms of use here (client feedback 261219); the text: getLegalTexts
  domain: string | null // the community's own domain (D30); null = the platform path only
  stateLabels: [string, string, string] // the admin records' 3 numbered "profile states"; '' = unused
}
