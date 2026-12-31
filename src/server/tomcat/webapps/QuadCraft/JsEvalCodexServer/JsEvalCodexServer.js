//JsEvalCodexServer*.js, opensource/Apache2 by Ben F Rayfield.
//Depends:
//This version uses a Tomcat/JSP server, not Node.js. Ive never tried Node.js with Bellsack as of 2026-9-27, but maybe someday.
//Local browser bridge: an opted-in localhost tab auto-starts on its first frame after page load.
/*GPTComments2026-9-27(((
JsEvalCodexServer is deliberately a separate reusable transport library instead
of another hidden subsystem inside Bellsack. Its private state below contains
only connection lifecycle, request correlation, callback timeouts, retry state,
and traffic counters. It is not authoritative game/world state and therefore
does not belong in the shared Varjs tree. The public API stays callback-based:
codex sends without awaiting a reply, while codexx calls returnHere later. No
Promise or async/await contract is implied by either function.
)))*/
const JsEvalCodexServer=globalThis.JsEvalCodexServer=(()=>{
	"use strict";
	const TYPE="JsEvalCodexServer",VERSION=1,MAX_STRING_BYTES=1048576,MAX_BODY_BYTES=8388608;
	const encoder=new TextEncoder();
	let state=null;
	const fail=message=>{throw new Error("JsEvalCodexServer: "+message);};
	const string=value=>String(value);
	const randomHex=bytes=>{
		let a=new Uint8Array(bytes);crypto.getRandomValues(a);
		return Array.from(a,x=>x.toString(16).padStart(2,"0")).join("");
	};
	const byteLength=value=>encoder.encode(string(value)).length;
	const now=()=>performance.now();
	const stoppedStatus=reason=>Object.freeze({enabled:false,reason:reason||"not started",pendingCalls:0,isReceiving:false});
	const status=()=>state?Object.freeze({
		enabled:state.enabled,reason:state.reason,bindingId:state.bindingId,browserId:state.browserId,
		documentId:state.documentId,serverGeneration:state.serverGeneration,pendingCalls:state.pending.size,
		isReceiving:!!state.receiveRequest,lastError:state.lastError,sent:state.sent,received:state.received,
	}):stoppedStatus();
	const isEnabled=()=>!!state?.enabled;
	const logString=(direction,value)=>{
		let text=string(value),logger=state?.config?.logger;
		if(logger)logger(direction,text);
		else if(state?.config?.logTraffic)console.log(direction+": "+text.length+" chars\n"+text.slice(0,1000)+(text.length>1000?"...":""));
		return text;
	};
	const nextId=()=>state.bindingId+":"+state.documentId+":"+(++state.counter)+":"+randomHex(6);
	const baseEnvelope=(op,id=nextId())=>({
		type:TYPE,version:VERSION,op,id,replyTo:null,messageType:"control",
		sender:"browser:"+state.browserId,recipient:"server",bindingId:state.bindingId,
		browserId:state.browserId,documentId:state.documentId,serverGeneration:state.serverGeneration||"",
	});
	/*GPTComments2026-9-27(((
	Each application envelope carries exactly one string in msg. Sender and recipient
	already define its direction. Sending multiple messages means making multiple
	calls. replyTo correlates codexx/reply and eval/evalResult.
	)))*/
	const messageEnvelope=(message,messageType,replyTo=null)=>{
		message=string(message);
		if(byteLength(message)>MAX_STRING_BYTES)fail("message exceeds 1048576 UTF-8 bytes");
		let envelope=baseEnvelope("send");
		envelope.messageType=messageType;
		envelope.replyTo=replyTo;
		envelope.recipient="agent:"+state.bindingId;
		envelope.msg=message;
		return envelope;
	};
	const validateEnvelope=envelope=>{
		if(!envelope||envelope.type!==TYPE||envelope.version!==VERSION||typeof envelope.op!=="string")fail("bad response envelope");
		return envelope;
	};
	const clearRetry=()=>{if(state?.retryTimer!==null){clearTimeout(state.retryTimer);state.retryTimer=null;}};
	const failPending=reason=>{
		if(!state)return;
		let error="ERROR "+reason;
		for(let pending of state.pending.values()){
			clearTimeout(pending.timer);
			try{pending.callback(error);}catch(callbackError){console.error(callbackError);}
		}
		state.pending.clear();
	};
	const stop=(reason="stopped")=>{
		if(!state)return stoppedStatus(reason);
		state.enabled=false;state.reason=reason;clearRetry();
		for(let request of state.requests){request.onload=request.onerror=request.ontimeout=null;request.abort();}
		state.requests.clear();state.receiveRequest=null;failPending(reason);
		return status();
	};
	const scheduleRetry=error=>{
		if(!state?.enabled)return;
		let text=string(error?.stack||error?.message||error);state.lastError=text;
		if(state.config.onError)state.config.onError(text);
		else console.warn("JsEvalCodexServer: "+text);
		clearRetry();
		let delay=state.retryDelay;state.retryDelay=Math.min(2000,Math.max(100,delay*2));
		state.retryTimer=setTimeout(()=>{state.retryTimer=null;receive();},delay);
	};
	/*GPTComments2026-9-27(((
	The browser transport is same-origin asynchronous POST. A remote webpage cannot
	set these custom headers through an ordinary cross-origin form, and this private
	JSP emits no CORS permission. Origin and Sec-Fetch-Site are checked server-side.
	Those checks reject non-localhost browser trickery; they are not credentials and
	do not defend against malicious software already running on this computer.
	)))*/
	const httpTransport=(envelope,callback)=>{
		let body=JSON.stringify(envelope);
		if(byteLength(body)>MAX_BODY_BYTES){callback(new Error("JSON body exceeds 8388608 UTF-8 bytes"));return null;}
		let request=new XMLHttpRequest();state.requests.add(request);
		request.open("POST",state.config.jspUrl,true);
		request.timeout=state.config.httpTimeoutMs;
		request.setRequestHeader("Content-Type","application/json; charset=UTF-8");
		request.setRequestHeader("X-Varjs-q.Opt.EnableJsEvalCodexServer","1");
		let multiplayerEnabled=typeof state.config.multiplayerEnabled==="function"?state.config.multiplayerEnabled():state.config.multiplayerEnabled;
		request.setRequestHeader("X-Varjs-q.Opt.EnableBellsackMultiplayerServer",multiplayerEnabled?"1":"0");
		let finish=(error,responseEnvelope)=>{
			state?.requests.delete(request);
			callback(error,responseEnvelope,request.status,request.responseText);
		};
		request.onload=()=>{
			if(request.status!==200){finish(new Error("HTTP "+request.status+" "+request.responseText.slice(0,1000)));return;}
			try{finish(null,validateEnvelope(JSON.parse(request.responseText)));}catch(error){finish(error);}
		};
		request.onerror=()=>finish(new Error("network error"));
		request.ontimeout=()=>finish(new Error("HTTP timeout"));
		request.send(body);
		return request;
	};
	const transport=(envelope,callback)=>{
		if(!state?.enabled){callback(new Error("bridge disabled"));return null;}
		return (state.config.transport||httpTransport)(envelope,callback);
	};
	const send=(envelope,callback=()=>{})=>{
		state.sent++;
		return transport(envelope,(error,response,httpStatus,responseText)=>{
			if(error){callback(error,null,httpStatus,responseText);return;}
			state.retryDelay=100;state.lastError=null;callback(null,response,httpStatus,responseText);
		});
	};
	const sendReply=(replyTo,value,messageType="reply")=>send(messageEnvelope(value,messageType,replyTo),(error)=>{
		if(error)scheduleRetry(error);
	});
	/*GPTComments2026-9-27(((
	This eval is the intentionally dangerous capability the private bridge exists
	to provide. The JSP never evaluates JavaScript; it only relays bounded strings.
	Evaluation happens here, in this exact browser document, after a correlated
	agent message is delivered to its current browserId/documentId.
	)))*/
	const evalOne=code=>{
		code=logString("Agent -> browser eval",code);
		try{
			let value=(0,eval)(code);
			return {ok:true,msg:logString("Browser -> agent eval result",typeof value==="string"?value:string(value))};
		}catch(error){return {ok:false,msg:logString("Browser -> agent eval error",string(error?.stack||error?.message||error))};}
	};
	const handleDelivery=envelope=>{
		state.received++;
		if(envelope.op!=="deliver")fail("expected deliver response");
		if(envelope.documentId!==state.documentId||envelope.browserId!==state.browserId)fail("delivery targeted another browser document");
		if(typeof envelope.msg!=="string")fail("delivery msg must be a string");
		if(envelope.messageType==="reply"){
			let pending=state.pending.get(envelope.replyTo);
			if(!pending)return;
			state.pending.delete(envelope.replyTo);clearTimeout(pending.timer);
			pending.callback(logString("Agent -> browser reply",envelope.msg));
			return;
		}
		if(envelope.messageType==="eval"){
			let result=evalOne(envelope.msg);sendReply(envelope.id,result.msg,result.ok?"evalResult":"evalError");return;
		}
		if(state.config.onMessage)state.config.onMessage(logString("Agent -> browser message",envelope.msg),envelope);
	};
	/*GPTComments2026-9-27(((
	At most one receive request is open for this browser recipient. Tomcat waits on
	its queue and completes the HTTP response when a message arrives, so ordinary
	delivery is event-driven long polling rather than repeated short-interval polls.
	After a response, receive immediately opens the next wait. Retry timers are used
	only after transport failure.
	)))*/
	const receive=()=>{
		if(!state?.enabled||state.receiveRequest)return;
		let envelope=baseEnvelope("receive");envelope.recipient="browser:"+state.browserId;
		state.receiveRequest=send(envelope,(error,response)=>{
			if(!state)return;
			state.receiveRequest=null;
			if(!state.enabled)return;
			if(error){scheduleRetry(error);return;}
			try{
				if(response.op!=="empty")handleDelivery(response);
				state.retryDelay=100;receive();
			}catch(handleError){scheduleRetry(handleError);}
		});
	};
	/*GPTComments2026-9-27(((
	codexLiveEnabled is an explicit local operating mode, not authentication and not
proof that a BAT file opened the tab. Automatic startup requires a top-level
localhost:8080 page with codexLive=1. The fixed bindingId/browserId implements
	one active live tab for now: binding a second codexLive document replaces the
	first document at the JSP. documentId still prevents queued work for an older
	document from being delivered to the replacement.
	)))*/
	const codexLive=new URLSearchParams(location.search).get("codexLive");
	const isLocalLiveTab=()=>typeof window!=="undefined" && window.top===window &&
		location.origin==="http://localhost:8080" &&
		codexLive!==null && codexLive!=="";
	const start=config=>{
		if(config===undefined){
			if(isEnabled() || !isLocalLiveTab())return status();
			config={jspUrl:"/QuadCraft/JsEvalCodexServer/JsEvalCodexServer.jsp",
				binding:{codexLiveEnabled:true,bindingId:"codexLive:"+codexLive,browserId:codexLive}};
		}
		if(!config||typeof config!=="object")fail("start(config) requires an object");
		if(state)stop("restarted");
		let binding=config.binding;
		if(!binding||binding.codexLiveEnabled!==true||typeof binding.bindingId!=="string"||!binding.bindingId){
			state=null;throw new Error("JsEvalCodexServer: no enabled localhost codexLive binding; bridge remains disabled");
		}
		if(!config.transport){
			let url;
			try{url=new URL(config.jspUrl,location.href);}catch(error){fail("invalid jspUrl");}
			if(url.origin!==location.origin)fail("jspUrl must be same-origin");
		}
		state={
			enabled:true,reason:"starting",config:{httpTimeoutMs:35000,callTimeoutMs:600000,...config},
			bindingId:binding.bindingId,browserId:string(binding.browserId||binding.bindingId),documentId:randomHex(16),
			serverGeneration:"",counter:0,pending:new Map(),requests:new Set(),receiveRequest:null,retryTimer:null,
			retryDelay:100,lastError:null,sent:0,received:0,
		};
		let bind=baseEnvelope("bind");bind.launchGeneration=string(binding.launchGeneration||"");
		send(bind,(error,response)=>{
			if(!state?.enabled)return;
			if(error){stop("bind failed: "+error.message);return;}
			if(response.op!=="bound"||typeof response.serverGeneration!=="string"){stop("invalid bind response");return;}
			state.serverGeneration=response.serverGeneration;state.reason="running";receive();
		});
		return status();
	};
	const sendApplication=(message,wantsResponse,callback)=>{
		if(!state?.enabled){let error="ERROR JsEvalCodexServer is disabled";if(wantsResponse)callback(error);else console.warn(error);return false;}
		message=logString("Browser -> agent",message);
		let envelope=messageEnvelope(message,wantsResponse?"codexx":"codex");
		if(wantsResponse){
			let timer=setTimeout(()=>{
				let pending=state?.pending.get(envelope.id);if(!pending)return;
				state.pending.delete(envelope.id);pending.callback("ERROR JsEvalCodexServer response timed out");
			},state.config.callTimeoutMs);
			state.pending.set(envelope.id,{callback,timer});
		}
		send(envelope,(error)=>{
			if(!error)return;
			if(wantsResponse){let pending=state?.pending.get(envelope.id);if(pending){state.pending.delete(envelope.id);clearTimeout(pending.timer);pending.callback("ERROR "+error.message);}}
			else scheduleRetry(error);
		});
		return true;
	};
	/*GPTComments2026-9-27(((
	codex(message) is fire-and-forget. codexx(message,returnHere) stores a callback
	under the outbound message id and invokes it only when a later correlated reply
	arrives or when the bounded call timeout/failure path produces an ERROR string.
	)))*/
	const codex=outgoingString=>sendApplication(outgoingString,false,null);
	const codexx=(outgoingString,returnHere)=>{
		if(typeof returnHere!=="function")fail("codexx second parameter must be a function");
		return sendApplication(outgoingString,true,returnHere);
	};
	const localhostJspUrl=fileName=>{
		if(location.origin!=="http://localhost:8080")fail("localhost JSP requires http://localhost:8080");
		if(typeof fileName!=="string"||!fileName)fail("localhost JSP filename is required");
		return new URL(fileName,location.href).href;
	};
	// Wait for page load, then the next frame. Hidden tabs may not draw frames.
	if(isLocalLiveTab()){
		const boot=()=>{if(!state)start();}; // Do not restart an explicitly started/stopped bridge.
		const afterLoad=()=>{if(document.hidden)setTimeout(boot,0);else requestAnimationFrame(boot);};
		if(document.readyState==="complete")afterLoad();
		else window.addEventListener("load",afterLoad,{once:true});
	}
	return Object.freeze({start,stop,isEnabled,status,codex,codexx,localhostJspUrl,TYPE,VERSION,MAX_STRING_BYTES,MAX_BODY_BYTES});
})();

/* Disabled. JsEvalCodexServer is browser-side and must not execute Node.js code.
if(typeof process==="object"&&process?.versions?.node&&process.argv[2]==="--process-result-probe"){
	const delayMs=Math.max(0,Math.min(60000,Number(process.argv[3])||1500));
	const started=Date.now();
	setTimeout(()=>process.stdout.write(JSON.stringify({type:"processResultProbe",delayMs:Date.now()-started})+"\n"),delayMs);
}
*/
