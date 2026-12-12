import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Stops `next dev` writing AGENTS.md; agent rules for this repo are our own.
  agentRules: false,
  experimental: { agentUpgrade: false },
  async redirects() {
    return [{ source: "/", destination: "/en", permanent: false }];
  },
  turbopack: { root: import.meta.dirname },
};

export default nextConfig;
