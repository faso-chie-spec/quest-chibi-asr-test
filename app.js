const $ = s => document.querySelector(s)
const start=$("#start"), stop=$("#stop"), clear=$("#clear"), box=$("textarea")
let state, worker, ctx, stream, node, timer, deadline, generation=0
function update(){
  const text=box.value.trim(), lines=text.split("\n").length
  const long=text.length>144 || lines>9
  $("#count").textContent=(long?"短くしてください　":"")+text.length+"/144 字　"+lines+"/9 行"
  start.disabled=box.readOnly=state!=="idle"
  clear.disabled=start.disabled || !box.value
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
show("idle","マイク OFF ｜ 録音開始でモデルを読み込みます")

