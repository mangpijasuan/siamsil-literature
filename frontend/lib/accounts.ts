/**
 * Whether Siamsil has working accounts. It does not yet: /signin and /signup only explain that (see AccountAvailability).
 * While this is false, the header, side menu, top bar and footer offer "My Workspace" (which works today, on this device)
 * instead of Sign in and Sign up, so the main call-to-action never leads to a page that cannot do what its label says.
 * Set it to true when sign-in exists; every place that reads it then shows Sign in and Sign up again.
 */
export const ACCOUNTS_AVAILABLE = false;
