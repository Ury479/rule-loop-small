export const siteUrl = process.env.SITE_URL || 'http://127.0.0.1:4179';
export const contactEmail = process.env.CONTACT_EMAIL || '';
export const enabled = process.env.WAITLIST_ENABLED === 'true' && Boolean(contactEmail);
export type Plan = 'free' | 'pro' | 'unsure';
export type Interval = 'monthly' | 'annual' | 'none';
