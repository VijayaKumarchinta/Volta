import { z } from 'zod'
import { emptyImage, href, imageRef } from './common'
import type { FieldSpec } from './field-spec'

/** The contact details a new shop starts with. The dashboard reminds the owner until they are replaced. */
export const PLACEHOLDER_CONTACT = { phone: '+91 98765 43210', whatsapp: '919876543210', email: 'hello@vesenti.example' } as const

/** What visitors may see: a value that is still the placeholder is hidden, so nobody phones or messages a made-up number. */
export const publicContact = <T extends { phone: string; whatsapp: string; email: string }>(contact: T): T => ({
  ...contact,
  phone: contact.phone === PLACEHOLDER_CONTACT.phone ? '' : contact.phone,
  whatsapp: contact.whatsapp === PLACEHOLDER_CONTACT.whatsapp ? '' : contact.whatsapp,
  email: contact.email === PLACEHOLDER_CONTACT.email ? '' : contact.email,
})

const link = z.object({ label: z.string().trim().min(1).max(60), link: href })

export const headerGlobal = z.object({
  wordmark: z.string().trim().min(1).max(30).default('VESENTI'),
  searchPlaceholder: z.string().trim().max(60).default('Search …'),
  links: z.array(link).max(8).default([]),
})

export const announcementGlobal = z.object({
  enabled: z.boolean().default(true),
  intervalMs: z.number().int().min(2000).max(15000).default(4000),
  messages: z.array(z.object({ text: z.string().trim().min(1).max(140), link: href.default('') })).max(6).default([]),
})

export const trustGlobal = z.object({
  items: z
    .array(z.object({ icon: z.enum(['truck', 'return', 'shield', 'hallmark']), title: z.string().trim().min(1).max(40), text: z.string().trim().max(80).default(''), silverOnly: z.boolean().default(false) }))
    .max(6)
    .default([]),
})

export const footerGlobal = z.object({
  blurb: z.string().trim().max(300).default(''),
  columns: z.array(z.object({ heading: z.string().trim().min(1).max(40), links: z.array(link).max(10) })).max(4).default([]),
  social: z.array(z.object({ network: z.enum(['instagram', 'facebook', 'pinterest', 'youtube']), url: href })).max(6).default([]),
  tagline: z.string().trim().max(80).default(''),
  copyright: z.string().trim().max(120).default(''),
})

export const globalSchemas = {
  header: headerGlobal,
  announcement: announcementGlobal,
  trust: trustGlobal,
  footer: footerGlobal,
} as const
export type GlobalKey = keyof typeof globalSchemas

const linkFields: FieldSpec[] = [{ key: 'label', label: 'Label', type: 'text' }, { key: 'link', label: 'Link', type: 'link' }]

export const globalDefinitions: Record<GlobalKey, { label: string; description: string; fields: FieldSpec[] }> = {
  header: {
    label: 'Header & navigation',
    description: 'The wordmark and the links under it.',
    fields: [
      { key: 'wordmark', label: 'Wordmark', type: 'text' },
      { key: 'searchPlaceholder', label: 'Search box hint', type: 'text' },
      { key: 'links', label: 'Navigation links', type: 'list', itemLabel: 'Link', max: 8, itemTitleKey: 'label', newItem: () => ({ label: '', link: '/' }), fields: linkFields },
    ],
  },
  announcement: {
    label: 'Announcement bar',
    description: 'The slim bar above the header. Messages rotate.',
    fields: [
      { key: 'enabled', label: 'Show the bar', type: 'bool' },
      { key: 'intervalMs', label: 'Time per message (ms)', type: 'number' },
      { key: 'messages', label: 'Messages', type: 'list', itemLabel: 'Message', max: 6, itemTitleKey: 'text', newItem: () => ({ text: '', link: '' }), fields: [{ key: 'text', label: 'Text', type: 'text' }, { key: 'link', label: 'Link (optional)', type: 'link' }] },
    ],
  },
  trust: {
    label: 'Trust items',
    description: 'Shipping, returns and hallmark promises. Used by the trust bar, the footer and every product page. Only promise what you deliver.',
    fields: [
      {
        key: 'items', label: 'Items', type: 'list', itemLabel: 'Item', max: 6, itemTitleKey: 'title', newItem: () => ({ icon: 'truck', title: '', text: '', silverOnly: false }),
        fields: [
          { key: 'icon', label: 'Icon', type: 'select', options: [{ value: 'truck', label: 'Delivery truck' }, { value: 'return', label: 'Returns' }, { value: 'shield', label: 'Shield' }, { value: 'hallmark', label: 'Hallmark badge' }] },
          { key: 'title', label: 'Title', type: 'text' },
          { key: 'text', label: 'Short text', type: 'text' },
          { key: 'silverOnly', label: 'Show only on silver products', type: 'bool', hint: 'For promises that apply to silver pieces only, such as hallmarking. It then stays off other product pages.' },
        ],
      },
    ],
  },
  footer: {
    label: 'Footer',
    description: 'Footer text, link columns and social links.',
    fields: [
      { key: 'blurb', label: 'About text', type: 'textarea' },
      { key: 'columns', label: 'Link columns', type: 'list', itemLabel: 'Column', max: 4, itemTitleKey: 'heading', newItem: () => ({ heading: '', links: [] }), fields: [{ key: 'heading', label: 'Heading', type: 'text' }, { key: 'links', label: 'Links', type: 'list', itemLabel: 'Link', max: 10, itemTitleKey: 'label', newItem: () => ({ label: '', link: '/' }), fields: linkFields }] },
      { key: 'social', label: 'Social links', type: 'list', itemLabel: 'Link', max: 6, itemTitleKey: 'network', newItem: () => ({ network: 'instagram', url: '' }), fields: [{ key: 'network', label: 'Network', type: 'select', options: ['instagram', 'facebook', 'pinterest', 'youtube'].map((v) => ({ value: v, label: v[0]!.toUpperCase() + v.slice(1) })) }, { key: 'url', label: 'Page URL', type: 'link' }] },
      { key: 'tagline', label: 'Bottom-right line', type: 'text' },
      { key: 'copyright', label: 'Copyright line', type: 'text' },
    ],
  },
}

