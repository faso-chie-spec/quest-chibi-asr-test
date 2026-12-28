const button=document.querySelector("#probe"), result=document.querySelector("#result")
button.onclick=async()=>{
  const host=document.querySelector("#ip").value.trim()
  if(!/^192\.168\.(0|[1-9]\d{0,2})\.([1-9]\d{0,2})$/.test(host) ||
     +host.split(".")[2]>255 || +host.split(".")[3]>254){
    result.textContent="192.168 で始まるPCのIPv4を確認してください"
    return
  }
  button.disabled=true
  result.textContent="接続中… ローカルネットワークの許可を確認してください"
  try{
    const response=await fetch("http://"+host+":5444/quest-probe",{
      credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",
      signal:AbortSignal.timeout(15000)})
    if(!response.ok || await response.text()!=="quest-probe-v1") throw Error("応答が違います")
    result.textContent="PC接続成功 ｜ 本文の送信なし"
  }catch(e){
    result.textContent="接続未確認 ｜ "+e.message+"。PCの起動・許可・ブラウザの制限を確認してください。"
  }finally{button.disabled=false}
}
