/** @type {import('next').NextConfig} */
const nextConfig = { distDir: process.env.BUILD_DIR || (process.env.NODE_ENV === 'production' ? '.next-build' : '.next') };
module.exports = nextConfig;
