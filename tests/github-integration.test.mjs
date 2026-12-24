import test from "node:test";
import assert from "node:assert/strict";
import {onRequestGet as githubAuth} from "../functions/api/auth/github.js";
import {onRequestPost as draftProposal} from "../functions/api/github/proposals.js";
import {onRequestPost as commitProposal} from "../functions/api/github/commit.js";
import {decryptGithubToken,encryptGithubToken,githubConfigured,validBranch,validFilePath,validRepository} from "../functions/api/github/_shared.js";

const encryptionKey=Buffer.alloc(32,7).toString("base64");
const configuredEnv={GITHUB_CLIENT_ID:"client-id",GITHUB_CLIENT_SECRET:"client-secret",GITHUB_TOKEN_ENCRYPTION_KEY:encryptionKey};

test("GitHub tokens are encrypted at rest and decrypt only with the configured key",async()=>{
  const encrypted=await encryptGithubToken("gho-user-token",encryptionKey);
  assert.match(encrypted,/^v1\./);
  assert.equal(encrypted.includes("gho-user-token"),false);
  assert.equal(await decryptGithubToken(encrypted,encryptionKey),"gho-user-token");
  await assert.rejects(()=>decryptGithubToken(encrypted,Buffer.alloc(32,8).toString("base64")));
});

test("GitHub connection requires OAuth credentials and a 32-byte token key",()=>{
  assert.equal(githubConfigured(configuredEnv),true);
  assert.equal(githubConfigured({GITHUB_CLIENT_ID:"id",GITHUB_CLIENT_SECRET:"secret"}),false);
  assert.equal(githubConfigured({...configuredEnv,GITHUB_TOKEN_ENCRYPTION_KEY:"not-a-32-byte-key"}),false);
  assert.equal(githubConfigured({...configuredEnv,GITHUB_TOKEN_ENCRYPTION_KEY:Buffer.alloc(31,7).toString("base64")}),false);
  assert.equal(githubConfigured({...configuredEnv,GITHUB_TOKEN_ENCRYPTION_KEY:"a".repeat(64)}),true);
});

test("GitHub coding validates repository, branch, and file paths before API access",()=>{
  assert.equal(validRepository("owner/repo"),true);
  assert.equal(validRepository("../repo"),false);
  assert.equal(validRepository("owner/../repo"),false);
  assert.equal(validBranch("feature/safe-change"),true);
  assert.equal(validBranch("feature/../main"),false);
  assert.equal(validFilePath("src/app.js"),true);
  assert.equal(validFilePath(".git/config"),false);
  assert.equal(validFilePath("../secrets"),false);
  assert.equal(validFilePath("C:\\secrets"),false);
});

test("GitHub OAuth requests repository access and protects the callback with state",async()=>{
  const request=new Request("https://diamondchat.test/api/auth/github");
  const response=await githubAuth({request,env:configuredEnv});
  assert.equal(response.status,302);
  const authorize=new URL(response.headers.get("location"));
  assert.equal(authorize.origin,"https://github.com");
  assert.match(authorize.searchParams.get("scope"),/\brepo\b/);
  assert.ok(authorize.searchParams.get("state"));
  assert.match(response.headers.get("set-cookie"),/HttpOnly; Secure; SameSite=Lax/);
  const invalidCallback=await githubAuth({
    request:new Request("https://diamondchat.test/api/auth/github?code=code&state=wrong"),
    env:configuredEnv
  });
  assert.equal(invalidCallback.status,400);
});

test("GitHub writes reject cross-origin requests and require a member session",async()=>{
  const crossOrigin=await draftProposal({
    request:new Request("https://diamondchat.test/api/github/proposals",{method:"POST",headers:{"content-type":"application/json","Origin":"https://evil.test"},body:"{}"}),
    env:{}
  });
  assert.equal(crossOrigin.status,403);
  const noSession=await draftProposal({
    request:new Request("https://diamondchat.test/api/github/proposals",{method:"POST",headers:{"content-type":"application/json","Origin":"https://diamondchat.test"},body:JSON.stringify({repo:"owner/repo",branch:"main",goal:"Change one thing",paths:["src/app.js"]})}),
    env:{DB:{prepare(){return{bind(){return this},async first(){return null}}}},...configuredEnv}
  });
  assert.equal(noSession.status,401);
  const commitWithoutApprovalOrigin=await commitProposal({
    request:new Request("https://diamondchat.test/api/github/commit",{method:"POST",headers:{"content-type":"application/json"},body:"{}"}),
    env:{}
  });
  assert.equal(commitWithoutApprovalOrigin.status,403);
});

