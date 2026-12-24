import {getSession} from "../_auth.js";
import {readPremiumMembership} from "../_premium.js";
import {sameOrigin} from "../auth/_shared.js";
import {testBillingConfigured,testCheckoutUrl,json} from "../_billing.js";

export async function onRequestPost({request,env}){
  if(!sameOrigin(request))return json({error:"Request origin could not be verified."},403);
  if(!testBillingConfigured(env)||new URL(request.url).origin!==env.ROYES_BILLING_TEST_ORIGIN)
    return json({error:"Premium sandbox checkout is disabled. No payment was started."},503);
  const session=await getSession(request,env);if(!session?.user_id)return json({error:"Sign in to start your sandbox subscription."},401);
  try{
    if((await readPremiumMembership(env,session,Date.now(),new URL(request.url).origin)).plan==="premium")return json({error:"Your membership is already active."},409);
    const now=new Date(),id=crypto.randomUUID(),expiry=new Date(now.getTime()+31*60*1000).toISOString();
    // A server-owned pending mapping prevents duplicate Checkout creation for a member.
    await env.DB.prepare("UPDATE premium_checkout_intents SET state='closed' WHERE user_id=? AND state='pending' AND expires_at<=?").bind(session.user_id,now.toISOString()).run();
    const pending=await env.DB.prepare("INSERT OR IGNORE INTO premium_checkout_intents(id,user_id,price_id,state,expires_at,created_at) VALUES (?,?,?,'pending',?,?) RETURNING id")
      .bind(id,session.user_id,env.ROYES_BILLING_TEST_PRICE,expiry,now.toISOString()).first();
    if(!pending)return json({error:"A sandbox checkout is already pending."},409);
    const origin=env.ROYES_BILLING_TEST_ORIGIN;
    const response=await env.ROYES_BILLING_TEST.fetch("https://royes-billing-test-internal/v1/checkout",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({intentId:id,priceId:env.ROYES_BILLING_TEST_PRICE,mode:"subscription",expiresAt:expiry,
        successUrl:origin+"/?premium=sandbox-return",cancelUrl:origin+"/?premium=sandbox-cancel",idempotencyKey:id,
        integrationIdentifier:"diamondchat-royes-sandbox-qwrtplmn"})
    });
    if(!response.ok)return json({error:"Sandbox checkout could not be created. Retry after the pending request expires."},503);
    const result=await response.json(),url=testCheckoutUrl(result.url);
    if(result.livemode!==false||!/^cs_test_[A-Za-z0-9]+$/.test(result.sessionId||"")||!url)return json({error:"Billing service did not return a valid sandbox session."},502);
    await env.DB.prepare("UPDATE premium_checkout_intents SET session_id=? WHERE id=? AND user_id=? AND state='pending'").bind(result.sessionId,id,session.user_id).run();
    return json({url,sandbox:true});
  }catch{return json({error:"Sandbox checkout is unavailable."},503)}
}
