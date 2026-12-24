import type { NextConfig } from 'next'

const config: NextConfig = {
  poweredByHeader: false,
  headers: async () => [
    {
      source: '/:path*',
      headers: [
        // A lender must not be able to show this checker inside its own page.
        { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        // The lender-check and complaint sites do not need to know where the borrower came from.
        { key: 'Referrer-Policy', value: 'same-origin' },
      ],
    },
  ],
}

export default config
