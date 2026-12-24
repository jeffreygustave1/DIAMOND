import {testBillingConfigured,stripeSignatureValid,readBoundedRaw,SANDBOX_EVENTS,json} from "../_billing.js";

export async function onRequestPost({request,env}){
  // No live event is accepted by this staged sandbox-only implementation.
  if(!testBillingConfigured(env)||new URL(request.url).origin!==env.ROYES_BILLING_TEST_ORIGIN)return json({error:"Sandbox webhook disabled."},503);
  try{
    const raw=await readBoundedRaw(request);
    if(!raw||!await stripeSignatureValid(raw,request.headers.get("stripe-signature")||"",env.ROYES_BILLING_TEST_WEBHOOK_SECRET))
      return json({error:"Webhook signature could not be verified."},400);
    const event=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));
    if(event.livemode!==false||!/^evt_[A-Za-z0-9]+$/.test(event.id||"")||!Number.isSafeInteger(event.created)||event.created<=0)
      return json({error:"Only valid Stripe sandbox events are accepted."},400);
    if(!SANDBOX_EVENTS.has(event.type))return json({received:true,ignored:true});
    const existing=await env.DB.prepare("SELECT id FROM premium_stripe_events WHERE id=?").bind(event.id).first();
    if(existing)return json({received:true,duplicate:true});
    // The private billing service resolves the latest Stripe subscription, invoice/charge/risk mapping
    // using a restricted test-only Stripe key. Never activate from a client's return URL or a webhook field alone.
    const resolution=await env.ROYES_BILLING_TEST.fetch("https://royes-billing-test-internal/v1/resolve",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({eventId:event.id,eventType:event.type,subjectId:String(event.data?.object?.id||"").slice(0,150)})
    });
    if(!resolution.ok)return json({error:"Could not verify subscription state."},503);
    const verified=await resolution.json();
    if(verified.ignored===true)return json({received:true,ignored:true});
    if(verified.livemode!==false||verified.priceId!==env.ROYES_BILLING_TEST_PRICE
       ||!/^[0-9a-f-]{36}$/i.test(verified.intentId||"")||!/^sub_[A-Za-z0-9]+$/.test(verified.subscriptionId||"")
       ||!/^cs_test_[A-Za-z0-9]+$/.test(verified.sessionId||"")
       ||!["clear","blocked"].includes(verified.risk))return json({error:"Could not verify the expected sandbox subscription."},400);
    const mapped=await env.DB.prepare("SELECT id,user_id,price_id,session_id,provider_subscription_id FROM premium_checkout_intents WHERE id=?").bind(verified.intentId).first();
    if(!mapped||mapped.price_id!==verified.priceId||mapped.session_id!==verified.sessionId
       ||(mapped.provider_subscription_id&&mapped.provider_subscription_id!==verified.subscriptionId))return json({error:"No matching server-owned sandbox checkout."},400);
    const riskEvent=["charge.refunded","charge.dispute.created","radar.early_fraud_warning.created"].includes(event.type);
    const paidThrough=Date.parse(verified.paidThrough),active=verified.status==="active"&&verified.paid===true&&Number.isFinite(paidThrough)&&paidThrough>Date.now()&&verified.risk==="clear"&&!riskEvent;
    const status=active?"active":(verified.risk==="blocked"||riskEvent?"revoked":"inactive");
    const now=new Date().toISOString(),until=Number.isFinite(paidThrough)?new Date(paidThrough).toISOString():now;
    // Duplicate deliveries and reordered events cannot re-activate an older entitlement.
    // A test event may never overwrite a manual or live grant.
    await env.DB.batch([
      env.DB.prepare("INSERT INTO premium_entitlements(user_id,status,valid_until,provider,provider_subscription_id,updated_at,last_event_created) VALUES (?,?,?,'stripe_test',?,?,?) ON CONFLICT(user_id) DO UPDATE SET status=excluded.status,valid_until=excluded.valid_until,provider_subscription_id=excluded.provider_subscription_id,updated_at=excluded.updated_at,last_event_created=excluded.last_event_created WHERE premium_entitlements.provider='stripe_test' AND (excluded.last_event_created>premium_entitlements.last_event_created OR (excluded.last_event_created=premium_entitlements.last_event_created AND excluded.status='revoked'))")
        .bind(mapped.user_id,status,until,verified.subscriptionId,now,event.created),
      env.DB.prepare("UPDATE premium_checkout_intents SET provider_subscription_id=?,state='complete' WHERE id=? AND (provider_subscription_id IS NULL OR provider_subscription_id=?)").bind(verified.subscriptionId,mapped.id,verified.subscriptionId),
      env.DB.prepare("INSERT OR IGNORE INTO premium_stripe_events(id,event_created,processed_at) VALUES (?,?,?)").bind(event.id,event.created,now)
    ]);
    return json({received:true});
  }catch{return json({error:"Sandbox billing webhook could not be completed."},503)}
}
