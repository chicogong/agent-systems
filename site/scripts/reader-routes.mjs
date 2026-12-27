// Keep old entry points usable without advertising unavailable downloads.
export function readerRoutes(pdfPublished) {
  const redirects = [{ source: '/favicon.ico', destination: '/favicon.svg', permanent: false }]
  if (!pdfPublished) redirects.push({ source: '/pdf', destination: '/downloads', permanent: false })
  const headers = [
    {
      source: '/(.*)',
      headers: [
        { key: 'X-Content-Type-Options', value: 'nosniff' },
        { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
        { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' }
      ]
    },
    {
      source: '/assets/chunks/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }]
    },
    {
      source: '/assets/figures/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }]
    },
    {
      source: '/assets/share/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }]
    },
    {
      source: '/audio/(.*)',
      headers: [{ key: 'Cache-Control', value: 'public, max-age=86400, stale-while-revalidate=604800' }]
    }
  ]
  return { cleanUrls: true, redirects, headers }
}
