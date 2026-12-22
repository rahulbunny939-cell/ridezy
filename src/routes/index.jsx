import { createFileRoute, redirect } from '@tanstack/react-router';
import LandingPage from '@/components/pages/LandingPage';
import { authQuery } from '@/lib/AuthContext';

export const Route = createFileRoute('/')({
  ssr: false,
  beforeLoad: async ({context}) => {
    const {user}=await context.queryClient.ensureQueryData(authQuery);
    if (user) throw redirect({to:'/find',replace:true});
  },
  component: LandingPage,
});
