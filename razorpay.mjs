export function razorpayGateway({ key, secret, mode, request=fetch }) {
  if (!key || !secret) return null;
  if (!['test','live'].includes(mode) || !key.startsWith('rzp_'+mode+'_')) {
    throw new Error('Razorpay keys must match the configured payment mode.');
  }
  const authorization='Basic '+Buffer.from(key+':'+secret).toString('base64');
  const providerError=()=>Object.assign(new Error('Razorpay could not confirm this request. Retry the same bill.'),{ status:502 });
  async function api(path,method='GET',payload) {
    let response;
    try {
      response=await request('https://api.razorpay.com/v1'+path,{
        method,headers:{Authorization:authorization,'Content-Type':'application/json'},
        body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(10000)
      });
    } catch { throw providerError(); }
    if (!response.ok) throw providerError();
    try { return await response.json(); } catch { throw providerError(); }
  }
  function link(result) {
    let url;
    try { url=new URL(result.short_url); } catch { throw providerError(); }
    if (!/^plink_[a-zA-Z0-9]+$/.test(result.id) || url.protocol!=='https:' ||
      !['rzp.io','razorpay.com'].includes(url.hostname)) throw providerError();
    return {id:result.id,url:url.href};
  }
  async function validate(attempt,result) {
    if (result.id!==attempt.linkId || result.reference_id!==attempt.id ||
      result.amount!==attempt.amount || result.currency!=='INR') throw providerError();
    if (['cancelled','expired'].includes(result.status) && result.amount_paid===0) return {status:result.status};
    if (result.status!=='paid' || result.amount_paid!==attempt.amount) return {status:'pending'};
    const entry=result.payments?.find(item=>item.amount===attempt.amount&&item.status==='captured');
    if (!/^pay_[a-zA-Z0-9]+$/.test(entry?.payment_id) || !result.order_id) throw providerError();
    const paid=await api('/payments/'+entry.payment_id);
    if (paid.id!==entry.payment_id || paid.order_id!==result.order_id || paid.currency!=='INR' ||
      paid.amount!==attempt.amount || paid.status!=='captured' || paid.amount_refunded!==0) throw providerError();
    const methods={upi:'UPI',card:'Card'};
    return {status:'captured',paymentId:paid.id,method:Object.hasOwn(methods,paid.method)?methods[paid.method]:'Online'};
  }
  return {
    mode,
    async find(reference) {
      const response=await api('/payment_links?reference_id='+encodeURIComponent(reference));
      if (!Array.isArray(response.payment_links)) throw providerError();
      const found=response.payment_links.find(item=>item.reference_id===reference);
      return found?link(found):null;
    },
    async create(attempt) {
      return link(await api('/payment_links','POST',{
        amount:attempt.amount,currency:'INR',accept_partial:false,reference_id:attempt.id,
        expire_by:Math.floor(Date.now()/1000)+30*60,description:'Eromart bill',
        notify:{sms:false,email:false},reminder_enable:false
      }));
    },
    async status(attempt) { return validate(attempt,await api('/payment_links/'+attempt.linkId)); },
    async cancel(attempt) { return validate(attempt,await api('/payment_links/'+attempt.linkId+'/cancel','POST')); }
  };
}
