const { PHASE_DEVELOPMENT_SERVER } = require('next/constants');

/** @type {(phase: string) => import('next').NextConfig} */
module.exports = (phase) => ({
  // Keep development chunks separate from production `.next` builds to avoid webpack runtime collisions
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/api/reports/[submissionId]': [
      './signature.png',
      './public/brand/logo.png',
      './public/brand/logo-wordmark-navy.png',
    ],
  },
});