test("GitHub changes are proposed first and commit only through the separate approval action",async()=>{
  const token="gho-test-token",encryptedToken=await encryptGithubToken(token,encryptionKey);
  let savedProposal=null,writeCalls=0;
  const env={
    ...configuredEnv,
    ASSISTANT:{fetch:async()=>new Response(JSON.stringify({answer:JSON.stringify({
      summary:"Update the greeting",
      commitMessage:"Update app greeting",
      files:[{path:"src/app.js",action:"update",content:"export const greeting = 'Welcome';\n"}]
    })}),{headers:{"content-type":"application/json"}})},
    DB:{
      prepare(sql){
        let values=[];
        return {
          bind(...args){values=args;return this},
          async run(){
            if(sql.includes("INSERT INTO github_commit_proposals")){
              savedProposal={repo:values[2],branch:values[3],base_sha:values[4],base_tree_sha:values[5],summary:values[6],commit_message:values[7],files_json:values[8],expires_at:values[9]};
            }
            return {success:true};
          },
          async first(){
            if(sql.includes("FROM guest_sessions"))return {owner_id:"member-1",user_id:"member-1",token_hash:"hash"};
            if(sql.includes("FROM github_connections"))return {github_id:"42",login:"diamond-user",encrypted_token:encryptedToken};
            if(sql.includes("FROM github_commit_proposals"))return savedProposal;
            return null;
          }
        };
      }
    }
  };
  const originalFetch=globalThis.fetch;
  globalThis.fetch=async(input,options={})=>{
    const url=new URL(input);
    if(url.hostname!=="api.github.com")throw new Error("Unexpected external request in test: "+url.hostname);
    const method=options.method||"GET";
    if(method==="POST"||method==="PATCH")writeCalls++;
    if(url.pathname==="/repos/owner/repo")return Response.json({permissions:{push:true}});
    if(url.pathname==="/repos/owner/repo/git/ref/heads/main")return Response.json({object:{sha:"base-commit"}});
    if(url.pathname==="/repos/owner/repo/git/commits/base-commit")return Response.json({tree:{sha:"base-tree"}});
    if(url.pathname==="/repos/owner/repo/contents/src/app.js")return Response.json({type:"file",encoding:"base64",size:22,sha:"file-sha",content:Buffer.from("export const greeting = 'Hi';\n").toString("base64")});
    if(url.pathname==="/repos/owner/repo/git/blobs")return Response.json({sha:"blob-sha"});
    if(url.pathname==="/repos/owner/repo/git/trees")return Response.json({sha:"tree-sha"});
    if(url.pathname==="/repos/owner/repo/git/commits")return Response.json({sha:"commit-sha",html_url:"https://github.com/owner/repo/commit/commit-sha"});
    if(url.pathname==="/repos/owner/repo/git/refs/heads/main")return Response.json({ref:"refs/heads/main"});
    throw new Error("Unexpected GitHub API request: "+method+" "+url.pathname);
  };
  try{
    const headers={"content-type":"application/json","Origin":"https://diamondchat.test","Cookie":"diamond_guest="+"a".repeat(43)};
    const proposalResponse=await draftProposal({
      request:new Request("https://diamondchat.test/api/github/proposals",{method:"POST",headers,body:JSON.stringify({repo:"owner/repo",branch:"main",goal:"Change the greeting shown on the page.",paths:["src/app.js"]})}),
      env
    });
    assert.equal(proposalResponse.status,200);
    const proposal=await proposalResponse.json();
    assert.equal(proposal.files[0].content,"export const greeting = 'Welcome';\n");
    assert.equal(writeCalls,0);

    const commitResponse=await commitProposal({
      request:new Request("https://diamondchat.test/api/github/commit",{method:"POST",headers,body:JSON.stringify({proposalId:proposal.proposalId})}),
      env
    });
    assert.equal(commitResponse.status,200);
    const committed=await commitResponse.json();
    assert.equal(committed.commitUrl,"https://github.com/owner/repo/commit/commit-sha");
    assert.equal(writeCalls,4);
  }finally{globalThis.fetch=originalFetch}
});
