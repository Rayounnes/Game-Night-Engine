// The host console's silent copy of the TV: /screen?apercu=1. It shows the same public
// screen but never makes a sound, so only the real TV is heard in the room.
export const isTvPreview = new URLSearchParams(window.location.search).get('apercu') === '1'
