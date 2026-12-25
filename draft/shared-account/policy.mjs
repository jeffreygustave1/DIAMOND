// Isolated reference only. Never expose this function as a network endpoint.
// authenticatedService and verifiedSession statuses MUST be supplied by independent
// server-side authentication, not copied from any incoming client fields.
const issuer='https://diamondbot.pages.dev/api/auth';
const hosts=new Set(['diamondchat','diamondsite','diamondlounge','diamondlux']);
const permissions=new Set(['profile:read','memory:read','memory:write','history:read','history:write']);
export function authorizePersonalScope({authenticatedService,verifiedSession,ownerLink,consent,operation,context,now=Date.now()}={}){
  const deny=()=>Object.freeze({allowed:false});
  if(!authenticatedService?.verified||!hosts.has(authenticatedService.host))return deny();
  if(context!=='personal-ai'||!permissions.has(operation))return deny();
  if(!verifiedSession?.verified||verifiedSession.host!==authenticatedService.host||verifiedSession.issuer!==issuer||verifiedSession.revoked||!Number.isFinite(verifiedSession.expiresAt)||verifiedSession.expiresAt<=now||typeof verifiedSession.sub!=='string'||!verifiedSession.sub)return deny();
  if(!ownerLink||ownerLink.issuer!==issuer||ownerLink.sub!==verifiedSession.sub||!ownerLink.confirmed||ownerLink.revoked||typeof ownerLink.ownerId!=='string'||!ownerLink.ownerId)return deny();
  if(!consent||consent.ownerId!==ownerLink.ownerId||consent.host!==authenticatedService.host||consent.revoked||!Array.isArray(consent.operations)||!consent.operations.includes(operation))return deny();
  return Object.freeze({allowed:true,ownerId:ownerLink.ownerId,operation});
}
