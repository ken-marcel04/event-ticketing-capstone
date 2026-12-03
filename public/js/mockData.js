// Published events for the website. Drafts stay in the file so the public list
// can be checked, and they are filtered out before a page sees them.
// Prices are whole kobo. 250000 is ₦2,500.

const SEED = [
  {
    id: 'evt-lagos-food',
    organizerId: 'organizer-1',
    title: 'Lagos Food Festival',
    description: 'Street kitchens, a tasting hall and a long table dinner on the TBS grounds.',
    city: 'Lagos',
    venue: 'TBS',
    startsAt: '2026-11-28T10:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-food-tasting', name: 'Tasting', priceCents: 250000, capacity: 200, sold: 20 },
      { id: 'tier-food-table', name: 'Long table', priceCents: 1200000, capacity: 40, sold: 0 },
    ],
  },
  {
    id: 'evt-lagos-tech',
    organizerId: 'organizer-1',
    title: 'Lagos Tech Meetup',
    description: 'Short talks on shipping reliable products, followed by time to compare notes.',
    city: 'Lagos',
    venue: 'Yaba Hub',
    startsAt: '2026-12-05T17:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-tech-general', name: 'General', priceCents: 500000, capacity: 100, sold: 40 },
      { id: 'tier-tech-vip', name: 'VIP', priceCents: 1500000, capacity: 20, sold: 18 },
    ],
  },
  {
    id: 'evt-abuja-jazz',
    organizerId: 'organizer-1',
    title: 'Abuja Jazz Night',
    description: 'A live quartet and a late set in Transcorp Hall.',
    city: 'Abuja',
    venue: 'Transcorp Hall',
    startsAt: '2026-12-05T20:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-jazz-general', name: 'General', priceCents: 800000, capacity: 80, sold: 12 },
    ],
  },
  {
    id: 'evt-draft-jazz',
    organizerId: 'organizer-1',
    title: 'Draft Jazz Rehearsal',
    description: 'A private rehearsal. It is not on the public list.',
    city: 'Lagos',
    venue: 'Private Room',
    startsAt: '2026-12-05T18:00:00.000Z',
    status: 'draft',
    tiers: [
      { id: 'tier-draft-general', name: 'General', priceCents: 100000, capacity: 10, sold: 0 },
    ],
  },
  {
    id: 'evt-soldout-symphony',
    organizerId: 'organizer-1',
    title: 'Sold Out Symphony',
    description: 'An orchestra night at Muson Centre. Every seat has already been taken.',
    city: 'Lagos',
    venue: 'Muson Centre',
    startsAt: '2026-12-18T18:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-symphony', name: 'General', priceCents: 700000, capacity: 4, sold: 4 },
    ],
  },
  {
    id: 'evt-calabar-boat',
    organizerId: 'organizer-1',
    title: 'Calabar Boat Parade',
    description: 'An evening on the marina with three seats left in the only tier.',
    city: 'Calabar',
    venue: 'Marina',
    startsAt: '2026-12-27T16:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-calabar-general', name: 'General', priceCents: 1000000, capacity: 3, sold: 0 },
    ],
  },
  {
    id: 'evt-ph-art',
    organizerId: 'organizer-1',
    title: 'Port Harcourt Art Fair',
    description: 'Galleries, open studios and a weekend pass. The day pass is sold out.',
    city: 'Port Harcourt',
    venue: 'Exhibition Centre',
    startsAt: '2027-02-14T09:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-ph-day', name: 'Day pass', priceCents: 650000, capacity: 40, sold: 40 },
      { id: 'tier-ph-weekend', name: 'Weekend', priceCents: 900000, capacity: 50, sold: 10 },
    ],
  },
  {
    id: 'evt-ibadan-books',
    organizerId: 'organizer-1',
    title: 'Ibadan Book Fair',
    description: 'Readings and a small press market in the city library. General admission is sold out.',
    city: 'Ibadan',
    venue: 'City Library',
    startsAt: '2027-03-03T08:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-ibadan-general', name: 'General', priceCents: 400000, capacity: 3, sold: 3 },
      { id: 'tier-ibadan-student', name: 'Student', priceCents: 200000, capacity: 30, sold: 5 },
    ],
  },
  {
    id: 'evt-cedar',
    organizerId: 'organizer-1',
    title: 'Cedar Showcase',
    description: 'An afternoon of new work at City Hall, sharing a start time with Amber Showcase.',
    city: 'Kano',
    venue: 'City Hall',
    startsAt: '2027-04-01T12:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-cedar-general', name: 'General', priceCents: 450000, capacity: 10, sold: 4 },
    ],
  },
  {
    id: 'evt-amber',
    organizerId: 'organizer-1',
    title: 'Amber Showcase',
    description: 'New music in the same hall and at the same time as Cedar Showcase.',
    city: 'Kano',
    venue: 'City Hall',
    startsAt: '2027-04-01T12:00:00.000Z',
    status: 'published',
    tiers: [
      { id: 'tier-amber-general', name: 'General', priceCents: 450000, capacity: 40, sold: 0 },
    ],
  },
  {
    id: 'evt-rehearsal',
    organizerId: 'organizer-1',
    title: 'Unticketed Rehearsal',
    description: 'A closed rehearsal. No tickets are on sale yet.',
    city: 'Lagos',
    venue: 'National Theatre',
    startsAt: '2027-05-01T15:00:00.000Z',
    status: 'published',
    tiers: [],
  },
];

export function createSeedEvents() {
  return structuredClone(SEED);
}
