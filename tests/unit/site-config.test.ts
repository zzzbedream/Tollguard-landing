import * as site from '../../src/config/site';
import {
  CONTACT_CTA,
  ECOSYSTEM_STRIPS,
  ESCROW_PROTOCOL_NAME,
  GUARANTEES,
  HAS_LIGHT_LOGO,
  NAV_ITEMS,
  ecosystemStrips,
  stripText,
} from '../../src/config/site';

/** Every string reachable from the module's exports (copy, labels, flags' names excluded). */
function allStrings(value: unknown, seen = new Set<unknown>()): string[] {
  if (typeof value === 'string') return [value];
  if (value === null || typeof value !== 'object' || seen.has(value)) return [];
  seen.add(value);
  return Object.values(value).flatMap((child) => allStrings(child, seen));
}

const COPY = allStrings(site);

describe('site copy guardrails', () => {
  it('collects the page copy', () => {
    expect(COPY.length).toBeGreaterThan(30);
  });

  it('contains no URLs, repository links or clone instructions', () => {
    const forbidden = /https?:\/\/|www\.|github|gitlab|git\s+clone|\.git\b/i;
    expect(COPY.filter((text) => forbidden.test(text))).toEqual([]);
  });

  it('writes x402, sBTC and USDCx with their exact casing', () => {
    const canonical = new Map([
      ['x402', 'x402'],
      ['sbtc', 'sBTC'],
      ['usdcx', 'USDCx'],
    ]);
    const miscased = COPY.flatMap((text) =>
      [...text.matchAll(/x402|sbtc|usdcx/gi)]
        .map(([token]) => token)
        .filter((token) => canonical.get(token.toLowerCase()) !== token),
    );
    expect(miscased).toEqual([]);
  });

  it('never mentions toll booths, barriers, cars or shields', () => {
    expect(COPY.filter((text) => /toll\s*booth|barrier|\bcars?\b|shield/i.test(text))).toEqual([]);
  });

  it('makes no production claim while the app runs on Stacks testnet', () => {
    expect(COPY.filter((text) => /\bproduction\b/i.test(text))).toEqual([]);
  });

  // Naming a supporter on the page needs its written approval first.
  it('claims no Stacks Endowment support until it is approved in writing', () => {
    expect(COPY.filter((text) => /endowment/i.test(text))).toEqual([]);
    expect(site.FOOTER.attribution).toBe('Built on Stacks · Settled in sBTC');
  });
});

describe('protocol copy matches the app', () => {
  const transcript = site.STEPS.flatMap((step) => step.transcript);

  it('shows the x402 v2 exchange with its three payment headers', () => {
    expect(transcript).toEqual(
      expect.arrayContaining([
        '  PAYMENT-REQUIRED: <offer>',
        '  PAYMENT-SIGNATURE: <signed Stacks payment>',
        '  PAYMENT-RESPONSE: <settlement receipt>',
      ]),
    );
    expect(transcript.filter((line) => line.includes('X-PAYMENT'))).toEqual([]);
  });

  it('prices the call in sats of sBTC, the one asset the app settles today', () => {
    expect(transcript).toContain('    250 sats · sBTC · Stacks');
    expect(transcript.filter((line) => line.includes('USDCx'))).toEqual([]);
  });

  // Only the labels naming the topics list USDCx as a subject; every other mention says it is
  // coming, because the app settles sBTC only for now.
  it('mentions USDCx only in topic labels or as roadmap', () => {
    const labels = new Set<string>([
      site.FAQ_SECTION.label,
      site.CONTACT_FORM.fields.question.label,
    ]);
    const mentions = COPY.filter((text) => text.includes('USDCx') && !labels.has(text));
    expect(mentions.length).toBeGreaterThan(0);
    expect(mentions.filter((text) => !/roadmap/i.test(text))).toEqual([]);
  });

  // The app has no idempotency key: a confirmed purchase whose delivery is pending resumes once,
  // and any later attempt is refused with 409 PAYMENT_REPLAY.
  it('describes the replay rule the app enforces', () => {
    expect(COPY.filter((text) => /idempoten/i.test(text))).toEqual([]);
    expect(GUARANTEES[0]?.code).toEqual([
      'receipt: single-use, bound to one request',
      'confirmed, not delivered → resume once',
      'replayed receipt → 409 Conflict',
    ]);
  });

  // The app answers 402 only with the price. While a payment awaits confirmation it answers 202,
  // with Location and Retry-After.
  it('reports a payment awaiting confirmation as 202, the status the app answers', () => {
    expect(GUARANTEES[2]?.states?.find(({ label }) => label === 'PENDING')).toEqual({
      code: '202',
      label: 'PENDING',
      meaning: 'Payment accepted; awaiting confirmation on Stacks',
      icon: 'pending',
    });
  });

  it('counts the framework adapters the app ships', () => {
    expect(site.FIGURES.at(-1)).toEqual({
      value: '2',
      label: 'FRAMEWORK ADAPTERS',
      text: 'Express and Hono middleware.',
    });
  });
});

describe('navigation', () => {
  it('links to in-page sections only, each once', () => {
    const hrefs = [...NAV_ITEMS, CONTACT_CTA].map((item) => item.href);
    expect(hrefs).toEqual(['#protocol', '#ecosystem', '#about', '#contact']);
    expect(new Set(hrefs).size).toBe(hrefs.length);
  });

  it('uses the brief’s labels', () => {
    expect(NAV_ITEMS.map((item) => item.label)).toEqual(['PROTOCOL', 'ECOSYSTEM', 'ABOUT US']);
    expect(CONTACT_CTA.label).toBe('CONTACT US');
  });
});

describe('guarantees', () => {
  it('lists the three guarantees in order with their summaries', () => {
    expect(GUARANTEES.map(({ index, title, summary }) => [index, title, summary])).toEqual([
      ['01', '1:1 Response Lock', 'Each payment unlocks exactly one response'],
      ['02', 'Zero Cache Leakage', 'Paid content isn’t leaked through caches'],
      ['03', 'Clear Settlement', 'Settlement status is always clear in sBTC'],
    ]);
  });

  it('shows the cache directive and the settlement states', () => {
    expect(GUARANTEES[1]?.code).toContain('Cache-Control: private, no-store');
    expect(GUARANTEES[2]?.states?.map(({ code, label }) => `${code} · ${label}`)).toEqual([
      '202 · PENDING',
      '200 · SETTLED',
      '409 · REPLAY BLOCKED',
    ]);
  });
});

describe('ecosystem strips', () => {
  it('keeps the light logo and escrow name off until they are confirmed', () => {
    expect(HAS_LIGHT_LOGO).toBe(false);
    expect(ESCROW_PROTOCOL_NAME).toBeNull();
  });

  it('labels the strips as in the brief, highlighting Tollguard', () => {
    expect(ECOSYSTEM_STRIPS.map(stripText)).toEqual([
      '01 · BUYER SPENDING — AgentPay',
      '02 · SELLER MIDDLEWARE — TOLLGUARD',
      '03 · AGENT-TO-AGENT ESCROW',
    ]);
    expect(ECOSYSTEM_STRIPS.filter((strip) => strip.isHighlighted).map((s) => s.badge)).toEqual([
      'SELLER GATE',
    ]);
  });

  it('appends the escrow protocol name once it is set', () => {
    expect(stripText(ecosystemStrips('Nayori')[2]!)).toBe('03 · AGENT-TO-AGENT ESCROW — Nayori');
  });

  it('treats a blank escrow name as unset', () => {
    expect(ecosystemStrips('   ')[2]?.name).toBeNull();
  });
});