/** Small pieces of wording the shop shows that are not part of any page. One list drives the schema, defaults and admin form. */
export const labelSpecs = [
  { key: 'taxNote', group: 'Product page', label: 'Note under the price', text: 'Inclusive of all taxes' },
  { key: 'enquireButton', group: 'Product page', label: 'Enquiry button', text: 'Enquire on WhatsApp' },
  { key: 'enquireShort', group: 'Product page', label: 'Enquiry button on the sticky bar', text: 'Enquire' },
  { key: 'deliveryHeading', group: 'Product page', label: 'Delivery checker heading', text: 'Check delivery' },
  { key: 'pincodePlaceholder', group: 'Product page', label: 'Pincode box hint', text: 'Enter 6-digit pincode' },
  { key: 'notDeliverable', group: 'Product page', label: 'When a pincode is not served', text: 'Sorry, we do not deliver to this pincode yet.' },
  { key: 'clearFilters', group: 'Shop and search', label: 'Clear filters link', text: 'Clear all' },
  { key: 'noMatches', group: 'Shop and search', label: 'When filters match nothing', text: 'No pieces match your selected filters.' },
  { key: 'resetFilters', group: 'Shop and search', label: 'Reset filters button', text: 'Reset filters' },
  { key: 'noSearchResults', group: 'Shop and search', label: 'When a search finds nothing', text: 'No pieces matched your search.' },
  { key: 'viewAllCollections', group: 'Shop and search', label: 'Mobile menu: all collections link', text: 'View all collections' },
  { key: 'viewProduct', group: 'Home page and others', label: 'Featured idol button', text: 'VIEW PRODUCT' },
  { key: 'subscribeButton', group: 'Home page and others', label: 'Email signup button', text: 'SUBSCRIBE' },
  { key: 'subscribeThanks', group: 'Home page and others', label: 'After someone subscribes', text: 'Thank you. We’ll be in touch.' },
  { key: 'notFoundTitle', group: 'Page not found', label: 'Title', text: 'Page not found' },
  { key: 'notFoundText', group: 'Page not found', label: 'Message', text: 'The page you are looking for does not exist or has been moved.' },
  { key: 'notFoundButton', group: 'Page not found', label: 'Button', text: 'Return Home' },
  { key: 'addToCart', group: 'Cart and favorites', label: 'Add to cart button', text: 'Add to Cart' },
  { key: 'addedToCart', group: 'Cart and favorites', label: 'After an item is added', text: 'Added' },
  { key: 'soldOut', group: 'Cart and favorites', label: 'When a product is unavailable', text: 'Sold Out' },
  { key: 'addToFavorites', group: 'Cart and favorites', label: 'Add to favorites button', text: 'Add to Favorites' },
  { key: 'addedToFavorites', group: 'Cart and favorites', label: 'After a favorite is saved', text: 'Added to Favorites' },
  { key: 'removeFromFavorites', group: 'Cart and favorites', label: 'Remove favorite label', text: 'Remove from Favorites' },
  { key: 'buyNow', group: 'Cart and favorites', label: 'Buy now button', text: 'Buy Now' },
  { key: 'browseCollection', group: 'Cart and favorites', label: 'Empty cart/favorites action', text: 'Browse the collection' },
  { key: 'noFavoritesYet', group: 'Cart and favorites', label: 'When favorites are empty', text: 'No favorites yet. Tap the heart on any piece to add it to Favorites.' },
  { key: 'unavailableSaved', group: 'Cart and favorites', label: 'Saved piece no longer available', text: 'This saved piece is no longer available.' },
  { key: 'loadingFavorites', group: 'Cart and favorites', label: 'While favorites are loading', text: 'Loading favorites…' },
  { key: 'favoritesTitle', group: 'Cart and favorites', label: 'Favorites page title', text: 'Favorites' },
  { key: 'cartTitle', group: 'Cart and favorites', label: 'Cart page title', text: 'Your cart' },
  { key: 'viewFavorites', group: 'Cart and favorites', label: 'Cart footer: view favorites link', text: 'View favorites' },
  { key: 'checkoutNote', group: 'Cart and favorites', label: 'Cart summary note', text: 'Checkout and payment are not available in this preview.' },
] as const
export type LabelKey = (typeof labelSpecs)[number]['key']

