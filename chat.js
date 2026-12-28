const $ = s => document.querySelector(s)
const start=$("#start"), stop=$("#stop"), clear=$("#clear"), box=$("textarea")
let state, worker, ctx, stream, node, timer, deadline, generation=0
function update(){
  const text=box.value.trim(), lines=text.split("\n").length
  const long=text.length>144 || lines>9
  $("#count").textContent=(long?"短くしてください　":"")+text.length+"/144 字　"+lines+"/9 行"
  start.disabled=box.readOnly=state!=="idle"
  clear.disabled=start.disabled || !box.value
  $("#send").disabled=start.disabled || !connection || long || !text
  $("#probe").disabled=$("#ip").disabled=$("#code").disabled=$("#sound").disabled=start.disabled
  stop.disabled=state!=="record"

}
function show(mode,msg){
  state=mode
  $("#status").textContent=msg
  update()
}
function release(){
  clearInterval(timer)
  clearTimeout(deadline)
  stream?.getTracks().forEach(t=>t.stop())
  node?.disconnect()
  ctx?.close().catch(()=>{})
  stream=node=ctx=null
}
function run(data){
  return new Promise((resolve,reject)=>{
    worker ??= new Worker("./worker.js",{type:"module"})
    const timeout=setTimeout(()=>reject(Error("時間切れ")),60000)
    worker.onerror=e=>{clearTimeout(timeout);reject(Error(e.message||"Worker起動失敗"))}
    worker.onmessage=({data:r})=>{
      clearTimeout(timeout)
      r.error ? reject(Error(r.error)) : resolve(r.text)
    }
    worker.postMessage(data,data?[data.buffer]:[])
  })
}
function fail(e){
  release()
  worker?.terminate()
  worker=null
  show("idle",$("#status").textContent+" 失敗 ｜ "+e.message)
}
start.onclick=async()=>{
  const id=++generation
  try{
    show("busy","モデル読込中…")
    await run(null)
    if(id!==generation)return
    show("busy","マイク準備中…")
    if(!navigator.mediaDevices)throw Error("HTTPS接続を確認してください")
    const mic=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1}})
    if(id!==generation){mic.getTracks().forEach(t=>t.stop());return}
    stream=mic
    ctx=new AudioContext({sampleRate:16000})
    await ctx.resume()
    await ctx.audioWorklet.addModule(new URL("./capture.js",import.meta.url).href)
    if(id!==generation)return
    if(ctx.sampleRate!==16000)throw Error("16 kHzに変換できません")
    node=new AudioWorkletNode(ctx,"capture",{channelCount:1,channelCountMode:"explicit"})
    node.port.onmessage=async ({data})=>{
      if(id!==generation || !node)return
      release()
      show("busy","認識中…")
      const t=performance.now()
      try{
        if(!data.some(x=>Math.abs(x)>30))throw Error("無音です。マイクの競合・ミュートを確認してください")
        const result=await run(data)
        if(id!==generation)return
        if(!result?.trim())throw Error("聞き取れませんでした")
        box.value+=result.trim()
        show("idle","認識完了 ｜ "+((performance.now()-t)/1000).toFixed(2)+"秒　内容を確認してください")
      }catch(e){if(id===generation)fail(e)}
    }
    ctx.createMediaStreamSource(stream).connect(node).connect(ctx.destination)
    const rate=stream.getAudioTracks()[0].getSettings().sampleRate
    const since=performance.now()
    const tick=()=>show("record","● 録音中　"+Math.floor((performance.now()-since)/1000)+" / 15秒　"+(rate||"入力")+" → 16000 Hz")
    tick()
    timer=setInterval(tick,250)
    deadline=setTimeout(finish,15000)
  }catch(e){if(id===generation)fail(e)}
}
function finish(){
  clearInterval(timer)
  clearTimeout(deadline)
  show("busy","録音停止中…")
  stream.getTracks().forEach(t=>t.stop())
  node.port.postMessage("stop")
  deadline=setTimeout(()=>fail(Error("録音処理が応答しません")),2000)
}
stop.onclick=finish
box.oninput=update
clear.onclick=()=>{box.value="";show("idle","マイク OFF")}
addEventListener("pagehide",()=>{generation++;release();worker?.terminate();worker=null;box.value="";show("idle","マイク OFF")})
let connection=null
const ip=$("#ip"), code=$("#code"), probe=$("#probe"), send=$("#send"), result=$("#result")
const enc=new TextEncoder()
function disconnect(){
  connection=null
  $("#connection").textContent="PCに接続"
  result.textContent="接続コードを入力して接続を確認してください"
  update()
}
ip.oninput=code.oninput=disconnect
async function exchange({host,key},data){
  const base="http://"+host+":5444/"
  const options={cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(12000)}
  const challenge=await fetch(base+"challenge",options)
  const token=await challenge.text()
  if(!challenge.ok || !/^[a-f0-9]{32}$/.test(token))throw Error("接続先またはQuestのIPを確認してください")
  const iv=crypto.getRandomValues(new Uint8Array(12))
  const encrypted=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:enc.encode("request:"+token)},key,enc.encode(JSON.stringify(data)))
  const body=btoa(token+String.fromCharCode(...iv,...new Uint8Array(encrypted)))
  const res=await fetch(base+"send",{...options,method:"POST",body})
  if(!res.ok)throw Error(res.status===403?"接続コードとPCの起動状態を確認してください":"HTTP "+res.status)
  const raw=Uint8Array.from(atob(await res.text()),x=>x.charCodeAt(0))
  const reply=await crypto.subtle.decrypt({name:"AES-GCM",iv:raw.slice(0,12),additionalData:enc.encode("reply:"+token)},key,raw.slice(12))
  return new TextDecoder().decode(reply)
}
probe.onclick=async()=>{
  disconnect()
  const host=ip.value.trim(), secret=code.value.toLowerCase().replace(/\s/g,"")
  if(!/^192\.168\.(0|[1-9]\d{0,2})\.([1-9]\d{0,2})$/.test(host) || +host.split(".")[2]>255 || +host.split(".")[3]>254){
    result.textContent="PCのIPv4を確認してください";return
  }
  if(!/^[0-9a-f]{24}$/.test(secret)){result.textContent="接続コードは英数字24桁です（0〜9、a〜f）";return}
  const id=generation
  show("busy","接続確認中…")
  try{
    const digest=await crypto.subtle.digest("SHA-256",enc.encode(secret))
    const key=await crypto.subtle.importKey("raw",digest,"AES-GCM",false,["encrypt","decrypt"])
    if(await exchange({host,key},{action:"check"})!=="ready")throw Error("応答を確認できません")
    if(id!==generation)return
    connection={host,key}
    code.value=""
    $("#connection").textContent="接続済み ｜ "+host
    $("details").open=false
    result.textContent="再接続する場合はコードを入力してください"
  }catch(e){result.textContent="接続失敗 ｜ "+e.message}
  finally{if(id===generation)show("idle","マイク OFF")}
}
send.onclick=async()=>{
  if(send.disabled || !connection)return
  const id=generation
  show("busy","送信中…")
  try{
    const reply=await exchange(connection,{action:"send",message:box.value,sound:$("#sound").checked})
    if(id!==generation)return
    if(reply!=="sent")throw Error(({wait:"連続送信を防ぎました。2秒待ってください",invalid:"本文を確認してください",failed:"PCのOSC送信失敗"})[reply]||"応答が不正です")
    box.value=""
    show("idle","PCからOSC送信済み ｜ VRChatの表示を確認してください")
  }catch(e){if(id===generation)show("idle","送信未確認 ｜ "+e.message+"。再送前に表示を確認してください")}
}
addEventListener("pagehide",()=>{code.value="";disconnect();$("details").open=true})
show("idle","マイク OFF ｜ 録音開始でモデルを読み込みます")

