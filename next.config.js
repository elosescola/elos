/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '10mb',
      // Adicionar o domínio de produção aqui quando o Vercel estiver configurado.
      // Ex: 'elos-web.vercel.app' ou o domínio customizado.
      allowedOrigins: [
        'localhost:3000',
        process.env.NEXT_PUBLIC_APP_URL
          ? new URL(process.env.NEXT_PUBLIC_APP_URL).host
          : '',
      ].filter(Boolean),
    },
  },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: '*.supabase.co' },
    ],
  },
}

module.exports = nextConfig
