import {load} from "./asr.js"
let model
onmessage = async ({data}) => {
  try {
    if (!model) model = await load("chibi-asr",{url:new URL("./model.gguf",location.href).href})
    const text = data ? JSON.parse(model.recognize(data)).sel : ""
    postMessage({text})
  } catch(e) { postMessage({error:String(e)}) }
}

