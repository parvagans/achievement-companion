// Exercise the real React sharing flow without writing to a pilot player's account.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import ts from "typescript";
import { nativeSteamText, type NativeSteamLocale, type NativeSteamMessage } from "../src/platform/decky/native-localization";
import { english } from "../src/platform/decky/native-localization/en";

const dir = resolve(".tmp/ac-compare-browser");
mkdirSync(dir, { recursive: true });
const html = join(dir, "comparison.html");
const js = (file: string) => ts.transpileModule(readFileSync("src/platform/decky/" + file, "utf8"), {
  fileName: file, compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React,
  },
}).outputText;
const copy = (locale: NativeSteamLocale) => Object.fromEntries(
  Object.keys(english).filter(k => /^(acCmp|acPlayers|cmp|qamChecking|qamGamesBack)/.test(k))
    .map(k => [k, nativeSteamText(k as NativeSteamMessage, { name: "Player2", date: "02.01.2027" }, locale)])
);
const locales = (["en","de","es","pl","ru"] as const).map(copy);
const script = `
const languages = ${JSON.stringify(locales)};
const h = React.createElement;
const directory = [{ id:"peer", name:"Player2", relation:"friend" },
  { id:"AC-1234567890ABCDEF1234", name:null, relation:"favorite" },
  { id:"muted", name:"MutedPlayer", relation:"favorite", muted:true },
  { id:"other", name:"HiddenPlayer", relation:"blocked" }];
const lookup={id:"AC-11111111111111111111",name:"d_",relation:"none",muted:false};
const actions=[];
const calls = [];
let enabled=true, response, labels, sample, view;
const require = id => ({
  "react":React,
  "@decky/ui":{
    DialogButton: React.forwardRef(({ children, onClick, disabled }, ref) =>
      h("button",{ className:"DialogButton", ref, onClick, disabled },children)),
    Focusable:({children,className})=>h("div",{className},children),
  },
  "./decky-modal-scroll":{ DeckyModalScroll:({children})=>h("div",{},children) },
  "./decky-steam-gamepad-focus":{ requestDeckySteamGamepadFocusAfterMount:el=>{el?.focus()} },
  "./native-localization":{ nativeSteamText:k=>labels[k], readNativeSteamLocale:()=>"en",
    formatNativeSteamPercent:n=>Math.round(n*100)+"%" },
  "./decky-text-field":{ DeckyTextField:({value,onChange})=>h("input",{value,onChange}) },
  "./ac-cloud-profile":{ validAcName:v=>v==="d_" },
  "./ac-cloud-players":{ requestPlayers:async(viewer,req)=>{
    actions.push(req);
    if(req.action==="read")return {players:directory};
    if(req.action==="find")return req.query==="d_"?{player:lookup}:{reason:"unavailable"};
    if(req.action==="favorite"&&req.id===lookup.id){
      directory.push({...lookup,relation:"favorite"});return {updated:true};
    }
    throw Error("Unexpected action");
  } },
  "./ac-cloud-sync": { comparisonSyncEnabled:async()=>enabled },
  "./ac-cloud-comparison":{ requestComparison:async(viewer,req)=>{
    calls.push(req);
    return req.action==="publish" ? {updated:true} : typeof response==="function"?response(req):response;
  } },
  "./decky-comparison-model":model, "./ac-comparison-set":sets,
}[id] || {});
const model={}, sets={}, components={};
(function(exports){ ${js("decky-comparison-model.ts")} })(model);
(function(exports){ ${js("ac-comparison-set.ts")} })(sets);
(function(exports){ ${js("ac-comparison-view.tsx")} })(components);
const assertOk = (cond, msg) => {if(!cond) throw Error(msg)};
const tick = (ms=20)=>new Promise(resolve=>setTimeout(resolve,ms));
const text = () => document.querySelector("main").textContent;
const button = k => [...document.querySelectorAll("button")].find(b=>b.textContent===(labels[k]||k));
async function click(k) {
  const b=button(k);
  assertOk(b && !b.disabled,"missing or disabled "+k);
  b.click();
  await tick();
  assertOk(document.querySelector("main").scrollWidth<=632,"horizontal overflow after "+k);
}
async function run(){
  const target=document.querySelector("main");
  const navigation={};
  const root=ReactDOM.createRoot(target);
  const props={owner:document,viewer:"local",valid:()=>true,localOnly:false,navigation,
    onSelection:()=>{},readSet:async()=>sample,
    renderResult:(name,result,back,mode)=>{view={...result,mode};return h("button",{onClick:back},"Manage")}};
  for (const [i,lang] of languages.entries()){
    labels=lang;
    enabled=true; response={bits:"1010"}; calls.length=0;
    sample={key:"a".repeat(64),count:2,total:4,bits:"1100",rows:[0,1,2,3].map(n=>({
      strID:String(n),strName:"name",bHidden:n===2,rtUnlocked:1234}))};
    root.render(h(components.AcComparisonView,{key:i,...props}));
    await tick(45);
    assertOk(!button("HiddenPlayer") && !button("MutedPlayer") && calls.length===0,"picker leaked state");
    assertOk(!button("acCmpRefresh") && !button("qamGamesBack"),"duplicate picker buttons");
    const unnamed="AC-1234567890ABCDEF1234";
    assertOk(button(unnamed).closest(".ac-match-group").ariaLabel===labels.acPlayersFollowing,"one-way following");
    assertOk(button("Player2").closest(".ac-match-group").ariaLabel===labels.acPlayersFriends,"mutual friends");
    button(unnamed).focus();
    window.dispatchEvent(new Event("focus"));await tick();
    assertOk(document.activeElement===button(unnamed),"lost focus after refresh");
    await click(unnamed);
    assertOk(calls.length===2 && calls[0].action==="publish" && calls[1].action==="read","automatic sync");
    assertOk(calls[0].bits==="1100" && !("id" in calls[0]) && !("bits" in calls[1]),"wrong disclosure");
    assertOk(Object.values(view.groups).every(rows=>rows.length===1),"four filters");
    assertOk(!view.groups.theirs[0].mine.strName && !view.groups.mine[0].mine.rtUnlocked,"spoiler/date");
    assertOk(navigation.back(),"back to picker");
    await tick(40);
    assertOk(document.activeElement===button(unnamed),"player focus");
    response={reason:"missing"};
    await click("Player2");
    assertOk(text().includes(labels.acCmpMissing),"no corresponding set");
    response={bits:"0011"};
    await click("acCmpRefresh");
    assertOk(view.groups.both.length===0 && view.groups.theirs.length===2,"refresh");
    response={reason:"unavailable"};
    window.dispatchEvent(new Event("focus"));await tick();
    assertOk(text().includes(labels.acCmpUnavailable) && !button("Manage"),"favorite removal");
    assertOk(navigation.back(),"back after error");await tick(35);
    await click("acPlayersFind");
    assertOk(document.activeElement.tagName==="INPUT","search focus");
    const field=document.querySelector("input");
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(field,"d_");
    field.dispatchEvent(new Event("input",{bubbles:true}));await tick();
    await click("acPlayersSearch");
    assertOk(text().includes(lookup.id)&&document.activeElement===button("acPlayersFollow"),"confirm exact player");
    response={bits:"1010"};
    await click("acPlayersFollow");
    assertOk(actions.at(-1).action==="favorite"&&calls.at(-1).id===lookup.id&&button("Manage"),"direct comparison");
    assertOk(navigation.back(),"back to following");await tick(35);
    assertOk(document.activeElement===button("d_"),"restore new follow");
    directory.pop();
    await click("acPlayersFind");assertOk(navigation.back(),"cancel player lookup");await tick();
    assertOk(document.activeElement===button("acPlayersFind"),"restore search button");
    enabled=false;
    const before=calls.length;
    await click("Player2");
    assertOk(text().includes(labels.acCmpDisabled) && calls.length===before,"private-only sync");
    await components.publishOpenSet(props,new AbortController().signal);
    assertOk(calls.length===before,"background publish without consent");
    enabled=true;
    await components.publishOpenSet(props,new AbortController().signal);
    assertOk(calls.length===before+1 && calls.at(-1).action==="publish","opening my achievements");
    assertOk(navigation.back(),"leave disabled state");await tick(35);
    const hard={...sample,raMode:"hardcore",bits:"1000",key:"b".repeat(64)};
    const soft={...sample,raMode:"softcore",bits:"0100",key:"c".repeat(64)};
    sample={...sample,raMode:"both",alternatives:[hard,soft]};
    response=req=>req.key===hard.key?{bits:"1000"}:{reason:"missing"};
    await click("Player2");
    assertOk(view.mode==="hardcore" && view.groups.both.length===1 && view.groups.mine.length===0,"exact common mode");
    assertOk(navigation.back(),"leave matched mode");await tick(35);
    calls.length=0;response={reason:"unavailable"};
    await click("Player2");
    assertOk(calls.filter(c=>c.action==="read").length===1,"do not retry a denied request in another mode");
  }
  root.unmount();
  return "pass";
}
run().then(s=>document.querySelector("pre").textContent=s).catch(e=>document.querySelector("pre").textContent=String(e));
`;
const runtime = ["react","react-dom"].map(name =>
  readFileSync("node_modules/"+name+"/umd/"+name+".production.min.js", "utf8")).join("\n");
writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>main{width:630px;font:16px sans-serif}
button{box-sizing:border-box}</style><main></main><pre>incomplete</pre><script>${runtime}\n${script}</script>`);
const result = spawnSync(process.env.AC_LAYOUT_BROWSER ?? "C:/Program Files/Google/Chrome/Application/chrome.exe",
  ["--headless","--disable-gpu","--no-first-run","--user-data-dir="+join(dir,"browser-profile"),
    "--dump-dom","--virtual-time-budget=9000","--window-size=1280,800",pathToFileURL(html).href],
  { encoding:"utf8", timeout:45000, maxBuffer:8*1024*1024 });
assert.equal(result.status, 0, result.stderr);
assert.equal(result.stdout.match(/<pre>(.*?)<\/pre>/s)?.[1], "pass");
console.log("Comparison workflow passed for all five languages.");
