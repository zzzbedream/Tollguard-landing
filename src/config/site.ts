/**
 * Page copy and feature flags. Everything the page says comes from here, so the guardrail tests
 * in tests/unit/site-config.test.ts can check it in one place: no URLs or repository links, and
 * x402 / sBTC / USDCx always written with their exact casing (never CSS-uppercased).
 */

/** Enables header theme inversion over light sections when a light-background logo is provided. */
export const HAS_LIGHT_LOGO = false;

/** Optional agent-to-agent escrow protocol name appended to ecosystem strip 03. */
export const ESCROW_PROTOCOL_NAME: string | null = null;

export const SITE = {
  name: 'Tollguard',
  title: 'Tollguard — The payment gate for AI agents',
  description:
    'Open-source x402 middleware on Stacks. Turn agent traffic into real sBTC & USDCx utility.',
  locale: 'en',
  logoAlt: 'Tollguard',
  skipLink: 'Skip to content',
} as const;

export interface NavItem {
  readonly label: string;
  readonly href: `#${string}`;
}

export const NAV_ITEMS: readonly NavItem[] = [
  { label: 'PROTOCOL', href: '#protocol' },
  { label: 'ECOSYSTEM', href: '#ecosystem' },
  { label: 'ABOUT US', href: '#about' },
];

export const CONTACT_CTA: NavItem = { label: 'CONTACT US', href: '#contact' };

export const NAV_COPY = {
  navLabel: 'Main',
  menuButton: 'MENU',
} as const;

export const HERO = {
  heading: 'THE PAYMENT GATE FOR AI AGENTS.',
  scrollCue: 'SCROLL // x402 PROTOCOL',
  descriptor:
    'Open-source x402 middleware on Stacks. Turn agent traffic into real sBTC & USDCx utility.',
} as const;

export interface Figure {
  /** Shown with rolling digits; the same text is the accessible value. */
  readonly value: string;
  readonly label: string;
  readonly text: string;
}

export const MANIFESTO = {
  label: 'WHY NOW // AGENT TRAFFIC',
  statement:
    'AI agents don’t sign contracts or wait for invoices. They pay for each request, the moment they make it.',
  body: 'Tollguard puts a price on the routes you choose, settles every payment in sBTC on Stacks, and releases exactly one response per payment.',
  figuresLabel: 'Tollguard in four numbers',
} as const;

export const FIGURES: readonly Figure[] = [
  {
    value: '402',
    label: 'PAYMENT REQUIRED',
    text: 'The HTTP status your API answers with a price until the agent pays.',
  },
  {
    value: '1:1',
    label: 'PAYMENT TO RESPONSE',
    text: 'Every payment unlocks exactly one response.',
  },
  {
    value: '0',
    label: 'PAID RESPONSES CACHED',
    text: 'Paid content never sits in a shared cache or CDN.',
  },
  { value: '2', label: 'FRAMEWORK ADAPTERS', text: 'Express and Hono middleware.' },
];

export interface Step {
  readonly index: string;
  readonly title: string;
  readonly text: string;
  /** The lines of the HTTP exchange this step adds, set in monospace. */
  readonly transcript: readonly string[];
}

export const HOW_IT_WORKS = {
  label: 'HOW IT WORKS // x402',
  heading: 'One request. One price. One response.',
  intro:
    'The whole exchange runs over plain HTTP: no accounts to open, no API keys to issue, no invoices to chase.',
  stepsLabel: 'The x402 exchange, step by step',
} as const;

export const STEPS: readonly Step[] = [
  {
    index: '01',
    title: 'Request',
    text: 'An agent calls one of your priced routes, like any other client.',
    transcript: ['→ GET /v1/quotes HTTP/1.1', '  Accept: application/json'],
  },
  {
    index: '02',
    title: 'Price',
    text: 'Tollguard answers 402 Payment Required with an offer: the price, the asset and the network.',
    transcript: [
      '← 402 Payment Required',
      '  PAYMENT-REQUIRED: <offer>',
      '    250 sats · sBTC · Stacks',
    ],
  },
  {
    index: '03',
    title: 'Pay',
    text: 'The agent signs a payment in sBTC and sends the same request again, with the payment attached.',
    transcript: ['→ GET /v1/quotes HTTP/1.1', '  PAYMENT-SIGNATURE: <signed Stacks payment>'],
  },
  {
    index: '04',
    title: 'Release',
    text: 'Tollguard settles the payment on Stacks and releases exactly one response. A replayed payment is refused.',
    transcript: [
      '← 200 OK',
      '  PAYMENT-RESPONSE: <settlement receipt>',
      '  Cache-Control: private, no-store',
    ],
  },
];

