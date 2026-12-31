<%@ page language="java" contentType="application/json; charset=UTF-8" pageEncoding="UTF-8" import="java.io.*,java.nio.*,java.nio.charset.*,java.security.*,java.util.*" trimDirectiveWhitespaces="true" session="false" %><%!
/*
Apache License 2.0. Private local transport for JsEvalCodexServer.
This version uses Tomcat/JSP. It does not evaluate JavaScript, run shell code,
read files, enable CORS, or accept GET. Executable content on the same
http://localhost:8080 origin is trusted by this prototype.
*/
private static final Object BRIDGE_LOCK=new Object();
private static final String TYPE="JsEvalCodexServer";
private static final long VERSION=1L;
private static final String SERVER_GENERATION=UUID.randomUUID().toString();
private static final int MAX_STRING_BYTES=1024*1024;
private static final int MAX_BODY_BYTES=8*1024*1024;
private static final long MAX_QUEUED_COST=32L*1024L*1024L;
private static final int MAX_QUEUED_MESSAGES=64;
private static final int MAX_BINDINGS=16;
private static final int MAX_SEEN_IDS=256;
private static final int MAX_EVAL_WAITERS=16;
private static final long RECEIVE_MILLIS=25000L;
private static final long EVAL_WAIT_MILLIS=90000L;
private static final long CODEXX_WAIT_MILLIS=6L*60L*60L*1000L;
private static final long QUEUE_TTL_MILLIS=10L*60L*1000L;
private static final long CODEXX_LEASE_MILLIS=10L*60L*1000L;
private static long serverCounter;
private static long queuedCost;
private static int queuedMessages;

private static final class ProtocolException extends Exception{
	final int status;final String code;
	ProtocolException(int status,String code,String message){super(message);this.status=status;this.code=code;}
}
private static final class TooLargeException extends IOException{}
private static final class Binding{
	final String bindingId;String launchGeneration="",browserId="",documentId="";long lastSeen=System.currentTimeMillis();
	Binding(String bindingId){this.bindingId=bindingId;}
}
private static final class Queued{
	final String json,recipient,sender,id,browserId,documentId;
	final long cost,created=System.currentTimeMillis();
	Queued(String json,String recipient,String sender,String id,String browserId,String documentId,long cost){
		this.json=json;this.recipient=recipient;this.sender=sender;this.id=id;this.browserId=browserId;
		this.documentId=documentId;this.cost=cost;
	}
}
private static final class EvalWait{
	final String id,browserId,documentId;String result="";boolean done,error;
	EvalWait(String id,String browserId,String documentId){this.id=id;this.browserId=browserId;this.documentId=documentId;}
}
private static final class CodexxLease{
	final String id,browserId,documentId;final long created=System.currentTimeMillis();
	CodexxLease(String id,String browserId,String documentId){this.id=id;this.browserId=browserId;this.documentId=documentId;}
}
private static final LinkedHashMap<String,Binding> BINDINGS=new LinkedHashMap<String,Binding>();
private static final ArrayDeque<Queued> QUEUE=new ArrayDeque<Queued>();
private static final LinkedHashMap<String,EvalWait> EVAL_WAITS=new LinkedHashMap<String,EvalWait>();
private static final HashSet<String> ACTIVE_RECEIVERS=new HashSet<String>();
private static CodexxLease CODEXX_LEASE;
private static final LinkedHashMap<String,String> SEEN_IDS=new LinkedHashMap<String,String>(MAX_SEEN_IDS+1,.75f,true){
	protected boolean removeEldestEntry(Map.Entry<String,String> entry){return size()>MAX_SEEN_IDS;}
};

