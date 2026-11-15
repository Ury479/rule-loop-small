import type { NextConfig } from 'next';
const config: NextConfig = {
  output: 'standalone', poweredByHeader: false,
  outputFileTracingRoot: process.cwd(),
  experimental: {cpus: 2},
  serverExternalPackages: ['node:sqlite'],
  async headers() { return [{source:'/:path*',headers:[
    {key:'X-Robots-Tag',value:'noindex, nofollow'},
    {key:'X-Content-Type-Options',value:'nosniff'},
    {key:'Referrer-Policy',value:'no-referrer'},
    {key:'X-Frame-Options',value:'DENY'},
    {key:'Permissions-Policy',value:'camera=(), microphone=(), geolocation=()'}
  ]}]; }
};
export default config;
