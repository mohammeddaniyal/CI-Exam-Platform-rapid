const { PHASE_DEVELOPMENT_SERVER } = require('next/constants');

/** @type {(phase: string) => import('next').NextConfig} */
module.exports = (phase) => ({
  // Keep development chunks separate from production `.next` builds to avoid webpack runtime collisions
  distDir: phase === PHASE_DEVELOPMENT_SERVER ? '.next-dev' : '.next',
  reactStrictMode: true,
  outputFileTracingIncludes: {
    '/api/reports/[submissionId]': [
      './public/images/signatures/sign-daniyal.png',
      './public/images/signatures/sign-sachin.png',
      './public/brand/logo.png',
      './public/brand/logo-wordmark-navy.png',
    ],
  },
});
