import {getSession} from "../_auth.js";
import {base64url,decodeBase64url} from "../auth/_external.js";

export class GithubError extends Error{
  constructor(message,status=500){super(message);this.status=status}
}

export async function ensureGithubTables(env){
  if(!env.DB)throw new GithubError("Account storage is unavailable.",503);
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS github_connections (user_id TEXT PRIMARY KEY NOT NULL, github_id TEXT NOT NULL, login TEXT NOT NULL, encrypted_token TEXT NOT NULL, connected_at TEXT NOT NULL)").run();
  await env.DB.prepare("CREATE TABLE IF NOT EXISTS github_commit_proposals (id TEXT PRIMARY KEY NOT NULL, user_id TEXT NOT NULL, repo TEXT NOT NULL, branch TEXT NOT NULL, base_sha TEXT NOT NULL, base_tree_sha TEXT NOT NULL, summary TEXT NOT NULL, commit_message TEXT NOT NULL, files_json TEXT NOT NULL, expires_at TEXT NOT NULL, created_at TEXT NOT NULL)").run();
}

function encryptionKey(value){
  if(/^[0-9a-f]{64}$/i.test(value))return Uint8Array.from(value.match(/.{2}/g),part=>parseInt(part,16));
  try{
    const bytes=Uint8Array.from(atob(value),char=>char.charCodeAt(0));
    if(bytes.length===32)return bytes;
  }catch{}
  throw new GithubError("GitHub token encryption is not configured with a valid 32-byte key.",503);
}

export function githubConfigured(env){
  if(!env?.GITHUB_CLIENT_ID||!env?.GITHUB_CLIENT_SECRET||!env?.GITHUB_TOKEN_ENCRYPTION_KEY)return false;
  try{
    encryptionKey(env.GITHUB_TOKEN_ENCRYPTION_KEY);
    return true;
  }catch(error){
    if(error instanceof GithubError)return false;
    throw error;
  }
}

export async function encryptGithubToken(token,secret){
  const key=await crypto.subtle.importKey("raw",encryptionKey(secret),"AES-GCM",false,["encrypt"]);
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,new TextEncoder().encode(token));
  return "v1."+base64url(iv)+"."+base64url(new Uint8Array(ciphertext));
}

export async function decryptGithubToken(value,secret){
  const [version,encodedIv,encodedCiphertext]=String(value||"").split(".");
  if(version!=="v1"||!encodedIv||!encodedCiphertext)throw new GithubError("The saved GitHub connection is invalid. Reconnect GitHub.",503);
  try{
    const key=await crypto.subtle.importKey("raw",encryptionKey(secret),"AES-GCM",false,["decrypt"]);
    const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv:decodeBase64url(encodedIv)},key,decodeBase64url(encodedCiphertext));
    return new TextDecoder().decode(plaintext);
  }catch(error){
    if(error instanceof GithubError)throw error;
    throw new GithubError("The GitHub connection could not be decrypted. Reconnect GitHub.",503);
  }
}

export async function getGithubConnection(request,env){
  const session=await getSession(request,env);
  if(!session?.user_id)throw new GithubError("Sign in to a DIAMOND member account before connecting GitHub.",401);
  return getGithubConnectionForUser(env,session.user_id);
}

// Internal use only: caller must supply identity established by an authenticated session or leased task.
export async function getGithubConnectionForUser(env,userId){
  if(!githubConfigured(env))throw new GithubError("GitHub coding is not configured for this deployment.",503);
  await ensureGithubTables(env);
  const row=await env.DB.prepare("SELECT github_id,login,encrypted_token FROM github_connections WHERE user_id=?").bind(userId).first();
  if(!row)throw new GithubError("Connect GitHub from your account settings first.",401);
  return {userId,login:row.login,githubId:row.github_id,token:await decryptGithubToken(row.encrypted_token,env.GITHUB_TOKEN_ENCRYPTION_KEY)};
}

export async function githubFetch(token,path,{method="GET",body}={}){
  const response=await fetch("https://api.github.com"+path,{
    method,
    headers:{
      accept:"application/vnd.github+json",
      authorization:"Bearer "+token,
      "x-github-api-version":"2022-11-28",
      "user-agent":"DiamondChat-GitHub-Agent",
      ...(body?{"content-type":"application/json"}:{})
    },
    ...(body?{body:JSON.stringify(body)}:{})
  });
  let data={};
  try{data=await response.json()}catch{}
  if(!response.ok){
    const status=response.status===401?401:response.status===403?403:response.status===404?404:response.status;
    const message=status===401?"GitHub authorization expired. Reconnect GitHub."
      :status===403?"GitHub denied this action. Check the connected account's repository permissions or rate limit."
      :status===404?"That GitHub repository, branch, or file was not found or is not accessible."
      :String(data.message||"GitHub could not complete the request.").slice(0,240);
    throw new GithubError(message,status);
  }
  return data;
}

export function validRepository(value){
  return typeof value==="string"&&/^[A-Za-z0-9_.-]{1,39}\/[A-Za-z0-9_.-]{1,100}$/.test(value)&&!value.includes("..");
}

export function validBranch(value){
  return typeof value==="string"&&value.length>0&&value.length<=240&&!value.startsWith("-")&&!value.includes("..")&&!value.includes("@{")&&!/[ ~^:?*[\]\\]/.test(value)&&!value.split("/").some(part=>!part||part==="."||part.endsWith(".lock"));
}

export function validFilePath(value){
  return typeof value==="string"&&value.length>0&&value.length<=240&&!value.startsWith("/")&&!value.includes("\\")&&!value.includes("\0")&&!value.split("/").some(part=>!part||part==="."||part===".."||part===".git");
}

export async function currentMember(request,env){
  if(!env.DB)throw new GithubError("Account storage is unavailable.",503);
  const session=await getSession(request,env);
  if(!session?.user_id)throw new GithubError("Sign in to a DIAMOND member account first.",401);
  return {userId:session.user_id,session};
}

export function githubErrorResponse(error){
  const status=error instanceof GithubError?error.status:500;
  return Response.json({error:error?.message||"GitHub action failed."},{status,headers:{"cache-control":"no-store"}});
}

export function branchApiPath(branch){
  return branch.split("/").map(encodeURIComponent).join("/");
}
