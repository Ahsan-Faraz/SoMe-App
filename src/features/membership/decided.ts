// Applications approved in this tab. A list of applications keeps the pages it loaded while scrolling,
// and only its first page comes back fresh, so it drops these itself when it shows again.
const decided = new Set<string>()

export const markDecided = (applicationId: string | null) => void (applicationId && decided.add(applicationId))
export const isDecided = (applicationId: string | null) => applicationId !== null && decided.has(applicationId)
