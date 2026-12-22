// Where the shared site files (data/, account.html, maint.js) are, seen from this build:
// '../' for the preview in /v2/, './' when the new site is the main address.
export const R: string = (import.meta.env.VITE_ROOT as string | undefined) ?? '../';
