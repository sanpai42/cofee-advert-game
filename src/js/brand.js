// CoFee brand: tokens from cofee-web's src/index.css, Latte from
// cofee-super-admin's LatteCat.tsx, copy and links from cofee.life.

import logoMark from '../assets/logo-mark.svg';
import wordmarkWhite from '../assets/wordmark-white.svg';

export const LOGO_MARK_SVG = logoMark;
// The wordmark's letters ship in light grey (#D1D3D4); on our deep green they read better white.
export const WORDMARK_SVG = wordmarkWhite.replace(/#D1D3D4/g, '#FFFFFF');

export const C = {
  primary1: '#f5fcf8',
  primary2: '#e6f6ee',
  primary3: '#daf2e6',
  primary4: '#b2e3cb',
  primary5: '#05a557',
  primary6: '#05954e',
  primary7: '#048446',
  primary8: '#036334',
  primary9: '#024a27',
  primary10: '#023a1e',
  logo: '#00a657',
  yellow2: '#fdf3d3',
  yellow4: '#f9e08b',
  yellow5: '#f7d668',
  yellow6: '#f5cd47',
  yellow7: '#d0ae3c',
  yellow8: '#ae9232',
  red1: '#feeceb',
  red5: '#f6655a',
  red6: '#f44336',
  red8: '#ad3026',
  neutral10: '#262626',
  neutral8: '#595959',
  neutral6: '#bfbfbf',
  // Latte's cup, as CupAvatar draws it at the CoFee green hue (151).
  cup: 'hsl(151 55% 55%)',
  cupRim: 'hsl(151 50% 45%)',
  cupHandle: 'hsl(151 55% 50%)',
  cupShade: 'hsl(151 50% 42%)',
  coffee: '#6b4226',
  foam: '#c8a27a'
};

// LatteCatFace's paths (viewBox 0 0 40 20), reused verbatim so the in-game
// Latte is the same cat that peeks over ledges in the admin app.
export const LATTE = {
  head: 'M7 20V12Q7 8.5 8.5 6.5L9 1.5L14.5 5Q20 3.5 25.5 5L31 1.5L31.5 6.5Q33 8.5 33 12V20Z',
  pawL: 'M2 20Q2 16.5 5 16.5Q8 16.5 8 20Z',
  pawR: 'M32 20Q32 16.5 35 16.5Q38 16.5 38 20Z',
  earL: 'M10.2 4L13 5.8L10.6 7.4Z',
  earR: 'M29.8 4L27 5.8L29.4 7.4Z',
  stripes: 'M18 5.2V7.2M20 4.9V7.6M22 5.2V7.2'
};

export const LINKS = {
  site: 'https://cofee.life/',
  demo: 'https://cofee.life/contact-us/',
  ios: 'https://apps.apple.com/app/cofee/id6448616508',
  android: 'https://play.google.com/store/apps/details?id=cofee.life.app'
};

export const COPY = {
  hook: "Use CoFee so you don't have to chase after your students :)",
  sub: 'Remind, collect and track fees, automatically.',
  timeoutHook: 'Chasing fees is exhausting.',
  stats: [
    ['2000+', 'Institutes'],
    ['₹500 Cr+', 'Fees collected'],
    ['6 Lakh+', 'Students']
  ]
};

// Feature tabs on the endcard. Wording follows cofee.life's own feature list.
export const FEATURES = [
  {
    id: 'remind',
    tab: 'Reminders',
    title: 'Automated reminders',
    body: 'Payment links and reminders go out on WhatsApp and SMS for you.'
  },
  {
    id: 'pay',
    tab: 'Payments',
    title: 'Pay any way',
    body: 'Parents pay by UPI, debit or credit card, in full or in installments.'
  },
  {
    id: 'receipt',
    tab: 'Receipts',
    title: 'Instant receipts',
    body: 'Customised receipts the moment a payment lands, online or offline.'
  },
  {
    id: 'track',
    tab: 'Tracking',
    title: 'Real-time tracking',
    body: 'See who has paid and who is due across every batch and branch.'
  }
];

// The tags students wear while they're dodging, and what they read once paid.
export const DUE_TAGS = ['FEE DUE', 'UNPAID', '₹2,400 DUE', 'OVERDUE', 'PENDING', 'LATE FEE', '₹1,199 DUE', 'DUE TODAY', 'UNPAID', '3 MO DUE'];
export const PAID_TAG = 'PAID ✓';
