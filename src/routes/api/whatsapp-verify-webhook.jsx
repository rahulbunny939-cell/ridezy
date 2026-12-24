import { createFileRoute } from '@tanstack/react-router';

export const Route = createFileRoute('/api/whatsapp-verify-webhook')({
  server:{handlers:{
    GET:({request})=>{
      const params = new URL(request.url).searchParams;
      const token = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
      if (!token || params.get('hub.mode') !== 'subscribe' || token !== params.get('hub.verify_token'))
        return new Response('Forbidden',{status:403});
      return new Response(params.get('hub.challenge'));
    },
    POST:async ({request})=>(await import('@/lib/whatsapp.server')).receiveWhatsApp(request)
  }}
});
