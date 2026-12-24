import {useMutation,useQueryClient} from '@tanstack/react-query';
import {useServerFn} from '@tanstack/react-start';
import {toast} from 'sonner';
import {pickupAction} from '@/lib/trip-actions';

export default function TripActions({booking:b,host=false,qr}) {
  const fn=useServerFn(pickupAction);
  const cache=useQueryClient();
  const mutation=useMutation({
    mutationFn:action=>fn({data:{action,id:b.id}}),
    onError:()=>toast.error('Could not update this trip. Check its status and try again.'),
    onSettled:()=>{for(const key of ['my-trips','rides','notifications'])cache.invalidateQueries({queryKey:[key]});}
  });
  const amount='₹'+(Number(b.price_per_seat || 0)+Number(b.late_fee || 0));
  function button(action,label,confirmText,secondary=false){
    return <button type="button" disabled={mutation.isPending}
      className={'w-full rounded-xl p-3 text-sm font-semibold disabled:opacity-50 '+(secondary?'border border-rose-200 text-rose-700':'bg-emerald-700 text-white')}
      onClick={()=>{if(!confirmText || window.confirm(confirmText))mutation.mutate(action);}}>{label}</button>;
  }
  if(b.ride_status==='completed'){
    if(b.payment_status==='paid') return <p className="font-semibold text-emerald-700">Settled ✓</p>;
    if(b.payment_status==='disputed') return <p>Non-payment reported. Automatic settlement paused.</p>;
    return <div className="space-y-2">
      {b.payment_status==='reported_paid' && <p>Passenger marked {amount} paid via {b.payment_method}.</p>}
      {host ? <>
        {button('received','Confirm Payment Received ('+amount+')','Confirm you received '+amount+'?')}
        {button('dispute','Report Non-Payment','Report this payment as missing?',true)}
      </> : b.payment_status!=='reported_paid' && <>
        {qr && <button type="button" className="py-2 font-semibold text-emerald-700" onClick={qr}>Show UPI QR</button>}
        {button('upi','I Paid '+amount+' (UPI)','Confirm you sent the payment via UPI?')}
        {button('cash','I Paid '+amount+' (Cash)','Confirm you handed over the cash?')}
      </>}
      <p className="text-xs text-slate-500">Settles 24 hours after completion unless reported. You can book or host another ride now.</p>
    </div>;
  }
  if(b.ride_status==='in_progress')return host?button('complete','Complete Ride','Have you reached the passenger’s drop-off?'):<p>Ride in progress</p>;
  if(!host)return b.heading?<button type="button" className="font-semibold text-emerald-700" onClick={()=>window.dispatchEvent(new CustomEvent('pickup-map',{detail:b.id}))}>Live Pickup Tracker</button>:<p>Waiting for your host to head to pickup.</p>;
  return b.heading?<div className="space-y-2">
    <p className="text-xs text-emerald-700">Heading to pickup · Keep Ridezy open for location sharing.</p>
    {button('board','Pillion Boarded · Start Ride','Is this passenger on board? Starting the ride ends pickup tracking.')}
    {button('absent','Pillion No-Show','Confirm the passenger did not arrive and release their seat?',true)}
  </div>:button('heading','Heading to Pickup','Share your location with this passenger until boarding or cancellation?');
}