export interface SettlementState {
  readonly code: string;
  readonly label: string;
  readonly meaning: string;
  readonly icon: 'pending' | 'settled' | 'blocked';
}

export interface Guarantee {
  readonly index: string;
  readonly title: string;
  readonly summary: string;
  readonly detail: string;
  readonly code?: readonly string[];
  readonly states?: readonly SettlementState[];
}

export const GUARANTEES_SECTION = {
  label: '[01] PRODUCTION GUARANTEES',
  heading: 'Built for independent APIs.',
} as const;

export const GUARANTEES: readonly Guarantee[] = [
  {
    index: '01',
    title: '1:1 Response Lock',
    summary: 'Each payment unlocks exactly one response',
    detail:
      'Every x402 payment yields a single-use receipt bound to one request. Tollguard verifies the receipt before your handler runs and consumes it when the response is served. A retry with the same idempotency key returns the original response; a replayed receipt is refused.',
    code: [
      'receipt: single-use, bound to one request',
      'retry + same Idempotency-Key → original response',
      'replayed receipt → 409 Conflict',
    ],
  },
  {
    index: '02',
    title: 'Zero Cache Leakage',
    summary: 'Paid content isn’t leaked through caches',
    detail:
      'Paid responses are marked private and are never stored by shared caches or CDNs, so one agent’s payment can’t serve content to another. Free metadata stays cacheable as usual.',
    code: ['Cache-Control: private, no-store', 'CDN: paid routes bypass the edge cache'],
  },
  {
    index: '03',
    title: 'Clear Settlement',
    summary: 'Settlement status is always clear in sBTC & USDCx',
    detail:
      'Each paid request moves through deterministic Stacks settlement states, so your API and the paying agent always agree on where a payment stands. Payments settle in sBTC today; USDCx support is on the roadmap.',
    states: [
      {
        code: '402',
        label: 'PENDING',
        meaning: 'Payment required or awaiting confirmation',
        icon: 'pending',
      },
      {
        code: '200',
        label: 'SETTLED',
        meaning: 'Settled on Stacks; the response is released',
        icon: 'settled',
      },
      {
        code: '409',
        label: 'REPLAY BLOCKED',
        meaning: 'Receipt already used; nothing is served twice',
        icon: 'blocked',
      },
    ],
  },
];

export const ECOSYSTEM_SECTION = {
  heading: 'Closing the seller-side gap on Stacks.',
  tag: 'Stacks-Native Data Providers → LATAM API Businesses',
  listLabel: 'Where Tollguard sits in the Stacks agent economy',
} as const;

export interface EcosystemStrip {
  readonly index: string;
  readonly role: string;
  readonly name: string | null;
  readonly isHighlighted: boolean;
  readonly badge?: string;
}

/** The three strips, with strip 03 naming the escrow protocol once it is confirmed. */
export function ecosystemStrips(
  escrowName: string | null = ESCROW_PROTOCOL_NAME,
): readonly EcosystemStrip[] {
  const confirmedEscrow = escrowName?.trim() ? escrowName.trim() : null;
  return [
    { index: '01', role: 'BUYER SPENDING', name: 'AgentPay', isHighlighted: false },
    {
      index: '02',
      role: 'SELLER MIDDLEWARE',
      name: 'TOLLGUARD',
      isHighlighted: true,
      badge: 'SELLER GATE',
    },
    { index: '03', role: 'AGENT-TO-AGENT ESCROW', name: confirmedEscrow, isHighlighted: false },
  ];
}

export const ECOSYSTEM_STRIPS = ecosystemStrips();

/** Mono label shown above a strip's name, e.g. "01 · BUYER SPENDING". */
export function stripLabel(strip: EcosystemStrip): string {
  return `${strip.index} · ${strip.role}`;
}

/** Full strip text as the brief writes it, e.g. "01 · BUYER SPENDING — AgentPay". */
export function stripText(strip: EcosystemStrip): string {
  return strip.name ? `${stripLabel(strip)} — ${strip.name}` : stripLabel(strip);
}

