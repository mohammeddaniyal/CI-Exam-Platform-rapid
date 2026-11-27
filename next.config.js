/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/api/reports/[submissionId]': ['./signature.png', './public/brand/logo.png'],
  },
};

module.exports = nextConfig;