const labels = z.object(Object.fromEntries(labelSpecs.map((l) => [l.key, z.string().trim().max(160).transform((v) => v || l.text).default(l.text)])) as Record<LabelKey, z.ZodDefault<z.ZodEffects<z.ZodString, string, string>>>)

export const siteSettings = z.object({
  brand: z.object({ name: z.string().trim().min(1).max(40).default('Vesenti'), tagline: z.string().trim().max(160).default(''), logo: imageRef.default(emptyImage()) }).default({}),
  contact: z.object({ phone: z.string().trim().max(30).default(''), email: z.string().trim().max(120).default(''), whatsapp: z.string().trim().max(20).default(''), address: z.string().trim().max(300).default('') }).default({}),
  commerce: z.object({
    /** "enquiry": product pages show an enquiry button, no cart. "shop": reserved for the checkout phase. */
    mode: z.enum(['enquiry', 'shop']).default('enquiry'),
    enquiryMessage: z.string().trim().max(300).default('Hi, I’m interested in {product} ({price}).'),
  }).default({}),
  delivery: z.object({
    mode: z.enum(['all', 'list']).default('all'),
    etaMinDays: z.number().int().min(1).max(30).default(3),
    etaMaxDays: z.number().int().min(1).max(30).default(5),
    pincodes: z.array(z.string().regex(/^[1-9]\d{5}$/)).max(5000).default([]),
    shippingText: z.string().trim().max(600).default(''),
  }).default({}),
  labels: labels.default({}),
  seo: z.object({ titleSuffix: z.string().trim().max(60).default(' — Vesenti'), defaultDescription: z.string().trim().max(300).default(''), defaultImage: imageRef.default(emptyImage()) }).default({}),
})
export type SiteSettings = z.infer<typeof siteSettings>

/** The "Business info" form in the admin: everything the storefront reads from settings. Saved immediately (no draft). */
export const settingsDefinition: { label: string; description: string; fields: FieldSpec[] } = {
  label: 'Business info',
  description: 'Your shop name, contact details and delivery promises. Changes go live as soon as you save.',
  fields: [
    {
      key: 'brand', label: 'Shop', type: 'group',
      fields: [
        { key: 'name', label: 'Shop name', type: 'text', hint: 'Shown in the loading screen, footer and browser tab.' },
        { key: 'tagline', label: 'Tagline', type: 'text', hint: 'A short line describing the shop. Used for search engines when no description is set.' },
      ],
    },
    {
      key: 'contact', label: 'Contact details', type: 'group',
      fields: [
        { key: 'phone', label: 'Phone', type: 'text', hint: 'Shown in the header and footer as a tap-to-call link.' },
        { key: 'whatsapp', label: 'WhatsApp number', type: 'text', hint: 'With country code, e.g. 919876543210. Powers every "Enquire on WhatsApp" button; the buttons are hidden while this is empty.' },
        { key: 'email', label: 'Email', type: 'text' },
        { key: 'address', label: 'Address', type: 'textarea', hint: 'Shown in the footer. Leave empty to hide.' },
      ],
    },
    {
      key: 'commerce', label: 'Enquiries', type: 'group',
      fields: [{ key: 'enquiryMessage', label: 'WhatsApp message', type: 'textarea', hint: 'What the customer\'s message starts with. {product} and {price} are filled in automatically.' }],
    },
    {
      key: 'delivery', label: 'Delivery', type: 'group',
      fields: [
        { key: 'etaMinDays', label: 'Fastest delivery (working days)', type: 'number' },
        { key: 'etaMaxDays', label: 'Slowest delivery (working days)', type: 'number' },
        { key: 'shippingText', label: 'Shipping & returns text', type: 'textarea', hint: 'Shown under "Shipping" on every product page.' },
      ],
    },
    {
      key: 'seo', label: 'Search engines', type: 'group',
      fields: [
        { key: 'titleSuffix', label: 'Title ending', type: 'text', hint: 'Added to page titles, e.g. "— Vesenti".' },
        { key: 'defaultDescription', label: 'Default description', type: 'textarea', hint: 'Used where a page has no description of its own.' },
      ],
    },
  ],
}

/** The "Text & labels" form: the small messages and button names that are not part of a page. Saved with the settings. */
export const labelsDefinition: { label: string; description: string; fields: FieldSpec[] } = {
  label: 'Text & labels',
  description: 'Button names and short messages around the shop, such as the "Not found" page or the delivery checker. Leave a box empty to go back to the standard wording.',
  fields: [
    {
      key: 'labels', label: 'Wording', type: 'group',
      fields: labelSpecs.map((l) => ({ key: l.key, label: `${l.group}: ${l.label}`, type: 'text' as const, hint: `Standard wording: ${l.text}` })),
    },
  ],
}
