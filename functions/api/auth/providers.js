import {json} from "./_shared.js";

export async function onRequestGet({env}){
  const storageAvailable=!!env.DB;
  return json({accountStorage:storageAvailable,providers:{
    google:storageAvailable&&!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET),
    apple:storageAvailable&&!!(env.APPLE_CLIENT_ID&&env.APPLE_TEAM_ID&&env.APPLE_KEY_ID&&env.APPLE_PRIVATE_KEY),
    phone:storageAvailable&&!!(env.TWILIO_ACCOUNT_SID&&env.TWILIO_AUTH_TOKEN&&env.TWILIO_VERIFY_SERVICE_SID),
    diamond:storageAvailable,
    email:storageAvailable
  }});
}
