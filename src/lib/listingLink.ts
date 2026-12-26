/**
 * Shared listing links: build and parse `/location/<id>`, plus page SEO text.
 * Kept free of React Native imports so unit tests run under node.
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const SITE_NAME = 'Parkaboo';

/** Same share image as search SEO (`public/og-image.png`). */
const OG_IMAGE = {
  path: '/og-image.png',
  width: 1200,
  height: 630,
  alt: 'Parkaboo: Find parking near you. Get the app on Google Play (QR code to the app listing).',
} as const;

type Param = string | string[] | undefined;

function firstParam(value?: string | string[]): string | undefined {
  if (Array.isArray(value)) return value[0];
  return value || undefined;
}

/** Listing id from a route or URL path segment, or null when missing / not a UUID. */
export function parseListingId(id?: Param): string | null {
  const raw = firstParam(id)?.trim();
  if (!raw || !UUID_RE.test(raw)) return null;
  return raw.toLowerCase();
}

/** Path for a listing details link (`/location/<id>`). */
export function listingPath(id: string): string {
  return `/location/${id}`;
}

/** `https://<host>/location/<id>`, the link that opens the website or the installed app. */
export function buildListingShareUrl(origin: string, id: string): string {
  return `${origin.replace(/\/+$/, '')}${listingPath(id)}`;
}

export function listingDocumentTitle(name?: string | null): string {
  const title = name?.trim();
  return title ? `${title} | ${SITE_NAME}` : `Listing | ${SITE_NAME}`;
}

/** Kept under ~160 characters so search engines show it whole. */
export function listingDocumentDescription(name?: string | null): string {
  const title = name?.trim();
  if (!title) {
    return 'See rates, open spots, hours, and reviews for this parking listing on Parkaboo.';
  }
  const full = `Parking at ${title}. See rates, open spots, hours, and reviews on Parkaboo.`;
  if (full.length <= 160) return full;
  return `Parking at ${title}. See rates, open spots, and reviews.`;
}

export type ListingSeo = {
  title: string;
  description: string;
  canonical: string;
  image: string;
  imageWidth: number;
  imageHeight: number;
  imageAlt: string;
};

/** Title, description, canonical link and share image for Listing details. */
export function listingSeo(
  origin: string,
  listing: { id: string; name?: string | null } | null
): ListingSeo {
  const base = origin.replace(/\/+$/, '');
  const name = listing?.name ?? null;
  const canonical = listing ? `${base}${listingPath(listing.id)}` : `${base}/location`;
  return {
    title: listingDocumentTitle(name),
    description: listingDocumentDescription(name),
    canonical,
    image: `${base}${OG_IMAGE.path}`,
    imageWidth: OG_IMAGE.width,
    imageHeight: OG_IMAGE.height,
    imageAlt: OG_IMAGE.alt,
  };
}