private static final class JsonParser{
	final String text;int at,nodes;
	JsonParser(String text){this.text=text;}
	RuntimeException bad(){return new IllegalArgumentException("invalid JSON");}
	void whitespace(){while(at<text.length()&&Character.isWhitespace(text.charAt(at)))at++;}
	void need(char expected){whitespace();if(at>=text.length()||text.charAt(at++)!=expected)throw bad();}
	Object parse(){Object value=value(0);whitespace();if(at!=text.length())throw bad();return value;}
	Object value(int depth){
		if(depth>16||++nodes>2048)throw bad();whitespace();if(at>=text.length())throw bad();
		char c=text.charAt(at);
		if(c=='{')return object(depth+1);if(c=='"')return string();
		if(text.startsWith("true",at)){at+=4;return Boolean.TRUE;}
		if(text.startsWith("false",at)){at+=5;return Boolean.FALSE;}
		if(text.startsWith("null",at)){at+=4;return null;}
		if(c=='-'||(c>='0'&&c<='9'))return number();throw bad();
	}
	Map<String,Object> object(int depth){
		need('{');LinkedHashMap<String,Object> map=new LinkedHashMap<String,Object>();whitespace();
		if(at<text.length()&&text.charAt(at)=='}'){at++;return map;}
		for(;;){
			String key=string();need(':');Object value=value(depth);
			if(map.containsKey(key))throw bad();map.put(key,value);whitespace();
			if(at<text.length()&&text.charAt(at)==','){at++;continue;}need('}');return map;
		}
	}
	String string(){
		whitespace();if(at>=text.length()||text.charAt(at++)!='"')throw bad();StringBuilder out=new StringBuilder();
		while(at<text.length()){
			char c=text.charAt(at++);
			if(c=='"'){String value=out.toString();if(!validUtf16(value))throw bad();return value;}
			if(c<32)throw bad();if(c!='\\'){out.append(c);continue;}if(at>=text.length())throw bad();
			char escaped=text.charAt(at++);
			switch(escaped){
			case '"':case '\\':case '/':out.append(escaped);break;
			case 'b':out.append('\b');break;case 'f':out.append('\f');break;
			case 'n':out.append('\n');break;case 'r':out.append('\r');break;case 't':out.append('\t');break;
			case 'u':
				if(at+4>text.length())throw bad();
				try{out.append((char)Integer.parseInt(text.substring(at,at+4),16));}
				catch(NumberFormatException invalidHex){throw bad();}
				at+=4;break;
			default:throw bad();
			}
		}
		throw bad();
	}
	Number number(){
		int start=at;if(text.charAt(at)=='-')at++;if(at>=text.length())throw bad();
		if(text.charAt(at)=='0')at++;
		else{
			if(text.charAt(at)<'1'||text.charAt(at)>'9')throw bad();
			while(at<text.length()&&text.charAt(at)>='0'&&text.charAt(at)<='9')at++;
		}
		boolean decimal=false;
		if(at<text.length()&&text.charAt(at)=='.'){
			decimal=true;at++;int digits=at;while(at<text.length()&&text.charAt(at)>='0'&&text.charAt(at)<='9')at++;
			if(at==digits)throw bad();
		}
		if(at<text.length()&&(text.charAt(at)=='e'||text.charAt(at)=='E')){
			decimal=true;at++;if(at<text.length()&&(text.charAt(at)=='+'||text.charAt(at)=='-'))at++;
			int digits=at;while(at<text.length()&&text.charAt(at)>='0'&&text.charAt(at)<='9')at++;
			if(at==digits)throw bad();
		}
		try{
			if(decimal)return Double.valueOf(text.substring(start,at));
			return Long.valueOf(text.substring(start,at));
		}
		catch(NumberFormatException invalidNumber){throw bad();}
	}
}
private static boolean validUtf16(String text){
	for(int i=0;i<text.length();i++){
		char c=text.charAt(i);
		if(Character.isHighSurrogate(c)){if(i+1>=text.length()||!Character.isLowSurrogate(text.charAt(++i)))return false;}
		else if(Character.isLowSurrogate(c))return false;
	}
	return true;
}
private static int utf8Length(String text){return text.getBytes(StandardCharsets.UTF_8).length;}
private static String jsonString(String text){
	StringBuilder out=new StringBuilder(text.length()+16).append('"');
	for(int i=0;i<text.length();i++){
		char c=text.charAt(i);
		switch(c){
		case '"':out.append("\\\"");break;case '\\':out.append("\\\\");break;
		case '\b':out.append("\\b");break;case '\f':out.append("\\f");break;
		case '\n':out.append("\\n");break;case '\r':out.append("\\r");break;case '\t':out.append("\\t");break;
		default:if(c<32)out.append(String.format("\\u%04x",(int)c));else out.append(c);
		}
	}
	return out.append('"').toString();
}
@SuppressWarnings("unchecked")
private static void appendJson(StringBuilder out,Object value){
	if(value==null){out.append("null");return;}if(value instanceof String){out.append(jsonString((String)value));return;}
	if(value instanceof Boolean||value instanceof Number){out.append(value.toString());return;}
	if(value instanceof Map){
		out.append('{');boolean first=true;
		for(Map.Entry<String,Object> entry:((Map<String,Object>)value).entrySet()){
			if(!first)out.append(',');first=false;out.append(jsonString(entry.getKey())).append(':');appendJson(out,entry.getValue());
		}
		out.append('}');return;
	}
	throw new IllegalArgumentException("unsupported JSON value");
}
private static String json(Object value){StringBuilder out=new StringBuilder();appendJson(out,value);return out.toString();}
private static byte[] readBounded(HttpServletRequest request) throws IOException,TooLargeException{
	long declared=request.getContentLengthLong();if(declared>MAX_BODY_BYTES)throw new TooLargeException();
	ByteArrayOutputStream out=new ByteArrayOutputStream((int)Math.max(0,Math.min(8192,declared)));
	InputStream input=request.getInputStream();byte[] buffer=new byte[8192];
	for(;;){int count=input.read(buffer);if(count<0)break;if(out.size()+count>MAX_BODY_BYTES)throw new TooLargeException();out.write(buffer,0,count);}
	return out.toByteArray();
}
private static String decodeUtf8(byte[] bytes) throws CharacterCodingException{
	CharsetDecoder decoder=StandardCharsets.UTF_8.newDecoder();
	decoder.onMalformedInput(CodingErrorAction.REPORT);decoder.onUnmappableCharacter(CodingErrorAction.REPORT);
	return decoder.decode(ByteBuffer.wrap(bytes)).toString();
}
private static String sha256Hex(byte[] bytes){
	try{
		byte[] hash=MessageDigest.getInstance("SHA-256").digest(bytes);StringBuilder out=new StringBuilder(64);
		for(byte value:hash)out.append(String.format("%02x",value&255));return out.toString();
	}catch(NoSuchAlgorithmException impossible){throw new RuntimeException(impossible);}
}
private static String oneHeader(HttpServletRequest request,String name){
	Enumeration<String> values=request.getHeaders(name);if(values==null||!values.hasMoreElements())return null;
	String value=values.nextElement();if(values.hasMoreElements())return null;return value;
}
private static boolean loopbackLiteral(String address){
	return "127.0.0.1".equals(address)||"0:0:0:0:0:0:0:1".equals(address)||"::1".equals(address);
}
private static boolean jsonContentType(String value){
	if(value==null)return false;String[] parts=value.split(";",-1);
	if(!"application/json".equalsIgnoreCase(parts[0].trim()))return false;
	for(int i=1;i<parts.length;i++)if(!"charset=utf-8".equalsIgnoreCase(parts[i].trim()))return false;
	return true;
}
private static boolean textContentType(String value){
	if(value==null)return false;String[] parts=value.split(";",-1);
	if(!"text/plain".equalsIgnoreCase(parts[0].trim()))return false;
	for(int i=1;i<parts.length;i++)if(!"charset=utf-8".equalsIgnoreCase(parts[i].trim()))return false;
	return true;
}
private static boolean token(String value,int max){
	if(value==null||value.length()<1||value.length()>max)return false;
	for(int i=0;i<value.length();i++){
		char c=value.charAt(i);
		if(!((c>='a'&&c<='z')||(c>='A'&&c<='Z')||(c>='0'&&c<='9')||c=='.'||c=='_'||c=='-'||c==':'||c=='$'))return false;
	}
	return true;
}
private static String string(Map<String,Object> map,String key,int max) throws ProtocolException{
	Object value=map.get(key);if(!(value instanceof String)||!token((String)value,max))throw new ProtocolException(400,"bad_"+key,"invalid "+key);return (String)value;
}
private static String nullableString(Map<String,Object> map,String key,int max) throws ProtocolException{
	Object value=map.get(key);if(value==null)return null;
	if(!(value instanceof String)||((String)value).length()>max||!validUtf16((String)value))throw new ProtocolException(400,"bad_"+key,"invalid "+key);
	return (String)value;
}
private static final Set<String> REQUEST_KEYS=new HashSet<String>(Arrays.asList(
	"type","version","op","id","replyTo","messageType","sender","recipient","bindingId",
	"browserId","documentId","serverGeneration","launchGeneration","msg"
));
@SuppressWarnings("unchecked")
private static Map<String,Object> envelope(Object parsed) throws ProtocolException{
	if(!(parsed instanceof Map))throw new ProtocolException(400,"bad_envelope","JSON body must be an object");
	Map<String,Object> map=(Map<String,Object>)parsed;
	for(String key:map.keySet())if(!REQUEST_KEYS.contains(key))throw new ProtocolException(400,"unexpected_field","unexpected field");
	if(!TYPE.equals(map.get("type"))||!(map.get("version") instanceof Long)||((Long)map.get("version")).longValue()!=VERSION)
		throw new ProtocolException(400,"bad_version","invalid protocol type or version");
	string(map,"op",32);string(map,"id",256);string(map,"messageType",64);string(map,"sender",256);
	string(map,"recipient",256);string(map,"bindingId",128);nullableString(map,"replyTo",256);
	nullableString(map,"browserId",128);nullableString(map,"documentId",128);
	nullableString(map,"serverGeneration",128);nullableString(map,"launchGeneration",128);return map;
}
private static String nextServerId(){synchronized(BRIDGE_LOCK){return "server:"+(++serverCounter);}}
private static LinkedHashMap<String,Object> serverEnvelope(String op,Map<String,Object> request){
	LinkedHashMap<String,Object> response=new LinkedHashMap<String,Object>();
	response.put("type",TYPE);response.put("version",Long.valueOf(VERSION));response.put("op",op);
	response.put("id",nextServerId());response.put("replyTo",request.get("id"));response.put("messageType","control");
	response.put("sender","server");response.put("recipient",request.get("sender"));response.put("bindingId",request.get("bindingId"));
	response.put("browserId",request.get("browserId")==null?"":request.get("browserId"));
	response.put("documentId",request.get("documentId")==null?"":request.get("documentId"));
	response.put("serverGeneration",SERVER_GENERATION);return response;
}
private static LinkedHashMap<String,Object> errorEnvelope(String code,String message){
	LinkedHashMap<String,Object> error=new LinkedHashMap<String,Object>();
	error.put("type",TYPE);error.put("version",Long.valueOf(VERSION));error.put("op","error");
	error.put("id",nextServerId());error.put("replyTo",null);error.put("messageType","error");
	error.put("sender","server");error.put("recipient","client");error.put("bindingId","");
	error.put("browserId","");error.put("documentId","");error.put("serverGeneration",SERVER_GENERATION);
	error.put("errorCode",code);error.put("error",message);return error;
}
private static void writeJsonText(HttpServletResponse response,int status,String text) throws IOException{
	byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
	if(bytes.length>MAX_BODY_BYTES){
		response.resetBuffer();status=500;
		bytes="{\"type\":\"JsEvalCodexServer\",\"version\":1,\"op\":\"error\",\"error\":\"response too large\"}".getBytes(StandardCharsets.UTF_8);
	}
	response.setStatus(status);response.setContentType("application/json; charset=UTF-8");response.setContentLength(bytes.length);
	response.getOutputStream().write(bytes);
}
private static void writeJson(HttpServletResponse response,int status,Object value) throws IOException{writeJsonText(response,status,json(value));}
private static void writeText(HttpServletResponse response,int status,String text) throws IOException{
	byte[] bytes=text.getBytes(StandardCharsets.UTF_8);
	if(bytes.length>MAX_STRING_BYTES){status=500;bytes="response too large".getBytes(StandardCharsets.UTF_8);}
	response.setStatus(status);response.setContentType("text/plain; charset=UTF-8");response.setContentLength(bytes.length);
	response.getOutputStream().write(bytes);
}
private static LinkedHashMap<String,Object> delivery(String id,String messageType,String sender,String recipient,
	String bindingId,String browserId,String documentId,String replyTo,String msg){
	LinkedHashMap<String,Object> out=new LinkedHashMap<String,Object>();
	out.put("type",TYPE);out.put("version",Long.valueOf(VERSION));out.put("op","deliver");out.put("id",id);
	out.put("replyTo",replyTo);out.put("messageType",messageType);out.put("sender",sender);out.put("recipient",recipient);
	out.put("bindingId",bindingId);out.put("browserId",browserId);out.put("documentId",documentId);
	out.put("serverGeneration",SERVER_GENERATION);out.put("msg",msg);return out;
}
private static void enqueueDelivery(Map<String,Object> message) throws ProtocolException{
	String deliveryJson=json(message);int bytes=deliveryJson.getBytes(StandardCharsets.UTF_8).length;
	if(bytes>MAX_BODY_BYTES)throw new ProtocolException(413,"response_too_large","delivered JSON would exceed 8388608 bytes");
	long cost=bytes+deliveryJson.length()*2L+512L;
	if(queuedMessages+1>MAX_QUEUED_MESSAGES||queuedCost+cost>MAX_QUEUED_COST)
		throw new ProtocolException(429,"queue_full","bridge queue limit reached");
	QUEUE.addLast(new Queued(deliveryJson,(String)message.get("recipient"),(String)message.get("sender"),(String)message.get("id"),
		(String)message.get("browserId"),(String)message.get("documentId"),cost));
	queuedMessages++;queuedCost+=cost;BRIDGE_LOCK.notifyAll();
}
private static void cleanup(long now){
	Iterator<Queued> iterator=QUEUE.iterator();
	while(iterator.hasNext()){
		Queued queued=iterator.next();
		if(now-queued.created>QUEUE_TTL_MILLIS){iterator.remove();queuedCost-=queued.cost;queuedMessages--;}
	}
	if(CODEXX_LEASE!=null&&now-CODEXX_LEASE.created>CODEXX_LEASE_MILLIS)CODEXX_LEASE=null;
}
private static void invalidateOldBrowserDocument(String browserId,String documentId){
	Iterator<Queued> iterator=QUEUE.iterator();
	while(iterator.hasNext()){
		Queued queued=iterator.next();
		if(queued.recipient.equals("browser:"+browserId)&&!queued.documentId.equals(documentId)){
			iterator.remove();queuedCost-=queued.cost;queuedMessages--;
		}
	}
	for(EvalWait wait:EVAL_WAITS.values())if(wait.browserId.equals(browserId)&&!wait.documentId.equals(documentId)){
		wait.error=true;wait.done=true;wait.result="browser document changed";
	}
	if(CODEXX_LEASE!=null&&CODEXX_LEASE.browserId.equals(browserId)&&!CODEXX_LEASE.documentId.equals(documentId))CODEXX_LEASE=null;
	BRIDGE_LOCK.notifyAll();
}
private static Binding requireBinding(Map<String,Object> request) throws ProtocolException{
	String bindingId=(String)request.get("bindingId");Binding binding=BINDINGS.get(bindingId);
	if(binding==null)throw new ProtocolException(409,"not_bound","binding is not active");
	if(!SERVER_GENERATION.equals(request.get("serverGeneration")))throw new ProtocolException(409,"stale_server","server generation changed");
	String sender=(String)request.get("sender");
	if(sender.startsWith("browser:")){
		String browserId=(String)request.get("browserId"),documentId=(String)request.get("documentId");
		if(!sender.equals("browser:"+browserId)||!browserId.equals(binding.browserId)||!documentId.equals(binding.documentId))
			throw new ProtocolException(409,"stale_document","browser document is not current");
	}else if(!sender.equals("agent:"+bindingId))throw new ProtocolException(403,"bad_sender","sender does not belong to binding");
	binding.lastSeen=System.currentTimeMillis();return binding;
}
private static String validateMessage(Map<String,Object> message) throws ProtocolException{
	Object value=message.get("msg");
	if(!(value instanceof String)||!validUtf16((String)value))throw new ProtocolException(400,"bad_message","msg must be a valid string");
	if(utf8Length((String)value)>MAX_STRING_BYTES)throw new ProtocolException(413,"message_too_large","msg exceeds 1048576 UTF-8 bytes");
	return (String)value;
}
private static Queued poll(String recipient,String browserId,String documentId){
	Iterator<Queued> iterator=QUEUE.iterator();
	while(iterator.hasNext()){
		Queued queued=iterator.next();
		boolean recipientMatches=recipient.equals("agent:codexLive")
			? queued.recipient.startsWith("agent:codexLive:")
			: queued.recipient.equals(recipient);
		if(!recipientMatches)continue;
		if(recipient.startsWith("browser:")&&(!queued.browserId.equals(browserId)||!queued.documentId.equals(documentId))){
			iterator.remove();queuedCost-=queued.cost;queuedMessages--;continue;
		}
		iterator.remove();queuedCost-=queued.cost;queuedMessages--;return queued;
	}
	return null;
}
%><%
response.setHeader("Cache-Control","no-store");
response.setHeader("Pragma","no-cache");
response.setHeader("X-Content-Type-Options","nosniff");
if(!"POST".equalsIgnoreCase(request.getMethod())){
	response.setHeader("Allow","POST");writeJson(response,405,errorEnvelope("method","POST required"));return;
}
String host=oneHeader(request,"Host"),origin=oneHeader(request,"Origin"),fetchSite=oneHeader(request,"Sec-Fetch-Site");
String jsEvalMode=oneHeader(request,"X-Varjs-q.Opt.EnableJsEvalCodexServer");
String multiplayerMode=oneHeader(request,"X-Varjs-q.Opt.EnableBellsackMultiplayerServer");
String contentType=oneHeader(request,"Content-Type");
String simpleOp=request.getQueryString(),simpleCodexLive=null;
if(simpleOp!=null&&simpleOp.startsWith("evalOne=")){
	simpleCodexLive=simpleOp.substring("evalOne=".length());simpleOp="evalOne";
}
boolean simpleOperation="evalOne".equals(simpleOp)||"waitOnCodexx".equals(simpleOp)||"respondToCodexx".equals(simpleOp);
if(!loopbackLiteral(request.getRemoteAddr())||!"localhost:8080".equals(host)||
	!"http://localhost:8080".equals(origin)||!"same-origin".equals(fetchSite)||
	!"1".equals(jsEvalMode)||!("0".equals(multiplayerMode)||"1".equals(multiplayerMode))||
	!(simpleOperation?textContentType(contentType):(simpleOp==null&&jsonContentType(contentType)))){
	writeJson(response,403,errorEnvelope("provenance","private localhost request rejected"));return;
}
byte[] bodyBytes;
try{bodyBytes=readBounded(request);}
catch(TooLargeException tooLarge){writeJson(response,413,errorEnvelope("body_too_large","JSON body exceeds 8388608 bytes"));return;}
catch(IOException io){writeJson(response,400,errorEnvelope("body_read","could not read request body"));return;}
String body;
try{body=decodeUtf8(bodyBytes);}
catch(CharacterCodingException malformed){writeJson(response,400,errorEnvelope("utf8","request body is not valid UTF-8"));return;}
Map<String,Object> message;
if(simpleOperation){
	message=new LinkedHashMap<String,Object>();message.put("op",simpleOp);message.put("id",nextServerId());
	if("waitOnCodexx".equals(simpleOp)){if(body.length()!=0){writeText(response,400,"waitOnCodexx body must be empty");return;}}
	else{
		if(!validUtf16(body)){writeText(response,400,"message is not valid UTF-8 text");return;}
		if(utf8Length(body)>MAX_STRING_BYTES){writeText(response,413,"message exceeds 1048576 UTF-8 bytes");return;}
		message.put("msg",body);
	}
}else try{message=envelope(new JsonParser(body).parse());}
catch(ProtocolException bad){writeJson(response,bad.status,errorEnvelope(bad.code,bad.getMessage()));return;}
catch(RuntimeException badJson){writeJson(response,400,errorEnvelope("json","malformed JSON"));return;}
String op=(String)message.get("op");
if(simpleOperation){
	try{
		if("evalOne".equals(op)){
			String requestId=(String)message.get("id"),code=(String)message.get("msg");EvalWait evalWait;long deadline=System.currentTimeMillis()+EVAL_WAIT_MILLIS;
			synchronized(BRIDGE_LOCK){
				cleanup(System.currentTimeMillis());Binding binding=BINDINGS.get("codexLive:"+simpleCodexLive);
				if(binding==null||binding.browserId.length()==0||binding.documentId.length()==0)throw new ProtocolException(409,"no_browser","no active codexLive:"+simpleCodexLive+" browser document");
				if(EVAL_WAITS.size()>=MAX_EVAL_WAITERS)throw new ProtocolException(429,"eval_busy","too many evals are waiting");
				if(EVAL_WAITS.containsKey(requestId))throw new ProtocolException(409,"duplicate_id","eval ID is already waiting");
				evalWait=new EvalWait(requestId,binding.browserId,binding.documentId);EVAL_WAITS.put(requestId,evalWait);
				try{enqueueDelivery(delivery(requestId,"eval","agent:codexLive:"+simpleCodexLive,"browser:"+binding.browserId,"codexLive:"+simpleCodexLive,binding.browserId,binding.documentId,null,code));}
				catch(ProtocolException failure){EVAL_WAITS.remove(requestId);throw failure;}
				while(!evalWait.done){
					long remaining=deadline-System.currentTimeMillis();if(remaining<=0)break;
					try{BRIDGE_LOCK.wait(remaining);}catch(InterruptedException interrupted){Thread.currentThread().interrupt();break;}
				}
				EVAL_WAITS.remove(requestId);
				if(!evalWait.done){
					Iterator<Queued> iterator=QUEUE.iterator();while(iterator.hasNext()){Queued queued=iterator.next();if(queued.id.equals(requestId)){iterator.remove();queuedCost-=queued.cost;queuedMessages--;break;}}
				}
			}
			if(!evalWait.done){writeText(response,504,"eval timed out");return;}
			writeText(response,evalWait.error?422:200,evalWait.result);return;
		}
		if("waitOnCodexx".equals(op)){
			Queued found=null;long deadline=System.currentTimeMillis()+CODEXX_WAIT_MILLIS;String recipient="agent:codexLive";
			synchronized(BRIDGE_LOCK){
				cleanup(System.currentTimeMillis());
				if(CODEXX_LEASE!=null)throw new ProtocolException(409,"reply_pending","respond to the pending codexx before waiting again");
				if(ACTIVE_RECEIVERS.contains(recipient))throw new ProtocolException(409,"receiver_busy","another codexx wait is active");
				ACTIVE_RECEIVERS.add(recipient);
				try{
					while(found==null){
						cleanup(System.currentTimeMillis());found=poll(recipient,"","");if(found!=null)break;
						long remaining=deadline-System.currentTimeMillis();if(remaining<=0)break;
						try{BRIDGE_LOCK.wait(remaining);}catch(InterruptedException interrupted){Thread.currentThread().interrupt();break;}
					}
				}finally{ACTIVE_RECEIVERS.remove(recipient);}
			}
			if(found==null){writeText(response,504,"codexx wait timed out");return;}
			Map<String,Object> delivered=envelope(new JsonParser(found.json).parse());String kind=(String)delivered.get("messageType");
			if(!("codex".equals(kind)||"codexx".equals(kind)))throw new ProtocolException(409,"unexpected_message","agent queue contained "+kind);
			String msg=validateMessage(delivered);boolean wantsResponse="codexx".equals(kind);
			if(wantsResponse)synchronized(BRIDGE_LOCK){CODEXX_LEASE=new CodexxLease((String)delivered.get("id"),(String)delivered.get("browserId"),(String)delivered.get("documentId"));}
			LinkedHashMap<String,Object> answer=new LinkedHashMap<String,Object>();answer.put("codexLive",delivered.get("browserId"));answer.put("wantsResponse",Boolean.valueOf(wantsResponse));answer.put("msg",msg);
			writeJson(response,200,answer);return;
		}
		if("respondToCodexx".equals(op)){
			String responseMessage=(String)message.get("msg");
			synchronized(BRIDGE_LOCK){
				cleanup(System.currentTimeMillis());if(CODEXX_LEASE==null)throw new ProtocolException(409,"no_reply_pending","no codexx reply is pending");
				Binding binding=BINDINGS.get("codexLive:"+CODEXX_LEASE.browserId);
				if(binding==null||!binding.browserId.equals(CODEXX_LEASE.browserId)||!binding.documentId.equals(CODEXX_LEASE.documentId)){
					CODEXX_LEASE=null;throw new ProtocolException(409,"stale_document","codexx browser document changed");
				}
				enqueueDelivery(delivery((String)message.get("id"),"reply","agent:codexLive:"+CODEXX_LEASE.browserId,"browser:"+binding.browserId,"codexLive:"+CODEXX_LEASE.browserId,binding.browserId,binding.documentId,CODEXX_LEASE.id,responseMessage));
				CODEXX_LEASE=null;
			}
			writeText(response,200,"ok");return;
		}
	}catch(ProtocolException failure){writeJson(response,failure.status,errorEnvelope(failure.code,failure.getMessage()));return;}
	catch(RuntimeException failure){writeJson(response,500,errorEnvelope("internal",failure.getMessage()==null?"internal error":failure.getMessage()));return;}
}
try{
	if("bind".equals(op)){
		if(!"server".equals(message.get("recipient")))throw new ProtocolException(400,"bad_recipient","bind recipient must be server");
		Map<String,Object> answer;
		synchronized(BRIDGE_LOCK){
			String bindingId=(String)message.get("bindingId"),sender=(String)message.get("sender");
			cleanup(System.currentTimeMillis());Binding binding=BINDINGS.get(bindingId);
			if(binding==null){
				if(BINDINGS.size()>=MAX_BINDINGS)throw new ProtocolException(429,"binding_limit","too many live bindings");
				binding=new Binding(bindingId);BINDINGS.put(bindingId,binding);
			}
			if(sender.startsWith("browser:")){
				String browserId=string(message,"browserId",128),documentId=string(message,"documentId",128);
				if(!sender.equals("browser:"+browserId))throw new ProtocolException(403,"bad_sender","browser sender mismatch");
				String launchGeneration=nullableString(message,"launchGeneration",128);
				binding.launchGeneration=launchGeneration==null?"":launchGeneration;
				binding.browserId=browserId;binding.documentId=documentId;invalidateOldBrowserDocument(browserId,documentId);
			}else if(!sender.equals("agent:"+bindingId))throw new ProtocolException(403,"bad_sender","agent sender mismatch");
			binding.lastSeen=System.currentTimeMillis();BRIDGE_LOCK.notifyAll();answer=serverEnvelope("bound",message);
		}
		writeJson(response,200,answer);return;
	}
	Binding binding;synchronized(BRIDGE_LOCK){binding=requireBinding(message);}
	if("send".equals(op)){
		validateMessage(message);
		String sender=(String)message.get("sender"),recipient=(String)message.get("recipient");
		if(sender.startsWith("browser:")){
			if(!sender.startsWith("browser:")||!recipient.equals("agent:"+binding.bindingId))
				throw new ProtocolException(403,"bad_direction","browser message must travel to agent");
		}else if(!sender.equals("agent:"+binding.bindingId)||!recipient.equals("browser:"+binding.browserId)||
			!binding.browserId.equals(message.get("browserId"))||!binding.documentId.equals(message.get("documentId")))
			throw new ProtocolException(409,"stale_document","agent message target is not current");
		String messageType=(String)message.get("messageType");
		if(sender.startsWith("browser:")&&("evalResult".equals(messageType)||"evalError".equals(messageType))){
			String replyTo=nullableString(message,"replyTo",256);if(replyTo==null)throw new ProtocolException(400,"bad_replyTo","eval result requires replyTo");
			Map<String,Object> answer;boolean handled=false;
			synchronized(BRIDGE_LOCK){
				EvalWait wait=EVAL_WAITS.get(replyTo);
				if(wait!=null&&wait.browserId.equals(message.get("browserId"))&&wait.documentId.equals(message.get("documentId"))){
					wait.result=(String)message.get("msg");wait.error="evalError".equals(messageType);wait.done=true;handled=true;BRIDGE_LOCK.notifyAll();
				}
				answer=serverEnvelope("accepted",message);answer.put("late",Boolean.valueOf(!handled));
			}
			writeJson(response,200,answer);return;
		}
		LinkedHashMap<String,Object> delivery=new LinkedHashMap<String,Object>(message);
		delivery.put("op","deliver");delivery.put("serverGeneration",SERVER_GENERATION);
		String deliveryJson=json(delivery);int bytes=deliveryJson.getBytes(StandardCharsets.UTF_8).length;
		if(bytes>MAX_BODY_BYTES)throw new ProtocolException(413,"response_too_large","delivered JSON would exceed 8388608 bytes");
		long cost=bytes+deliveryJson.length()*2L+512L;
		String id=(String)message.get("id"),fingerprint=sha256Hex(bodyBytes);Map<String,Object> answer;
		synchronized(BRIDGE_LOCK){
			binding=requireBinding(message);cleanup(System.currentTimeMillis());String seen=SEEN_IDS.get(id);
			if(seen!=null){
				if(!seen.equals(fingerprint))throw new ProtocolException(409,"duplicate_id","request ID was reused with different content");
				answer=serverEnvelope("accepted",message);answer.put("duplicate",Boolean.TRUE);
			}else{
				if(queuedMessages+1>MAX_QUEUED_MESSAGES||queuedCost+cost>MAX_QUEUED_COST)
					throw new ProtocolException(429,"queue_full","bridge queue limit reached");
				QUEUE.addLast(new Queued(deliveryJson,recipient,sender,id,
					message.get("browserId")==null?"":(String)message.get("browserId"),
					message.get("documentId")==null?"":(String)message.get("documentId"),cost));
				queuedMessages++;queuedCost+=cost;SEEN_IDS.put(id,fingerprint);BRIDGE_LOCK.notifyAll();
				answer=serverEnvelope("accepted",message);answer.put("queuedMessages",Long.valueOf(queuedMessages));
			}
		}
		writeJson(response,200,answer);return;
	}
	if("receive".equals(op)){
		String recipient=(String)message.get("recipient"),sender=(String)message.get("sender");
		if(!recipient.equals(sender))throw new ProtocolException(403,"bad_receiver","receive sender and recipient must match");
		String browserId=message.get("browserId")==null?"":(String)message.get("browserId");
		String documentId=message.get("documentId")==null?"":(String)message.get("documentId");
		Queued found=null;boolean staleDocument=false;long deadline=System.currentTimeMillis()+RECEIVE_MILLIS;
		synchronized(BRIDGE_LOCK){
			if(ACTIVE_RECEIVERS.contains(recipient))throw new ProtocolException(409,"receiver_busy","a receive is already pending");
			ACTIVE_RECEIVERS.add(recipient);
			try{
				while(found==null){
					Binding current=BINDINGS.get((String)message.get("bindingId"));
					if(recipient.startsWith("browser:")&&(current==null||!browserId.equals(current.browserId)||!documentId.equals(current.documentId))){staleDocument=true;break;}
					cleanup(System.currentTimeMillis());found=poll(recipient,browserId,documentId);if(found!=null)break;
					long remaining=deadline-System.currentTimeMillis();if(remaining<=0)break;
					try{BRIDGE_LOCK.wait(remaining);}catch(InterruptedException interrupted){Thread.currentThread().interrupt();break;}
				}
			}finally{ACTIVE_RECEIVERS.remove(recipient);}
		}
		if(staleDocument)throw new ProtocolException(409,"stale_document","browser document changed while receiving");
		if(found==null)writeJson(response,200,serverEnvelope("empty",message));else writeJsonText(response,200,found.json);return;
	}
	if("cancel".equals(op)){
		String target=nullableString(message,"replyTo",256);if(target==null)throw new ProtocolException(400,"bad_replyTo","cancel requires replyTo");
		boolean canceled=false;String sender=(String)message.get("sender");
		synchronized(BRIDGE_LOCK){
			Iterator<Queued> iterator=QUEUE.iterator();
			while(iterator.hasNext()){
				Queued queued=iterator.next();
				if(queued.id.equals(target)&&queued.sender.equals(sender)){
					iterator.remove();queuedCost-=queued.cost;queuedMessages--;canceled=true;break;
				}
			}
		}
		Map<String,Object> answer=serverEnvelope("canceled",message);answer.put("canceled",Boolean.valueOf(canceled));writeJson(response,200,answer);return;
	}
	if("status".equals(op)){
		Map<String,Object> answer=serverEnvelope("status",message);
		synchronized(BRIDGE_LOCK){
			answer.put("queuedMessages",Long.valueOf(queuedMessages));answer.put("queuedCost",Long.valueOf(queuedCost));
			answer.put("activeReceivers",Long.valueOf(ACTIVE_RECEIVERS.size()));
			answer.put("activeBrowserId",binding.browserId);answer.put("activeDocumentId",binding.documentId);
		}
		writeJson(response,200,answer);return;
	}
	throw new ProtocolException(400,"bad_op","unsupported operation");
}catch(ProtocolException failure){writeJson(response,failure.status,errorEnvelope(failure.code,failure.getMessage()));}
%>