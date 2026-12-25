/** What an invitation says and where it leads. The picture public/invite-qr.png holds the same address: change both together. */
export const INVITE_URL = "https://siamsil.org/literature";
export const INVITE_TITLE = "Siamsil Literature";
export const INVITE_TEXT = "Have a look at Siamsil: a free Zomi dictionary, translation and Bible.";

const message = encodeURIComponent(`${INVITE_TEXT} ${INVITE_URL}`);

/** Opens the phone's own messages or email app. The visitor picks who gets it; Siamsil never sees the name, number or address. */
export const INVITE_SMS = `sms:?&body=${message}`;
export const INVITE_EMAIL = `mailto:?subject=${encodeURIComponent(INVITE_TITLE)}&body=${message}`;
