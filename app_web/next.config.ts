import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  ...(process.env.NEXT_OUTPUT_STANDALONE === "true" ? { output: "standalone" } : {}),
  async redirects() {
    // Rutas de Flutter Web que cuentan con un destino equivalente y estable.
    return [
      { source: "/student-job-compare", destination: "/student-vacancies/compare", permanent: false },
      { source: "/student-job-detail/:id", destination: "/student-vacancies/:id", permanent: false },
      { source: "/student-company/:id", destination: "/student-vacancies/companies/:id", permanent: false },
      { source: "/student-application-detail/:id", destination: "/student-applications/:id", permanent: false },
      { source: "/student-profile-edit", destination: "/student-profile/edit", permanent: false },
      { source: "/student-profile-completion", destination: "/student-profile/completion", permanent: false },
      { source: "/student-profile-experience-projects/new", destination: "/student-profile/experience?new=project", permanent: false },
      { source: "/student-profile-experience-projects/:entry/edit", destination: "/student-profile/experience?entry=:entry", permanent: false },
      { source: "/student-profile-experience-projects", destination: "/student-profile/experience", permanent: false },
      { source: "/create-vacancy", destination: "/company-vacancies/new", permanent: false },
      { source: "/company-vacancies/:id/edit", destination: "/company-vacancies/:id", permanent: false },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: "frame-ancestors 'none'; object-src 'none'; base-uri 'self'",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
