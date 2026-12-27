import { createFileRoute, redirect } from '@tanstack/react-router';
import LandingPage from '@/components/pages/LandingPage';
import { authQuery } from '@/lib/AuthContext';

const TITLE = 'Ridezy — Car & Bike Pooling Across India';
const DESCRIPTION = 'Share a car or bike with verified people on your route. Daily commutes, intercity rides, women-only rides, and 100% contact privacy across India.';

export const Route = createFileRoute('/')({
  beforeLoad: async ({ context }) => {
    if (typeof window === 'undefined') return;
    const { user } = await context.queryClient.ensureQueryData(authQuery);
    if (user) throw redirect({ to: '/find', replace: true });
  },
  head: () => ({
    meta: [
      { title: TITLE },
      { name: 'description', content: DESCRIPTION },
      { property: 'og:title', content: TITLE },
      { property: 'og:description', content: DESCRIPTION },
      { property: 'og:url', content: 'https://ridezy.live/' },
      { name: 'twitter:title', content: TITLE },
      { name: 'twitter:description', content: DESCRIPTION },
    ],
    links: [{ rel: 'canonical', href: 'https://ridezy.live/' }],
    scripts: [
      {
        type: 'application/ld+json',
        children: JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'WebApplication',
          name: 'Ridezy',
          url: 'https://ridezy.live/',
          applicationCategory: 'TravelApplication',
          operatingSystem: 'Web, Android, iOS',
          areaServed: 'IN',
          description: DESCRIPTION,
          publisher: {
            '@type': 'Organization',
            name: 'Ridezy',
            url: 'https://ridezy.live/',
            email: 'support@ridezy.live',
          },
        }),
      },
    ],
  }),
  component: LandingPage,
});
