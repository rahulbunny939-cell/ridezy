import {paymentWindowOpen} from './settlement.js';
import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireUser } from './auth-middleware';
import { notify, notifyStaff } from './ride-events.server';
import { countCompletedRide } from './reputation.server';

export const pickupAction = createServerFn({method:'POST'}).middleware([requireUser])
.validator(z.object({ id:z.string().uuid(), action:z.enum(['heading','board','absent','complete','received','dispute','cash','upi','ping']),
  lat:z.number().min(-90).max(90).optional(), lng:z.number().min(-180).max(180).optional(), timestamp:z.number().optional() }))
.handler(async ({data,context})=>{
  const {db,user,client} = context;
  const b = await db.entities.Booking.get(data.id);
  const action = data.action;
  const rider = ['cash','upi'].includes(action);
  if (!b || b.status !== 'accepted' || user.id !== (rider ? b.created_by_id : b.driver_id)) throw Error('Booking unavailable');
  const ride = await db.entities.Ride.get(b.ride_id);
  if (!ride || ride.created_by_id !== b.driver_id || ride.status === 'closed') throw Error('Ride closed');
  const state = b.ride_status || 'scheduled';
  const clear = { heading:false,host_lat:null,host_lng:null,host_live_at:null,eta_minutes:null };
  const peer = rider ? b.driver_id : b.created_by_id;
  const send = (title,body,event='app') => notify(db,{userId:peer,title,body,event,bookingId:b.id,rideId:ride.id});
  const write = async fields => {
    const {data:row,error} = await client.from('bookings').update({fields}).eq('id',b.id)
      .eq('updated_date',b.updated_date).eq('fields->>status','accepted').select('id').maybeSingle();
    if (error || !row) throw Error('Booking changed. Refresh and try again.');
  };
  if (action==='heading' && state==='scheduled' && !b.heading) {
    await write({...clear,heading:true});
    await send('Heading to Pickup','Your host is on the way. Tap for the live map.','heading');
  } else if (action==='ping' && state==='scheduled' && b.heading) {
    if (![data.lat,data.lng,data.timestamp].every(Number.isFinite) || Math.abs(Date.now()-data.timestamp)>30000) return false;
    const p = ride.route_stops?.[b.pickup_index];
    const lat = p?.lat ?? ride.start_lat, lng = p?.lng ?? ride.start_lng;
    let minutes = b.eta_minutes ?? null;
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      try {
        const res = await fetch('https://router.project-osrm.org/route/v1/driving/'+data.lng+','+data.lat+';'+lng+','+lat+'?overview=false',
          {signal:AbortSignal.timeout(4000)});
        const seconds = (await res.json()).routes?.[0]?.duration;
        if (Number.isFinite(seconds)) minutes = Math.round(seconds/60);
      } catch { /* retain last known estimate */ }
    }
    await write({host_lat:data.lat,host_lng:data.lng,host_live_at:new Date(data.timestamp).toISOString(),eta_minutes:minutes});
  } else if (action==='board' && state==='scheduled' && b.heading) {
    await write({...clear,ride_status:'in_progress'});
    await send('Ride started','Your host confirmed boarding. Safe travels!');
  } else if (action==='absent' && state==='scheduled' && b.heading) {
    if (await context.changeSegment(ride,'cancel',b)!=='ok') throw Error('Cannot cancel');
    await db.entities.Booking.update(b.id,{...clear,no_show:true});
    await db.entities.Profile.updateMany({user_id:peer},{$inc:{no_show_count:1}});
    await send('Pillion no-show','The host marked this pickup as missed. The seat was released.');
  } else if (action==='complete' && state==='in_progress') {
    await write({...clear,ride_status:'completed',completed_at:new Date().toISOString()});
    // The ride is already complete, so a failed count must not look like a failed ride.
    await countCompletedRide(db,b.driver_id,b.created_by_id).catch(()=>console.warn('Could not count a completed ride'));
    await send('Ride completed','Review payment in My Trips within 24 hours.','completed');
  } else if (paymentWindowOpen(b) && ['received','dispute','cash','upi'].includes(action)) {
    if (rider && b.payment_status==='reported_paid') throw Error('Already reported');
    const status = rider ? 'reported_paid' : action==='received' ? 'paid' : 'disputed';
    await write({payment_status:status,...(rider ? { payment_method:action,said_paid_at:new Date().toISOString() } : {}),
      ...(status==='disputed' ? {disputed_at:new Date().toISOString()} : {}),
      ...(status==='paid' ? {settled_at:new Date().toISOString()} : {})});
    await send(rider?'Payment marked sent':status==='paid'?'Payment received':'Non-payment reported',
      rider?'Confirm receipt in My Trips.':status==='paid'?'Your ride is settled.':'This payment won\'t settle by itself. Ridezy will check it and tell you both.');
    if (status==='disputed') await notifyStaff(db,['admin'],'Payment problem',(b.driver_name || 'A host')+' says a payment didn\'t arrive.');
  } else throw Error('Invalid trip action');
  return true;
});
