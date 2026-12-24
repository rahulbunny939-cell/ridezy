export const whatsappEvents = new Set(['request','accepted','cancelled']);
export const emailEvents = new Set(['request','accepted','time','cancelled','completed']);

export async function sendWhatsAppRideAlert(event, profile) {
  const env = process.env;
  if (!whatsappEvents.has(event) || !profile?.mobile_verified || profile.whatsapp_alerts === false ||
      !/^[6-9]\d{9}$/.test(profile.phone) || !env.WHATSAPP_ACCESS_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID) return;
  const name = event === 'request' ? env.WHATSAPP_REQUEST_TEMPLATE || 'ridezy_ride_request'
    : event === 'cancelled' ? env.WHATSAPP_CANCELLED_TEMPLATE || 'ridezy_ride_cancelled'
    : env.WHATSAPP_ACCEPTED_TEMPLATE || 'ridezy_ride_accepted';
  const response = await fetch('https://graph.facebook.com/' + (env.WHATSAPP_GRAPH_VERSION || 'v23.0') + '/' + env.WHATSAPP_PHONE_NUMBER_ID + '/messages', {
    method:'POST', signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+env.WHATSAPP_ACCESS_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:'91'+profile.phone,type:'template',
      template:{ name,language:{code:env.WHATSAPP_TEMPLATE_LANGUAGE || 'en_US'} }})
  });
  if (!response.ok) throw Error('WhatsApp delivery failed');
}

export async function SendEmail({to,subject,body}) {
  const {RESEND_API_KEY,RIDEZY_EMAIL_FROM} = process.env;
  if (!RESEND_API_KEY || !RIDEZY_EMAIL_FROM) return;
  const response = await fetch('https://api.resend.com/emails',{
    method:'POST',signal:AbortSignal.timeout(5000),
    headers:{Authorization:'Bearer '+RESEND_API_KEY,'Content-Type':'application/json'},
    body:JSON.stringify({from:'Ridezy <'+RIDEZY_EMAIL_FROM+'>', to:[to],subject,text:body})
  });
  if (!response.ok) throw Error('Email delivery failed');
}

export async function notify(db,{ userId,title,body,bookingId,rideId,event='app' }) {
  if (!userId) return;
  try {
    await db.entities.Notification.create({user_id:userId,title,body,event,read:false,
      booking_id:bookingId || '',ride_id:rideId || ''});
  } catch { console.warn('Ridezy bell delivery failed',event); }
  if (!emailEvents.has(event)) return;
  try {
    const [profile] = await db.entities.Profile.filter({user_id:userId});
    const jobs = [];
    if (whatsappEvents.has(event)) jobs.push(sendWhatsAppRideAlert(event,profile));
    if (profile?.email_alerts !== false) jobs.push((async()=>{
      const email = (await db.entities.User.get(userId))?.email;
      if (email) await db.integrations.Core.SendEmail({to:email,from_name:'Ridezy',subject:title,body});
    })());
    await Promise.all(jobs);
  } catch { console.warn('External ride alert failed', event); }
}

export const notifyMatchingAlerts = async (db, ride) => {
  try {
    const page = await db.entities.RideAlert.filter({}, { limit: 200 });
    const alerts = page.items ?? page;
    const from = (ride.from_location || "").toLowerCase();
    const to = (ride.to_location || "").toLowerCase();
    const landmarks = (ride.route_landmarks || "").toLowerCase();
    const matches = (needle, hay) => hay && needle && hay.includes(needle);
    for (const a of alerts) {
      const af = a.from_location.toLowerCase();
      const at = a.to_location.toLowerCase();
      const fromOk = !af || matches(af, from) || matches(af, landmarks);
      const toOk = !at || matches(at, to) || matches(at, landmarks);
      const dateOk = !a.date || a.date === ride.date;
      const vehicleOk = !a.vehicle_type || a.vehicle_type === ride.vehicle_type;
      if (fromOk && toOk && dateOk && vehicleOk) {
        await notify(db, {
          userId: a.user_id,
          title: "A ride matches your alert",
          body: `A new ${ride.vehicle_type} ride ${ride.from_location} → ${ride.to_location} on ${ride.date} matches your Ridezy alert.`,
          rideId: ride.id,
        });
      }
    }
  } catch {}
};
