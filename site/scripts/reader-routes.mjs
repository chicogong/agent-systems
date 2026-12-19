// Keep old entry points usable without advertising unavailable downloads.
export function readerRoutes(pdfPublished) {
  const redirects = [{ source: '/favicon.ico', destination: '/favicon.svg', permanent: false }]
  if (!pdfPublished) redirects.push({ source: '/pdf', destination: '/downloads', permanent: false })
  return { cleanUrls: true, redirects }
}