export interface UseCase {
  readonly index: string;
  /** What each payment buys, e.g. "PER QUOTE". */
  readonly unit: string;
  readonly title: string;
  readonly text: string;
}

export const USE_CASES_SECTION = {
  label: 'WHO IT’S FOR // SELLERS',
  heading: 'Any API an agent would pay to call.',
  listLabel: 'Use cases',
} as const;

export const USE_CASES: readonly UseCase[] = [
  {
    index: '01',
    unit: 'PER QUOTE',
    title: 'Market data APIs',
    text: 'Price feeds, order books and on-chain analytics, sold one call at a time.',
  },
  {
    index: '02',
    unit: 'PER CALL',
    title: 'LATAM fintech APIs',
    text: 'FX rates, payment status and credit signals for agents, without onboarding each one.',
  },
  {
    index: '03',
    unit: 'PER COMPLETION',
    title: 'AI inference endpoints',
    text: 'Charge for each completion, embedding or image before the response leaves your servers.',
  },
  {
    index: '04',
    unit: 'PER RECORD',
    title: 'Research datasets',
    text: 'Let agents buy the one record they need instead of a yearly license.',
  },
  {
    index: '05',
    unit: 'PER QUERY',
    title: 'Stacks-native data providers',
    text: 'Turn indexes, explorers and oracles into paid endpoints, settled on the chain they already serve.',
  },
];

export interface FaqItem {
  /** Stable slug for the trigger and panel ids. */
  readonly id: string;
  readonly question: string;
  readonly answer: string;
}

export const FAQ_SECTION = {
  label: 'QUESTIONS // x402, sBTC & USDCx',
  heading: 'Before you put a price on your API.',
} as const;

export const FAQ_ITEMS: readonly FaqItem[] = [
  {
    id: 'x402',
    question: 'What is x402?',
    answer:
      'An open payment protocol built on the HTTP status 402 Payment Required. A server answers a request with a price; the client pays and sends the request again with proof of payment.',
  },
  {
    id: 'assets',
    question: 'Which assets can agents pay with?',
    answer:
      'sBTC today, settled on Stacks; USDCx is on the roadmap. Every payment reports a clear settlement state, so your API and the agent always agree on where it stands.',
  },
  {
    id: 'integration',
    question: 'Do I have to change my API?',
    answer:
      'No. Tollguard runs as middleware in front of the routes you choose to price. Every other route keeps working exactly as it does today.',
  },
  {
    id: 'replay',
    question: 'What stops a payment from being used twice?',
    answer:
      'Each payment yields a single-use receipt bound to one request. Tollguard consumes it when the response is served, and a replayed receipt is refused.',
  },
  {
    id: 'caching',
    question: 'Can paid responses leak through a CDN?',
    answer:
      'No. Paid responses are sent with Cache-Control: private, no-store, so shared caches and CDNs never keep a copy. Free metadata stays cacheable as usual.',
  },
  {
    id: 'open-source',
    question: 'Is Tollguard open source?',
    answer: 'Yes. Tollguard is open-source x402 middleware for Stacks.',
  },
];

export const ABOUT_SECTION = {
  label: '[02] ABOUT US',
  heading: 'Open infrastructure for the agent economy.',
  body: 'We build open-source middleware on Stacks so independent data providers and LATAM API businesses can monetize AI agent traffic in sBTC and USDCx safely in production.',
} as const;

export const CONTACT_FORM = {
  heading: 'CONTACT US // ASK YOUR QUESTIONS',
  subject: 'Tollguard inquiry',
  requiredHint: '(required)',
  optionalHint: '(optional)',
  fields: {
    name: { label: 'Name', placeholder: 'Your name', autocomplete: 'name' },
    email: { label: 'Email', placeholder: 'you@company.com', autocomplete: 'email' },
    project: { label: 'API or project', placeholder: 'Project name', autocomplete: 'organization' },
    question: {
      label: 'Questions about x402, sBTC, or USDCx integration',
      placeholder: 'Write your question here...',
    },
  },
  honeypotLabel: 'Leave this field empty',
  submit: 'SEND INQUIRY',
  successTitle: '200 · INQUIRY RECEIVED',
  successFallback: 'Thanks. We’ll reply by email.',
} as const;

export const FOOTER = {
  attribution: 'Built on Stacks · Settled in sBTC · Supported by the Stacks Endowment',
} as const;
