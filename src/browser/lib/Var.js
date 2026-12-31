//Var.js, opensource/Apache2 by Ben F Rayfield.
//This version of Var.js was copied from a script tag in Bellsack0706*.html 2026-12-14.
//Depends: Var_depend_Unicode Var_depend_Hash
//Versions before Bellsack256/2025-8-3 were MIT.
/*CommentByCodex2026-12-10[ CURRENT CONTRACT; supersedes the historical notes below.
Each Var owns its name, children, caches, listeners and undo record. Its k is an
Edjoint containing the scalar physics fields. Named members share that ONE k;
an unjoined Var has a private k with ej='_n'. k.es means Edjoint Set: only Vars.
VarVM.edjoint(name) resolves a named k. No batch synchronization remains.

Read vr.p/vr.v directly. Write vr.pp/vr.vv or setNow(p,v): they update k.pp/k.vv
and every member's fast p/v mirrors immediately. Other scalar accessors forward
to k and mark it dirty. Old vv time speed is now ts; VarVM.defaultTS is 1.
Getters on the hot p/v reads were deliberately avoided; the mirrors are an
optimization, not independent state. nextState checks for bypassed writes.

The dirty/temp lists contain k objects. Each advances once using its own fields,
then member listeners run up their ancestor chains with the shared empty map.
The nextState path neither snapshots undo nor allocates per-update containers.
Joining merges p/v by mass and adds masses; am is now shared inverse total mass.
Undo snapshots exist only for topology edits. A split copies merged settings;
the editor may instead restore the saved pre-join settings from vr.undo.k.

mc and pt are advisory data only; no core cap or pointer normalization is imposed.
There is no _retired flag, obs field, or per-Var poten. Deletion uses pu='var_deleted'.
ptr is getter-only and lazy: q paths use qcache, absolute paths use cache.
setQ clears registered qcache objects; path() uses cache.path, nath() uses qcache.
Save files omit defaults and keep the established p/v spellings. Loads accept old
vv as ts; they restore named membership without adding saved masses a second time.
Varjs remains independent of Vagjs and application-specific geometry/physics.
]*/
/*
Var.js is a standalone open-source library for a mutable tree of scalar Vars
used for application state, simulation, editing, persistence and synchronization.
It keeps the compact long-lived global API of Var, VarVM, Varset, lowercase v
and lowercase q. It does not put the library in a Varjs namespace and does not
load JsUtils or Vagjs. It is an independent library: applications depend on
Var.js, rather than Var.js being defined by any one application.

QuadCraft and Bellsack use Var.js. Blob Monsters Game used an older version of
this library. The design traces farther back to Ben F Rayfield's Dagball work,
including Dagball.Ed, dagball.Circ, and Dagball's Edjoint system; Var.js evolved
those ideas into a general scalar-Var tree library shared by multiple programs.

LOAD ORDER AND GLOBALS
Load Hash.js and Unicode.js before Var.js. Their only globals are Hash and
Unicode. Var.js uses Hash.sha256 for its existing content hashes and
Unicode.stringToBytes/bytesToString for UTF-8. The dvBase64 alphabet, its
padding behavior, the 42-character SHA252 hash suffix, and the existing
Prefix$ conventions stay in Var.js. Hash's separate Base58 API is used for
new Edjoint names; it does not change existing Var content identities.

The root is lowercase v. Lowercase q selects the current subtree and defaults
to v. Both are ordinary globals stored directly as window.v and window.q.
VarVM.setQ(vr) is the supported way to change q when pointer caches may exist;
it assigns window.q directly and returns vr. Changing q through setQ invalidates
only registered q-relative ptr caches,
removes their old reverse-pointer entries, and resolves each pointer lazily
when next read. The mutable Sets VarVM.allVarThatHaveQPtr and
VarVM.allVarThatHaveVPtr contain pointer-holding Vars, indexed by the root of
their name. Old root aliases normalize into these same two Sets. setQ scans
only the Q Set; invalidated Q holders remain registered until retired or their
pointer is explicitly cleared. Absolute v pointers stay cached. nath() caches
refresh lazily as well; switching q never scans the whole tree.
CommentByCodex2026-12-10[ The pointer-list paragraph above is superseded.
q-dependent nath and q-path ptr now live in vr.qcache; setQ clears those via
VarVM.varsWithQcache. Absolute v ptr stays in vr.cache. ]
Var, VarVM, Varset and the old
general helpers remain globals. Old V, Q, NS and ns path-root spellings load as
v or q; they are not additional exported root globals. A child called V or Q
inside a path is still that child. There is no cur/prefix-depth experiment.

THE TREE AND SCALAR STATE
Each Var has one parent in up, named children in pu, a name, and stable path()
and nath() spellings. nath() abbreviates the current q subtree. The prototype
Proxy creates valid child names on first access and the created child then
becomes an ordinary own property. The child map has no inherited keys.
Existing built-in fields and methods live on the instance or Var.prototype,
so normal scalar reads and event updates do not go through child creation.

p is the scalar's position, value, pointer weight or existence amount; v is
its velocity. pr and ps describe its persistent spring target and strength.
cv is base velocity damping. vv is the per-Var time speed, normally in range
0..1, applied to dt at the start of nextState(dt): 1 runs at normal time speed,
values between 0 and 1 run proportionally slower, and 0 does not advance in
time. Applications can lower vv for Vars farther away until distant Vars stop
moving. VarVM.defaultVV is the single default and is 1 for now. am is
acceleration multiplier (inverse mass), ep is the perturbation used for numerical
gradients, and gp scales direct position correction by the gradient. Temporary
integration inputs include gr, dp, dv, kv, mn, mx and poten. nextState(dt)
immediately scales its local dt by vv before doing any integration. ob and cache remain runtime
application data. A dotted-path child name can maintain the baseline ptr
reference to its target Var. No jo/sj/pj cross-tree link system is added.

PRIMARY STATE AND SAVE/LOAD
j is the logical version of one exact Var; t is its timestamp. A parent's j
does not version its children. touch() increments j and updates t, a numeric
touch argument retains the old timestamp-only behavior, and the options form
can choose addJ and t independently. tp/tv detect direct p/v changes.
copyLocalFrom, toMap/toJson and loadMap/loadJson retain the baseline j support.

keepHighestJ and keepNewest choose different winner rules. Higher j wins
without replacing local t. Equal j requires the existing explicit tie option;
mapWinsEqualJIfLocalClean only accepts an equal-j map when local p/v still
match tp/tv. Children are merged independently. A sparse load changes only
the optional fields it actually carries; new saves include ej, ea, mc and pt
even at their defaults so those fields can explicitly be reset remotely.
Old epsilon and accelMul fields load as ep and am; canonical fields take
precedence when both exist, including canonical zero values.

NAME SYNTAX
nameSyntax(name) looks only at the first underscore and first dollar sign.
Dollar first means the baseline Type$stuff syntax. Underscore first means
the optional Name_type_STUFF, Name_type or _type spelling. With no dollar,
an underscore still chooses that spelling; with neither delimiter the name
is plain. These are lexical rules, not a Vag dependency. Var.js does not
resolve Vag objects or parse the application's numerical payload strings.
The application's change from _3p14159_n5p3e10 to $3p14159$n5p3e10 therefore
does not require a numerical parser here.

STRUCTURAL FIELDS
mc means maxChilds. It is a nonnegative integer controlling direct tracked
children. Its default is 3e7. A large value such as 1e7 means "support at
least this many children", not an exact cap that Var.js promises to enforce;
positive values below 1e7 are exact limits. mc==0 means no children are allowed
recursively: descendants are logically default/absent while this Var's own local
state can still exist. Loading and serialization obey the closed subtree, and
new child materialization under mc==0 throws. Because mc is an ordinary field,
code that changes an already-populated Var to mc==0 can call enforceStructure()
to immediately discard the existing descendants.

pt is an ordinary Boolean field, default false. It marks a stochasticVector
pointer container such as P$varname: its direct-child p values are pointer
weights that sum to 1. Normally one pointer value has p==1 and the others have
p==0, though fractional mixtures are valid stochastic vectors. When pt is true,
enforceStructure() normalizes positive direct-child p weights to sum to one,
clamps negative weights to zero, and leaves an all-zero pointer unselected.
The field itself has no hidden setter/getter and does not reinterpret old
P$/O$/L$ prefixes merely from the name.

EDJOINT STORAGE AND IDENTITY
ej and ea are primary state. ej is always a string, default '_n'. A named
scalar Edjoint is something like Dog_x, Dog_y, Dog_z or Cat_l. Lowercase
suffixes distinguish the coordinate and lone types. ei() derives 0,1,2,3,4
for _n,_x,_y,_z,_l. Dog_xyz is only a name for a spatial group; it is never
a scalar Edjoint key. No EdJoint, EdjointKey, Eh or Hand class is needed.

ea is the elbow angle in radians, wrapped into [0,2*pi). Within one ring,
the x/y/z members having the same named group share their angle; lone and
unjoined Vars keep their own angles. Use ea assignment or setEa so this
bookkeeping remains consistent. ringVar() has an application-overridable
owner rule; its default recognizes an existing X/Y/Z/R ring owner and
otherwise uses the parent. It never creates coordinate children to classify.

es is a mutable JavaScript Set, not a Varset. Named members share the Set
stored in VarVM.es[ej]. The x/y/z Sets are distinct. ee is an individual
[x,y,z] array; eh is shared by the x/y/z Sets in one spatial group, through
VarVM.eh[ej]. A lone joint has its own shared hand array. An unjoined Var
has private lazy caches and no VarVM.es._n or VarVM.eh._n entry. ejSize()
returns zero for _n even when its private singleton es has been observed.

es, ee, eh and ei are derived runtime information, never save/network fields.
Their arrays and Sets are allocated lazily. Applications compute the elbow
and hand coordinates and may apply their own ring geometry. Var.js does not
duplicate wave.X/Y/Z/R.p in a ring array or make cached coordinates primary.
The wave/existence scalar can join an Edjoint just like another scalar Var.

Assign ej or call setEj to change membership. It removes old membership,
reuses the named Set/hand array and cleans empty registry entries. join takes
a Var or an Edjoint name; incompatible named suffixes throw. An unjoined Var
can adopt a named target's type. Two unjoined Vars default to a lone joint;
an explicit type can be supplied when constructing their new name.

chooseEjName hashes the JSON list of the two sorted nath() strings, takes the
last 16 characters of the Base58 SHA256 digest, prefixes Ej, and adds _x/_y/_z
or _l. The resulting scalar key is 20 characters. The key persists after the
initial members move or leave; membership never depends on coordinates.

setNow(p,optionalV) changes this Var immediately. ejSetNow changes every
member of this scalar Edjoint. Omitting the velocity preserves it. Selecting
and dragging Varsets, the first-two-thirds disconnect gesture, spatial XYZ
hand dragging and lone-value dragging are application interaction rules
which call these core operations.

SPARSE TWO-PASS PHYSICS AND EVENTS
VarVM.nextState(dt) first calls syncAllDirtyEdjoints(), without dt, then calls
doAllDirtyNextStates(dt). The first pass finds only Edjoints touched by the
dirty queue, expands the batch to all their members, mass-averages p/v and
broadcasts the sum of their gr values once. ejWeight() caps mass at 1e6, so
am==0 has strong but finite influence on shared p/v. Repeating the
sync before integration does not multiply an already-broadcast gradient.

The second pass calls each member's nextState(dt) exactly once. A joint with
three members receives three separate scalar updates of dt, never one update
of dt*3. The scalar integrator keeps its baseline formulas and local spring:
gr += (p-pr)*ps; p += dt*(v+dp-gp*gr); v =
(v+dt*am*(dv-gr))*exp(-dt*kv), with temporary position bounds applied.
This synchronizes p/v before integration and shares the gradient. Different
member masses, springs, bounds or other integrator settings can still produce
different p/v after their individual updates; no extra rigid solve is implied.

nextState(0) clears temporary inputs without advancing p/v. VarVM.defaultVV
is 1 for now and is the default time speed for newly created/reset Vars. The
default VarVM.velocitySleepThreshold is 1e-6; positive-dt updates zero a velocity
whose magnitude is below that threshold. Set it to zero to disable sleeping.
After a batch, moving/displaced Vars remain queued and listener writes are
retained for the next batch. Fire listeners only after the current batch's
state changes, passing the baseline arguments (Var,Var,EmptySimpleMap).

The event path reuses linked-list links and epoch bookkeeping. It creates
no per-event object and performs no whole-tree scan. Ordinary _n updates do
not materialize es/ee/eh. Joining, explicit cache observation, loading and
structural edits can allocate; repeated scalar updates reuse their storage.
Physics code that modifies p/v or temporary fields directly must makeDirty;
immediate setters and membership setters do that bookkeeping themselves.
Applications such as Bellsack apply their impulses before VarVM.nextState.
*/


if(typeof Hash==='undefined'||typeof Unicode==='undefined')throw new Error('Load Hash.js and Unicode.js before Var.js');
if(window.v !== undefined) throw new Error('Theres already a v global var, which is the root like v.Bellsack.Room5.Hello.World');
if(window.q !== undefined) throw new Error('Theres already a q global var, like q.Hello.World might mean v.Bellsack.Room5.Hello.World');

//copied (then maybe modified) from VarTree_002.html 2025-7-5.
//Var class was copied 2025-4-16 from blobMonstersGame_2025-3-27.html then modified TODO...
//
//this is a named var in gob.brain(...vars). It may modify .kv .dp .dv .mn .mx and .poten
//but NOT .p and NOT .v cuz that happens after a block of calculations in var.nextState(dt)
//so order of calling gob.brain(...vars) of many gobs and Vars, has no effect except float64 roundoff.
//Also dont modify prevP, epsilon, accelMul, or gp. Those are set externally.
//TODO over time, remove this.gob/optionalGob and use ONLY Var, and same for Game and other classes.
//They were made first, then redesigned as Var is their data format but its also a fast param like centerY.p.
//So far the tree is entirely organized by root.namespace.object.field, which is a Var tree 3 deep, as you see
//in the pic of json, but it can be any tree shape. Each var has a position, velocity, and 0 or more named childs.
//https://x.com/benrayfield/status/1877462454222958657 2025-1-9.
//
//To add new code, you move in a many dimensional space. Each possible code string is hashed to name
//it as a dimension. Position in that dimension means does the code exist or not. Child dimensions are its
//parameters, part of the high dimensional game state vector. It returns list or Int32Array of int voxels.
//You just write a javascript function of any parameters you want (Var instances which have
//position and velocity) and generate whatever pic you want based on that. The params will automatically
//change so the pics come to life.
//
const VarVM = {}; //put things shared by all Var's here.
VarVM.maxEjWeight = 1e6;
VarVM.defaultTS = 1; //Time scale: 0 frozen, 1 normal integration speed.

//CommentByCodex2026-12-10[ An unjoined Var owns k; joined Vars share one scalar state. ]
const Edjoint = function(vr=null,ej='_n'){
	this.ej=ej;this.es=vr?new Set([vr]):new Set();this.ea=0;this.ee=[0,0,0];this.eh=[0,0,0];
	this.pp=0;this.vv=0;this.am=1;this.ts=VarVM.defaultTS;
	this.j=0;this.t=0;this.tp=1;this.tv=1;this.e=0;
	this.pr=0;this.ps=0;this.cv=0;this.kv=0;this.gp=DefaultGp;this.ep=DefaultEpsilon;
	this.dp=0;this.dv=0;this.gr=0;this.prevGr=0;this.mn=-Infinity;this.mx=Infinity;
	this.prevP=0;this.dirtNext=undefined;this.tempNext=undefined;
};
const varKNumberFields=['pp','vv','am','ts','j','t','tp','tv','e','pr','ps','cv','kv',
	'gp','ep','dp','dv','gr','prevGr','mn','mx','prevP','ea'];
Edjoint.prototype.copyFor= function(vr){
	const copy=new Edjoint(vr);
	for(const field of varKNumberFields)copy[field]=this[field];
	copy.ee=[...this.ee];copy.eh=[...this.eh];
	return copy;
};
Edjoint.prototype.snapshot=function(){
	const data={ej:this.ej,ee:[...this.ee],eh:[...this.eh]};
	for(const field of varKNumberFields)data[field]=this[field];
	return data;
};
Edjoint.prototype.setNow=function(p,v=this.vv){
	const changed=!Object.is(this.pp,p)||!Object.is(this.vv,v);
	
	this.pp=p;this.vv=v;
	for(const vr of this.es){vr.p=p;vr.v=v;}
	return changed;
};
Edjoint.prototype.isDirtyByContent=function(){
	return this.vv||this.dp||this.dv||this.gr||(this.kv!=this.cv)||
		(this.mn!=-Infinity)||(this.mx!=Infinity)||(this.ps&&this.pp!=this.pr);
};
Edjoint.prototype.nextState=function(dt){
	for(const vr of this.es)if(!Object.is(vr.p,this.pp)||!Object.is(vr.v,this.vv))
		throw new Error('Edjoint p/v mirror differs from k at '+vr.path()+' (yeah thats the .p vs .pp thing. when u write .pp it writes .p. This error is there to find the caller library making an error of writing .p directly. go check if u did)');
	dt*=this.ts;
	if(this.pp!=this.pp){this.setNow((Math.random()-.5)*30,0);}
	if(dt){
		if(this.ps)this.gr+=(this.pp-this.pr)*this.ps;
		let p=this.pp+dt*(this.vv+this.dp-this.gp*this.gr);
		if(this.mn<=this.mx)p=Math.max(this.mn,Math.min(p,this.mx));
		let v=(this.vv+dt*this.am*(this.dv-this.gr))*Math.exp(-dt*this.kv);
		if(Math.abs(v)<VarVM.velocitySleepThreshold)v=0;
		this.setNow(p,v);
	}
	this.kv=this.cv;
	this.dp=this.dv=0;
	this.prevGr=this.gr;this.gr=0;
	this.mn=-Infinity;this.mx=Infinity;
};

const Var = function(optionalParentVar, optionalName, optionalBig, optionalGob){ //TODO remove optionalGob, those should go in a Map or something, not Var. Its not using that in Bellsack but did use it in Blob Monsters Game.
	/*TODO[[[explained in https://chatgpt.com/g/g-p-67e3e1532ca08191983aad7a25c9c520-bellsack/c/691b4fcb-b89c-8327-85b6-ee2d9b5cd5ab 2025-11-17
	1 . Prefix vocabulary
	prefix	â€œlook-backâ€ distance d	semantics of .p
	O_	1	simple existence
	OO_	2	simple existence
	OOO_	3	simple existence
	OOOO_	4	simple existence
	(extendable)	d = # of Oâ€™s	
	P_ Ps_	1	exclusive / multi pointer
	L_ Ls_	1	exclusive / multi literal
	]]]*/
	//someVar.po (p object) is true if someVar.p!=0 means the object defined by someVar exists,
	//which normally includes someVar.X.p someVar.Y.p somevar.Z.p maybe someVar.ManaRefillRate.p etc.
	this.po = Math.random()<.5; //Object/existence cache flag from older Var behavior; retained for compatibility.

	//FIXME remove optionalGob or set ob to it. BUT for security we should generate .ob from this.big||this.name.

	//fixme remove Var.brain cuz Var.getOb().brain would be that if ob is a Gob,
	//and remove Var.vars cuz thats now Var.pu aka the opposite spelling of Var.up.
	//this.brain = null; //where compiled (this.big || this.name) goes, normally a js func of Var's to list/array of int voxels.
	//this.vars = null;
	
	//string or list of strings to be joined by '\n'. If string, convert all \r\n to \n, then all \r to \n,
	//then split by and not including \n and store as 1 line strings, so it tends to be readable as json.
	//Use anyVar.bigSt() to get: anyVar.big if its a string, else anyVar.big.join('\n') if its a list, else anyVar.name.
	//.name is derived from .big if .big exists. anyVar[G$AnyStringThatStartsWithCapitalAToZ]
	//The first $ marks the end of the prefix such as "Json${a: 2.34, bList: [50,'word']}" or O2$cw.
	//Some prefixes such as Json$ and O2$ and P$ and Ps$ have meanings, but you can make up prefixes
	//like ThingamajigHorse33Blah$ or maybe Ed25519PubKey$ or whatever. Might go Ed$ for that and ED for ed448
	//and maybe a sig goes in EdSig$ followed by 64 byte sig, thing signed, and pubkey,
	//in some order of those 3 things.
	//
	//q.Abc.Defg33.Hello.World	Var/object reference
	//G$hello world			string
	//D$2.34				double
	//True$				boolean true
	//False$				boolean false
	//
	//
	//If this.name is a hash id (or might be prefixed with something? todo), then its the hash of this.big which is probably a string of json (see Dagverse json norming, in dagball, TODO).
	//This must be verifiable. Dont just make up a name and make up a big that cant prove that its name is the hash of that.
	this.big = optionalBig === undefined ? null : optionalBig; //Optional large immutable-ish name payload, string or list of lines, from which hashed names can be derived.
	
	//TODO? this.ch = [] child vars list (gob.vars if this is gob.influence), if this is a .influence var
	//that is 1 for this thing exists and 0 for does not exist.
	//so there is 1 correct answer, or it should converge, to what .p and .v should a var be at time t
	//TODO? this.ns = string namespace, like game.ns.
	//TODO? this.pk = primaryKey of this Var. or should that be per scalar instead of per Var?
	//should pk depend on namespace? be concat to that? or what? pk certainly should not depend on t/time.
	this.name = optionalName || 'v'+(++generatedNameCounter); //This Var's local child name within its parent.
	this.cache = {}; //Application/runtime derived-value cache; not primary scalar state.
	this.qcache = null; //CommentByCodex2026-12-10[ Only cache values tied to the current q here. ]
	this.k = new Edjoint(this); //Shared scalar state; p/v below are fast read mirrors.
	this.undo = {}; //A topology edit may save its prior k settings here.
	/*too specific to one game (Blob Monsters Game). Var*.js is supposed to be more general.
	if(this.name.startsWith('tile')){
		if(isTileString(this.name)){
			let square = tileStringToSquare(this.name);
			this.cache.constY = SquareMidY(square);
			this.cache.constX = SquareMidX(square);
			//let yOfTopLeftCorner = SquareY(square);
			//let xOfTopLeftCorner = SquareX(square);
			//for Var.y() when Var.ob would be a QuadTile since it doesnt have Y and X Var childs cuz its in the square number instead
			//cant use this.constY cuz it will make a Var instance and put it in this.pu.constY
			//this.constY = yOfTopLeftCorner;
			//this.constX = xOfTopLeftCorner; //for Var.x()
			//this.cache.constY = yOfTopLeftCorner;
			//this.cache.constX = yOfTopLeftCorner;
		}
	}*/

	/*Should Var also have a namespace (game.ns) so can make up new vectors without affecting the current game? ... TODO something like this?... /namespaceABC/game/distToPoten0 /namespaceABC/game/distToPoten1023 /namespaceABC/monster567sHashId/centerY /namespaceABC/monster567sHashId/centerX /namespaceABC/monster567sHashId/heightToWidthRatio, and each of those refers to a Var. That could be its primaryKey. /namespaceABC/monster567sHashId would also be a Var and is the .influence of that gob, and thatGob.vars would be its childs including /namespaceABC/monster567sHashId/heightToWidthRatio which is a Var.
	*/
	this.up = optionalParentVar || null; //Parent Var in the unique Var tree; null only for root v.
	if(!this.up && this.name != 'V' && this.name != 'v'/*FIXME V vs v*/){ //FIXME remove this. The V global var is root of all Vars, but someone might rename it something else, who knows. This is a test to find those not in the tree at all 2024-11-21.
		throw new Error('Var not in the tree: '+this.path());
	}
	//path height. V is height 0. V.testnet aka namespace is height 1. and so on.
	//Gobs normally go at height 2. Gob fields height 3.
	this.h = this.up ? this.up.h+1 : 0; //Tree height/depth from root v, whose h is 0.
	
	/*if(this.name=='Y' && this.h==2){
		throw new Error('Var named '+this.name+' as child in namespace. should be 1 deeper.');
	}*/
	
	//pu is opposite of up aka down.
	//TODO make a {} whose Object.getPrototypeOf is custom built so any field that doesnt exist automatically creates
	//a Var instance as that child with that name and this Var as its parent and its .p of 0 and .v of 0 and other defaults.
	this.pu = Object.create(null); //Map of direct child name -> child Var; opposite direction of up, with no inherited keys.
	this.mc = 3e7; //maxChilds. 0 means no descendants recursively; values >=1e7 mean support at least that many, not an exact enforced cap.
	this.pt = false; //True for a stochasticVector pointer container such as P$varname; child p weights sum to 1, normally one 1 and the others 0.
	
	//2025-9-4+ going to use this as similar to someVar.ob=eval(someVar.big.join('\n'))
	//but u gotta take off the Js$ prefix to eval js like that, and theres also Glsl$ and Sak$ where
	//Sak$ is a mix of glsl and js and Var.
	//
	//2025-2-6+ will probably keep Var.ob as it can be Gob or Game instance
	//(like V.testnet.game.getOb() is a Game and sets V.testnet.game.ob and returns from that on next call of getOb()),
	//maybe other types later too. If you just type V.someOtherNamespace567.game.getOb() that should also make a Game instance.
	//TODO this field Var.gob will be removed???, Var class replaces Gob class. parent is this.up. childs are in this.pu.
	//can put same fields in Var as long as they're deriveable by Var.p Var.v Var.name Var.big etc.
	//The root (V) Var, and a namespace Var (like V/blobMonstersGameDefaultNamespace), dont have a Gob.
	//Its 1 layer deeper (theGobVar itself instead of gob.instance), and inside that is gob.vars.
	this.ob = null; //Optional application runtime object represented/wrapped by this Var; not primary network state.
	
	//when first used, becomes a Map (not {}) whose keys are objects such as Lamgl.Tensor and values are Var's,
	//as an optimization to be like this.pu for childs. Its childs whose .big would be the string contents of the object,
	//like a Lamgl.Tensor would be 'Tsr$...sh/sizes and binary data in my kind of base64.
	//FIXME if joining with \n that would break it so .big joining that way gotta redesign.'.
	//The optimization is you dont have to hash the Lamgl.Tensor contents to store it in a child var by putting it
	//in for example. v.Bellsack.Room5.Ptr$AIWeightsVar.obs where if it were hashed it might go in
	//v.Bellsack.Room5.Ptr$AIWeightsVar.Tsr$345345somehash345345345
	//and v.Bellsack.Room5.Ptr$AIWeightsVar.Tsr$345345somehash345345345.big == 'Tsr$...binary data in that Lamgl.Tensor'.
	//Ptr$ means its childs are used as a stochasticVector (sums to 1 if the Ptr exists) of its possible values,
	//and in that case Ptr$AIWeightsVar is the name of the var and the tensor is its value.
	//You might also put json here using Json${...} (then the object would be the js {} form, or G$somestring etc.
	
	this.p = 0; //Primary scalar position/value/existence amount/pointer weight.
	this.v = 0; //Primary scalar velocity, integrated by nextState(dt).
	this.j = 0; //Nondecreasing logical jump/version number for resolving conflicting versions of this exact Var.
	
	//2026-6-6: ok. lets boot in var constructor as t=0, but from loadMap use ||1.
	//The rule will be, in json/map the default t is 1, and in Var it boots at t=0.
	//Var always has all the fields (t p v etc). Json/map may leave out fields
	//especially if its older data before those fields were added in the code.
	//And when t<=0, all fields are their defaults (p=0 v=0 pr=0 ps=0 cv=0 accelMul=1 (might rename
	//accelMul to am? or 1/accelMul rename to ma or m meaning mass?) mn=-Infinity mx=Infinity etc).
	this.t = 0; //Timestamp/version time associated with this exact Var; constructor starts at 0 while old maps may default differently.
	
	//.p and .v are often set directly. tp and tv let touchIfTpv poll for those changes.
	this.tp = this.p+1; //p value at last touch; initialized unequal so first direct p change can be detected. Runtime-only.
	this.tv = this.v+1; //v value at last touch; initialized unequal so first direct v change can be detected. Runtime-only.
	
	this.kv = 0; //Temporary/current velocity-decay coefficient used during integration; reset from persistent cv after a step.
	this.dp = 0; //Temporary differential-equation contribution directly added to position rate for the current step.
	this.dv = 0; //Temporary differential-equation contribution added to velocity rate/acceleration for the current step.
	//dv is this i think, dont need da: this.da = 0; //da accel. dv velocity. dp position. so dv += da*dt; then dp += dv*dt; so we dont need dt param to accelerate by game.gravY.p.
	this.gr = 0; //Temporary loss/potential gradient; Edjoint synchronization sums this across members before integration.
	this.prevGr = this.gr; //Previous gr retained for debugging/inspection; does not itself affect physics.
	this.mn = -Infinity; //Temporary lower bound applied to p during the current integration batch.
	this.mx = Infinity; //Temporary upper bound applied to p during the current integration batch.
	//you only need to add to poten in 1 Var but could do it in all of them. will just get summed.
	//This is extra poten, not including game.poten. Normally you just add to the first var's poten, if you do it at all.
	//You can put things here like spring forces or up to NP-complete and fourier math etc, anything by least-squares etc.
	this.prevP = 0; //Saved p while pushEpsilon temporarily perturbs p for numerical-gradient measurement.
	this.ep = DefaultEpsilon; //Persistent epsilon size used by pushEpsilon/popEpsilon numerical-gradient probing.
	//console.log('TODO rename Var.am to Var.am, and rename Var.mass() to Var.ma() which returns 1/this.am. am can be 0 or positive. It never divides by 0 in physics, only multiplies by am. 0 means infinite mass aka doesnt move. I prefer to store it as am (not ma) cuz am is always finite, this.name='+this.name);
	this.am = 1; //Acceleration multiplier, approximately inverse mass; 0 acts as infinite mass for acceleration terms.
	//use this.brain instead: this.evaled = null; //eval of this.big || this.name, a js lambda whose params are all Var objects, those in this.influence.vars or gob.vars
	
	/* A tighter security copy of this.p, that may differ from this.p like by game.sparseUpdate() or game.tryEval(string) etc.
	Decides if its evaled into local game state or removed. Should try to stay equal to this.p if this.y() this.x() is near enough to view.
	
	2025-2-18 mmMain:redesignDisorganizedBuggyTiles2025-2-18+ which led to the creation
	of Var.e and TODO Var.setE(number) or something like that TODO.
	
	Ive probably broken the loading of tiles again but ive got to mmMain:"fix why the tiles are appearing/disappearing approx like they should but at a few hundred pixels past where the gobs appear/disappear at the sparse distance (see sparseUpdate)"

	This whole tile thing is getting too complex. Its time for a small redesign, to get things straight in the design before writing more code. Its too many places things are being stored:
	Var.ob is a QuadTile, which has a square (uint53) and a Quad.
	game.wal is a BigTile containing Tile's.
	tile.dense is a 128x128 byte array.
	tile.sparse is a Quad.
	game.board is modified by a Quad in Tile.prototype.paintGame and it remembers that in tile.lastPaintedQuadOnGame (similar to gob.voxInGame int array but its a Quad instead).

	Theres also autoEval in Var.

	Theres Var.p NOT being used for create/delete at height 2 (V.testnet.objectName.p). State was supposed to be in the Var tree but some parts are not, and its causing an avalanche of cache errors that confusing me and getting way too much stuff tangled.
	Maybe I need a bit field in Var to say if its in the game or not, or a scalar field to say gradually how much, 0 to 1 in the simplest case.
	I recently changed Gob to not change its Var (gob.bo is a Var whose Var.ob is that Gob) when you edit the textarea. The var changes, but its a new Gob. Similarly, I dont want state stored in Tile thats not in Var, which might mean I have to redesign how you paint on BigTile to queue updates in some other structure and do them all at once (before next video frame).

	These redesigns wont be covered here[[[
	wikib upgrades.
	gob.m.IsSelected etc put in the Var tree.
	redesign gob.brain funcs to not modify their param Vars and instead be a pure-function (except maybe the mouse gob that reads Controls.mouseY etc) but I dont know how to do that efficiently.
	]]]

	This might turn into a bigger redesign than I thought, but think thru it carefully. In general I think I want to make game.wal (which is a BigTile) be a backing wrapper of the V/Var tree instead of storing out of sync caches of it, and I likely want another upgrade to the Var class which is Var.pExistsInGame but find something smaller to write it as maybe p.e. Yes, lets call it p.e for amount of eval, thats supposed to usually be the same as .p but .e goes thru more security checks, while .p can be changed by merging V tree across internet, its only evaled (TODO) into game.board etc	if !!p.e where p.e is normally 0 or 1. Also, we dont share Var.e across internet cuz its about local views of the Var tree, such as viewing it in a specific game.board game.gobs game.wal etc.
	...
	And im gonna need events to update things whenever .e changes, so .setE func instead of setting .e directly?
	*/
	this.e = 0; //Local evaluated/active amount used by older sparse/security/application paths; not the same as network p.
	
	//gp works. it makes the gobs voxels overlap eachother less and bounce better. keep it. now is 2025-1-16.
	//gp: Like -dt*gr (gradient) usually goes into velocity, this part goes into position. p += -dt*gp.
	//This is an experimental field of Var added 2024-11-13 to try to solve that gobs overlap too much, take too long to accel away from eachother,
	//so this should slightly make them instantly jump away from eachother too.
	//I just doubled constraint solving efficiency of Blob Monster Game in 2 lines of code, in Var class:
	//"this.gp = 1.5; //TODO this.gp = 0;" and "let nextP = this.p + dt*(this.v+this.dp-this.gp*this.gr);".
	//Now they overlap less. https://pic.x.com/7OjEWfA9hC (2024_pic.x.comSLASH7OjEWfA9hC.png)
	//This might be useful as a neuralnet param, built on the loss function it solves toward lower. Ive already live trained a 22 node sigmoid RNN
	//whose output is to recurse 15 cycles then take one node's output as potentialEnergy. Bent it like neural playdough. Havent tried this on it 2024-11-13.
	//--https://x.com/benrayfield/status/1856780041985687963
	//this.gp = 2.3; //TODO this.gp = 0;
	this.gp = DefaultGp; //Gradient-to-position correction multiplier used in p += dt*(v+dp-gp*gr).
	if(this.up && this.up.pu[this.name]){
		throw new Error('Duplicate Var, same name, same parent Var');
	}
	//if(this.up) this.up.pu[this.name] = this;
	//tie the new Var into its parent in TWO places
	//** fast own-prop lookup	(thisParent.child)
	//** iteration / filtering (thisParent.pu.child)								 */
	if(this.up){
		this.up.pu[this.name] = this;	 // existing behavior 2025-7-4 and earlier.
		Object.defineProperty(this.up,this.name,{
			value: this,
			writable: true,
			enumerable: true,
			configurable: true
		}); //direct own-property creation; must not reach VarProxy.set
	}
	//CommentByCodex2026-12-10[ ptr resolves on first read, never in construction. ]

	/*doesnt work, need Proxy: this.get = function(fieldName){
		console.log('fieldName='+fieldName);
		return this[fieldName]!==undefined ? this[fieldName] : this.pU(fieldName); //creates fieldName
	};*/
	
	//spring at-rest (taRget) has one of its ends here (meaning this.p is attracted to it by positive ps,
	//and you should probably not have negative ps cuz it will repel this.p toward positive or
	//negative infinity unless you have other physics forces preventing that).
	//has no effect if ps==0. position taRget, like in dagball.Ed having a target ave and strength as a parabola
	this.pr = 0; //Persistent spring target/rest position for this scalar.
	//spring strength. strength of p toward pr, as pr and ps define a parabola of poten
	this.ps = 0; //Persistent spring strength pulling p toward pr; 0 disables the spring.
	
	
	this.cv = 0; //Persistent base velocity-decay coefficient; kv is reset to cv after each integration step.
	
	//Per-Var time speed, normally in range 0..1. nextState(dt) starts with dt*=this.vv.
	//1 is normal time, values between 0 and 1 are slower, and 0 does not advance in time.
	//Applications can lower vv for Vars farther away. VarVM.defaultVV is 1 for now.
	this.ts = VarVM.defaultTS; //Time scale: 0 freezes integration, 1 is normal speed.
	
	
	//Set of functions like (ancestorVar,selfVar,map)=>{...code...} called when .p or .v changed or sometimes called
	//when nothing changed (just make sure not to miss when it does change, firing too much when it hasnt changed is ok).
	//anyVar.listen(ExampleEventListener) then .makeDirty() schedules it for anyVar.fireEvents()
	//and later you might anyVar.unlisten(ExampleEventListener).
	//This is null until first .listen(listener) call which creates this Set
	//(of functions of 3 params: ancestorOrSelfVar, selfVar, map).
	//Most Vars never get any listeners. fieldEditor (checkboxes, slidebars, wrapping Var)
	//and sync across network will be main uses of this event system, but as of 2025-11-13-750pET the new event system isnt working yet.
	this.listeners = null; //Lazy Set of event listener functions; null avoids allocating a Set for Vars with no listeners.
	
	//For efficiency, the Var event system does not create heap objects
	//such as listener({Var:theVar}). It just uses listener(ancestorOrTheVar,theVar,mapThatsNormallyEmpty).
	//
	//linked list pointer. Head is VarVM.dirtHead. Ends at null.
	//Undefined means not in the list. Null means this is the last node in the list.
	//A Var is dirty if .v!=0 or .dp or .dv or .kv or .mn or .mx etc have been modified.
	//You dont modify .p or .v directly. You wait for .nextState(dt) to be called doue to
	//the Var will be in the dirty list and it happens in the main program loop lamglLoopBody
	//once per cycle (TODO cuz 2025-11-13 its calling nextState only on specific Var's that it
	//knows are game objects, not in this event system of 2 linked lists).
	this.dirtNext = undefined; //Intrusive next pointer for VarVM.dirtHead; undefined means not queued, null means list tail.
	this.tempNext = undefined; //Intrusive next pointer for VarVM.tempHead during a two-pass update batch.
	
	//Only ej and ea are primary Edjoint state. Derived sets/coordinates are lazy.
	//ej, ea, es, ee, and eh are in k so aliases see one shared value.
	
	//TODO change the prototype or Proxy (that is prototype of Var class) so we dont have to store these when null. 
	//CommentByCodex2026-12-10[ nath belongs in qcache, not the absolute-path cache. ]

	//TODO each individual Var should have local vs allowPublic (allowPublic not saying it will but that it might or that if someone else offers to do the bandwidth they can do so)
	//So each Var needs local sharing policy.
	//Direct field like .allowPublic, or encoded as a child Var?
	//this.pub = 0; //default to local
	//maybe path prefixes are better data structure for public vs private/local Var's?
	//v.Private.AutomaticallyDontCopyThisStuff44.Hello.World for example.
	//Might be better to name it sync modes. .isSyncDarknet isSyncPublic isSyncInBrowserCookie etc.
	//The definition of a darknet is network nodes that may receive data but never emit data.
};

//chill out, stop moving around so much.
Var.prototype.chill = function(){ //set position (.p;) to target spring position (.pr), if spring strength (.ps) is nonzero. Either way set .v velocity to 0.
	if(this.ps){
		this.pp = this.pr;
	}
	this.vv = 0;
};

//experimental 2025-12-21, to deal with that position accelerates by -accelMul*gradient(lossFunc,position),
//so -mass*accelMul*gradient(lossFunc,position) cancels out to -gradient(lossFunc,position),
//or something like that, but in practice its still 2025-12-21 accel by -accelMul*gradient(lossFunc,position).
//FIXME
Var.prototype.mass = function(){
	return 1/this.am;
};

//Edjoint weight: formerly 1.0 per Var (equal weighting); now mass, capped at 1e6.
//The cap keeps am===0 (infinite mass) finite during a joint's p/v average.
Var.prototype.ejWeight = function(){
	return Math.min(this.mass(),VarVM.maxEjWeight);
};

//kinetic energy of this Var. Sum these to get kinetic energy of whole world state.
//FIXME
Var.prototype.kinen = function(){
	return .5*this.mass()*(this.v**2);
};

Var.prototype.opt = { //must be named opt instead of Opt cuz Opt would be a child, and this is for Var internals.
	//oneBitPerDimGradient: true, //test. should make balls ignore magnitude of gradient per dimension and use opt.oneBitPerDimGradientVal vs -opt.oneBitPerDimGradientVal instead
	//oneBitPerDimGradient: false, //normal
	//oneBitPerDimGradientVal: 20,
	//oneBitPerDimGradientVal: 1,
};

Var.prototype.vm = VarVM;
const nameSyntax = name=>{
	const u=name.indexOf('_'),d=name.indexOf('$');
	return u>=0&&(d<0||u<d)?'vag':d>=0?'legacy':'plain';
};
VarVM.nameSyntax = nameSyntax;
VarVM.loadFieldAliases = Object.freeze({epsilon:'ep',accelMul:'am'});
VarVM.loadGlobalAliases = Object.freeze({V:'v',Q:'q',NS:'q',ns:'q'});
VarVM.normalizeLoadFields = map=>{
	let out=map;
	for(const old of Object.keys(VarVM.loadFieldAliases)){
		if(!Object.hasOwn(map,old))continue;
		if(out===map)out=Object.assign(Object.create(null),map);
		const key=VarVM.loadFieldAliases[old];
		if(!Object.hasOwn(map,key))out[key]=map[old];
		delete out[old];
	}
	return out;
};
VarVM.normalizePath = value=>typeof value==='string'?
	value.replace(/^(V|Q|NS|ns)(?=\.|\[|$)/,name=>VarVM.loadGlobalAliases[name]):value;

VarVM.varsWithQcache = new Set();
VarVM.isQPath = name=>name==='q'||name.startsWith('q.')||name.startsWith('q[');
VarVM.setQ = vr=>{
	if(!(vr instanceof Var))throw new TypeError('q must be a Var');
	if(window.q===vr)return vr;
	//CommentByCodex2026-12-10[ A new q invalidates nath and only q-relative ptrs. ]
	for(const holder of VarVM.varsWithQcache){
		if(holder.qcache?.ptr)holder.qcache.ptr.inPtrsDel(holder);
		holder.qcache={};
	}
	window.q=vr;
	return vr;
};
//Var.p is the main comparison in Var.best(); equal Var.p is tie-broken by Var.j if true, else Var.t.
VarVM.bestTieBreakerByJElseT = false;
VarVM.countCallsOfVarProxy = 0;
VarVM.decayingCountOfCallsOfVarProxy = 0;
VarVM.countCallsOfVarProxy_atLastDecayUpdate = null;
VarVM.saveProxyCallsHereIfIsListInsteadOfNull = [];
VarVM.updateDecayingCountOfCallsOfVarProxy = function(dt){
	let count = this.countCallsOfVarProxy;
	if(this.countCallsOfVarProxy_atLastDecayUpdate === null){
		this.countCallsOfVarProxy_atLastDecayUpdate = count;
		return this.decayingCountOfCallsOfVarProxy;
	}
	let callsSinceLastUpdate = count-this.countCallsOfVarProxy_atLastDecayUpdate;
	this.countCallsOfVarProxy_atLastDecayUpdate = count;
	return this.decayingCountOfCallsOfVarProxy =
		this.decayingCountOfCallsOfVarProxy*(1-dt)+callsSinceLastUpdate;
};
VarVM.dirtHead = null; //head of linkedlist of dirty/modified Var's that need theVar.nextState(dt) called even if dt is 0.
//the second list used during processing VarVM.dirtyHead, in case Var.listeners cause Var's to be dirty.
//FIXME If listeners cause Var's to become dirty aVar.makeDirty() during someOtherVar.nextState(dt), then
//it could break that it does not depend on order of Var's which nextState is called. Its supposed to be in batches,
//and the batch is now 2025-11-13 done in lamglLoopBody but TODO do the batch in VarVM.nextState(dt)
//which should sparsely only update Var's whose .p or .v could possibly be changed by calling nextState,
//so for example if .v is 0 and nothing else has changed, .p position would not change nomatter the dt,
//and .v wouldnt change either, so even if you have millions of Var objects it wont run most of those except as needed.
//This sparse running can in theory, by Var.listeners, move that sparse attention (set of Var's to update) on its own
//like some kind of automata but by whatever game rules players create from inside the game using the level editor.
VarVM.tempHead = null;

//CommentByCodex2026-12-10[ Named Edjoints have one canonical k; _n stays private. ]
VarVM.edjoints = Object.create(null);
VarVM.eh = Object.create(null);
VarVM.ejTypes = 'nxyzl';
VarVM.checkEj = ej=>{
	if(typeof ej!='string' || !DotPathSegmentRegex.test(ej)){
		throw new TypeError('Expected a single Var name part for Edjoint: '+ej);
	}
	return ej;
};
VarVM.edjoint=ej=>{
	VarVM.checkEj(ej);
	if(ej==='_n')throw new Error('_n is a private Edjoint, not a shared name');
	return VarVM.edjoints[ej]||(VarVM.edjoints[ej]=new Edjoint(null,ej));
};

//The app can replace this classifier. Inspect existing children without creating any.
VarVM.ringVar = vr=>{
	const pu = vr.pu;
	return pu.X && pu.Y && pu.Z && pu.R ? vr : (vr.up || vr);
};
Var.prototype.ringVar = function(){return VarVM.ringVar(this);};

//CommentByCodex2026-12-10[ Register an existing member's hand, not phantom axis Vars. ]
VarVM.ejHand = (ej,hand)=>{
	if(ej=='_n')return null;
	if(VarVM.eh[ej])return VarVM.eh[ej];
	if(!hand)return null;
	if(/_[xyz]$/.test(ej)){
		const stem=ej.slice(0,-2);
		hand=VarVM.eh[stem+'_x']||VarVM.eh[stem+'_y']||VarVM.eh[stem+'_z']||hand;
	}
	return VarVM.eh[ej]=hand;
};

VarVM.detachEdjoint = (vr,redistributeMass=true)=>{
	const old=vr.k,ej=old.ej,members=old.es,count=members.size;
	if(count>1){
		members.delete(vr);
		const own=old.copyFor(vr);
		if(redistributeMass){
			own.am=old.am*count;
			old.am=old.am*count/(count-1);
		}
		vr.k=own;
	}else old.ej='_n';
	if(ej!='_n' && count==1){
		delete VarVM.edjoints[ej];
		if(!/_[xyz]$/.test(ej)){
			delete VarVM.eh[ej];
		}else{
			const stem = ej.slice(0,-2);
			if(!VarVM.edjoints[stem+'_x'] && !VarVM.edjoints[stem+'_y'] &&
				!VarVM.edjoints[stem+'_z']){
				for(const type of 'xyz')delete VarVM.eh[stem+'_'+type];
			}
		}
	}
	vr.k.ej='_n';
	return members;
};

VarVM.forEachRingEj = (vr,func)=>{
	const type = vr.ei();
	if(type<1 || type>3){func(vr);return;}
	const ring = vr.ringVar();
	const stem = vr.ej.slice(0,-2);
	const visit = other=>{
		const ei = other.ei();
		if(ei>=1 && ei<=3 && other.ej.slice(0,-2)==stem && other.ringVar()===ring)func(other);
	};
	visit(ring);
	for(const name in ring.pu)visit(ring.pu[name]);
};

Var.prototype.setEj = function(ej,markChange=true,isLoad=false){
	VarVM.checkEj(ej);
	if(ej==this.k.ej)return this;
	delete this.cache.ei;
	//CommentByCodex2026-12-10[ Undo changes only when Edjoint topology changes. ]
	if(!isLoad&&(ej!='_n'||!this.undo.k))this.undo.k=this.k.snapshot();
	//CommentByCodex2026-12-10[ Loading supplies mass; do not divide restored mass again. ]
	const oldMembers = VarVM.detachEdjoint(this,!isLoad);
	if(oldMembers)for(const member of oldMembers)member.makeDirty();
	if(ej!='_n'){
		const target=VarVM.edjoint(ej),source=this.k;
		let p=source.pp,v=source.vv;
		if(target.es.size&&!isLoad){
			const targetMass=target.am?1/target.am:Infinity,sourceMass=source.am?1/source.am:Infinity;
			const totalMass=targetMass+sourceMass;
			//CommentByCodex2026-12-10[ Join p/v by mass; shared am is inverse total mass. ]
			p=targetMass===Infinity&&sourceMass===Infinity?(target.pp+source.pp)/2:
				targetMass===Infinity?target.pp:sourceMass===Infinity?source.pp:
				(target.pp*targetMass+source.pp*sourceMass)/totalMass;
			v=targetMass===Infinity&&sourceMass===Infinity?(target.vv+source.vv)/2:
				targetMass===Infinity?target.vv:sourceMass===Infinity?source.vv:
				(target.vv*targetMass+source.vv*sourceMass)/totalMass;
			target.am=totalMass===Infinity?0:1/totalMass;
			target.dp+=source.dp;target.dv+=source.dv;target.gr+=source.gr;
			target.mn=Math.max(target.mn,source.mn);target.mx=Math.min(target.mx,source.mx);
			target.kv+=source.kv-source.cv;
		}else if(!target.es.size){
			for(const field of varKNumberFields)target[field]=source[field];
			target.ee=[...source.ee];
		}
		target.eh=VarVM.ejHand(ej,source.eh);
		for(const member of source.es){member.k=target;target.es.add(member);}
		source.es.clear();
		target.setNow(p,v);
		//Existing local XYZ companions already agree; a newly joined axis adopts their angle.
		let companion = null;
		VarVM.forEachRingEj(this,other=>{
			if(other!==this && (!companion || other.nath()<companion.nath()))companion = other;
		});
		if(companion)this.k.ea = companion.ea;
		for(const member of this.k.es)member.makeDirty();
	}
	if(markChange)this.touch();
	return this.makeDirty();
};

Var.prototype.setEa = function(angle,markChange=true){
	if(typeof angle!='number' || !Number.isFinite(angle))throw new TypeError('Elbow angle must be finite');
	const tau = Math.PI*2;
	angle %= tau;
	if(angle<0)angle += tau;
	if(angle==0)angle = 0;
	VarVM.forEachRingEj(this,other=>{
		if(other.k.ea!==angle){
			other.k.ea = angle;
			if(markChange)other.touch();
			other.makeDirty();
		}
	});
	return this;
};

Var.prototype.ei = function(){return this.ca('ei',vr=>
	vr.ej==='_n'?0:/_[xyzl]$/.test(vr.ej)?VarVM.ejTypes.indexOf(vr.ej.slice(-1)):4);};
//CommentByCodex2026-12-10[ Cache only small derived values; no tensors. ]
Var.prototype.ca = function(name,makeValue){
	let value=this.cache[name];
	if(value===undefined)value=this.cache[name]=makeValue(this);
	return value;
};
Var.prototype.ejSize = function(){return this.k.es ? this.k.es.size : 0;};
Var.prototype.eeX = function(){return this.ee[0];};
Var.prototype.eeY = function(){return this.ee[1];};
Var.prototype.eeZ = function(){return this.ee[2];};
Var.prototype.ehX = function(){return this.eh[0];};
Var.prototype.ehY = function(){return this.eh[1];};
Var.prototype.ehZ = function(){return this.eh[2];};

//CommentByCodex2026-12-10[ Any valid path part may name an Edjoint. When join()
//has no supplied name, this deterministic hash avoids accidental collisions;
//a caller can still deliberately reuse the generated name. ]
VarVM.chooseEjName = (a,b,type='l')=>{
	if(type.length==2 && type[0]=='_')type = type[1];
	if(!'xyzl'.includes(type) || type.length!=1)throw new TypeError('Expected x, y, z or l');
	const paths = [a.nath(),b.nath()].sort();
	return 'Ej'+Hash.bytes32ToBase58(Hash.sha256(Unicode.stringToBytes(JSON.stringify(paths)))).slice(-16)+'_'+type;
};

Var.prototype.join = function(target){
	if(typeof target=='string'){
		VarVM.checkEj(target);
		const type=/_[xyzl]$/.test(target)?VarVM.ejTypes.indexOf(target.slice(-1)):4;
		if(this.ei() && target!='_n' && this.ei()!=type)throw new Error('Cannot join different Edjoint types');
		return this.setEj(target);
	}
	if(!(target instanceof Var))throw new TypeError('join expects a Var or Edjoint string');
	if(target===this)return this;
	const mine = this.ei(),theirs = target.ei();
	if(mine && theirs && mine!=theirs)throw new Error('Cannot join different Edjoint types');
	if(!mine && !theirs){
		//Two untyped scalars form a lone Edjoint; callers can choose an axis string explicitly.
		const name = VarVM.chooseEjName(this,target);
		this.setEj(name);
		target.setEj(name);
	}else if(!theirs){
		target.setEj(this.ej);
	}else{
		this.setEj(target.ej);
	}
	return this;
};

Var.prototype.setNow = function(p,velocity){
	this.k.setNow(p,velocity===undefined?this.k.vv:velocity);
	return this.makeDirty();
};
Var.prototype.ejSetNow = function(p,velocity){
	return this.setNow(p,velocity);
};

VarVM.removeQueuedVar = (vr,head,next)=>{
	let prev = null,node = VarVM[head],target=vr.k;
	while(node){
		if(node===target){
			if(prev)prev[next] = node[next];else VarVM[head] = node[next];
			node[next] = undefined;
			return;
		}
		prev = node;
		node = node[next];
	}
};
VarVM.retireVar = vr=>{
	if(VarVM.nextStateRunning){
		const events=VarVM.eventVars;
		for(let i=0;i<events.length;i++)if(events[i]===vr)events[i]=null;
	}
	//CommentByCodex2026-12-10[ An inbound ptr recreates its target only on its next read. ]
	if(vr.cache.inPtrs){
		for(const holder of vr.cache.inPtrs){
			if(holder.cache.ptr===vr)delete holder.cache.ptr;
			if(holder.qcache?.ptr===vr)delete holder.qcache.ptr;
		}
		vr.cache.inPtrs.clear();
	}
	const ptr=vr.qcache?.ptr||vr.cache.ptr;
	if(ptr)ptr.inPtrsDel(vr);
	vr.qcache=null;
	delete vr.cache.ptr;
	VarVM.varsWithQcache.delete(vr);
	const oldMembers = VarVM.detachEdjoint(vr);
	if(oldMembers)for(const member of oldMembers)member.makeDirty();
	VarVM.removeQueuedVar(vr,'dirtHead','dirtNext');
	//CommentByCodex2026-12-10[ A queued k stays in this batch; it may now have no members. ]
	vr.k.es.delete(vr);
	vr.pu='var_deleted';
	return vr;
};

//The two intrusive lists hold shared k objects, not duplicate member Vars.
VarVM.popDirt = function(){
	if(VarVM.dirtHead){
		let k = VarVM.dirtHead;
		VarVM.dirtHead = k.dirtNext;
		k.dirtNext = undefined;
		return k;
	}else{
		return null;
	}
};

VarVM.popTemp = function(){
	if(VarVM.tempHead){
		let k = VarVM.tempHead;
		VarVM.tempHead = k.tempNext;
		k.tempNext = undefined;
		return k;
	}else{
		return null;
	}
};

VarVM.pushDirt = function(k){
	k.dirtNext = VarVM.dirtHead;
	VarVM.dirtHead = k;
	return k;
};

VarVM.pushTemp = function(k){
	k.tempNext = VarVM.tempHead;
	VarVM.tempHead = k;
	return k;
};

VarVM.velocitySleepThreshold = 1e-6;
VarVM.nextStateRunning = false;
//CommentByCodex2026-12-10[ Reuse event slots; topology edits cannot repeat a callback. ]
VarVM.eventVars = [];

//Each shared k integrates once; p/v mirrors are checked before it advances.
VarVM.nextState = dt=>{
	if(typeof dt!='number' || !Number.isFinite(dt))throw new TypeError('dt must be finite');
	if(VarVM.nextStateRunning)throw new Error('Reentrant Var update');
	VarVM.nextStateRunning=true;
	let firstError = null;
	let k;
	try{
		//CommentByCodex2026-12-10[ Freeze this batch; new dirt stays for the next cycle. ]
		while(k=VarVM.popDirt())if(k.tempNext===undefined)VarVM.pushTemp(k);
		for(let k=VarVM.tempHead;k;k=k.tempNext){
			try{
				//CommentByCodex2026-12-10[ Joined-away states have no members or future work. ]
				if(!k.es.size)continue;
				k.nextState(dt);
				if(k.isDirtyByContent()&&k.dirtNext===undefined)VarVM.pushDirt(k);
			}catch(error){
				if(!firstError)firstError = error;
			}
		}
		//Snapshot membership before callbacks; retain array capacity, not Var references.
		const events=VarVM.eventVars;
		let eventCount=0;
		while(k=VarVM.popTemp())for(const vr of k.es)events[eventCount++]=vr;
		for(let i=0;i<eventCount;i++){
			const vr=events[i];events[i]=null;
			if(vr)try{vr.fireEvents();}catch(error){if(!firstError)firstError=error;}
		}
	}finally{
		VarVM.nextStateRunning=false;
	}
	if(firstError)throw firstError;
};

//no prototype so theres no .toString() .prototype etc in it. Useful for sandboxing.
var newVeryEmptyMap = ()=>{
	let map = {};
	Object.setPrototypeOf(map,null);
	return map;
};

const EmptySimpleMap = Object.freeze(newVeryEmptyMap());

//Any function (of Var param) added by this.listen(vr=>{ console.log('listened to '+vr.path()+'.p='+vr.p); }),
//then fireEvents calls each of those on (fixme it should say "(anc,me,EmptySimpleMap)" where anc means
//ancestor this.up.up.up for example) or self aka this.
//ancestor or self. me param right after that is where
//the Var event happened, such as a change of its .p or .v),
//this Var. That sentence was too long, fixme. The event system does not create heap objects, but listeners may.
Var.prototype.fireEvents = function(){
	const me=this;
	for(let anc=me;anc;anc=anc.up){
		if(!anc.listeners)continue;
		for(const listener of anc.listeners)listener(anc,me,EmptySimpleMap);
	}
};

const ExampleVarListener = (ancestorOrSelfVar,selfVar,map)=>{
	console.log('ExampleVarListener event ancestorOrSelfVar='+ancestorOrSelfVar+' selfVar='+selfVar+' map='+JSON.stringify(map));
};
//do this in startBellsack V.listen(ExampleVarListener); //when root changes look for that on browser console. Root doesnt normally change.

//Like addEventListener. listener(ancestorOrSomeVar,someVar,{..optional details but is not used as of 2025-11-13..}).
//Search for "listener(ancestorOrSelfVar,selfVar,{}) so possible future expansion of the event system to get events"
//for more comments about it. Gets events of Var.fireEvents() which occurs when you VarVM.nextState(dt).
//There is no event for the creation or deletion of childs cuz mathly its a vector with value p=0 v=0 everywhere not specified,
//but in some 
Var.prototype.listen = function(listener){
	console.log(this.path()+'.listen('+listener+')');
	if(!this.listeners){ //Set of function
		this.listeners = new Set();
		//TODO if all listeners are removed for some time from this Var, get rid of the Set to save memory?
		//Most Var's wont have any listeners so its probably not a problem.
	}
	this.listeners.add(listener);
};

//opposite of Var.listen(listener)
//Test this by deleting the top panel containing q.Opt.IsGraphicsDebug checkbox
//and verify q.Opt.IsGraphicsDebug.listeners doesnt contain its listener anymore
//but did before the deletion. Successful test 2025-11-16-930aET.
Var.prototype.unlisten = function(listener){
	console.log(this.path()+'.unlisten('+listener+')');
	if(this.listeners){ //Set of function
		this.listeners.delete(listener);
	}
};

Var.prototype.unlistenAll = function(){
	if(this.listeners){ //Set of function
		this.listeners.clear();
	}
};

/* 225-11-13-820pET
Var*.js in Bellsack now has an event/listener system. Its still a many dimensional vector system for game states. If you change the .p position or .v velocity the usual ways (theVar.dp dv kv mn mx etc) then call theVar.makeDirty() it schedules the Var for events.

anc/ancestor is not used yet. me is the Var the event happened in. map is {} so its basiclly just the Var itself with no event details.

When I turn this event system on with the IsNewEventSystemY2025M11 checkbox, I noticed it bypassed my "only ball physics" checkbox and the walls/terrain started moving on its own, as if "only ball physics" was unchecked, so I knew the events were working.

http://V.Bellsack.Hello.World.listen((anc,me,map)=>{ console.log('me='+me.path()+' p='+me.p); });
                                             
Bellsack353.html:2354 v['FIXMEESCAPE_Bellsack']['FIXMEESCAPE_Hello']['FIXMEESCAPE_World'].listen((anc,me,map)=>{ console.log('me='+me.path()+' p='+me.p); })
undefined
http://V.Bellsack.Hello.World.set(2)
                                             
Var {big: null, t: 0, name: 'World', cache: {â€¦}, up: Var, â€¦}
VM1364:1 me=v['FIXMEESCAPE_Bellsack']['FIXMEESCAPE_Hello']['FIXMEESCAPE_World'] p=2
http://V.Bellsack.Hello.World.dp += 20
                                             
20
http://V.Bellsack.Hello.World.makeDirty()
                                             
Var {big: null, t: 0, name: 'World', cache: {â€¦}, up: Var, â€¦}
VM1364:1 me=v['FIXMEESCAPE_Bellsack']['FIXMEESCAPE_Hello']['FIXMEESCAPE_World'] p=2.3333333333333335


Lambda Rick ðŸ´â€â˜ ï¸/acc
@benrayfield
Â·
13s
The event system in theory works the same nomatter the order of events in 1 video frame of the game. They get batched together and sum into temp vars then are merged.
Lambda Rick ðŸ´â€â˜ ï¸/acc
@benrayfield
Â·
14m
It does not create heap objects for events so it can in theory handle many millions of events per second.
*/

//idempotent, adds this Var to VarVM.dirtHead linked list
//unless its already in that or VarVM.tempHead list as marked by this.dirtNext!==undefined.
Var.prototype.makeDirty = function(){
	//CommentByCodex2026-12-10[ Queue the shared k once; setters do this for callers. ]
	const k=this.k;
	if(k.dirtNext===undefined){k.dirtNext=VarVM.dirtHead;VarVM.dirtHead=k;}
	return this;
};

Var.prototype.makeDirtyIf = function(){
	if(this.isDirtyByContent())this.makeDirty();
	return this;
};
Var.makeDirtyIf = Var.prototype.makeDirtyIf;

//true if its been marked as dirty by makeDirty.
Var.prototype.isDirtyByList = function(){
	return this.dirtNext!==undefined || this.tempNext!==undefined;
};

//true if is actually dirty by content, which can occur
//after changing many .dp .dv .kv etc fields before calling makeDirty.
//nextState(dt) can change this. So can any code that adds to .dp .dv etc then calls makeDirty.
//Dirty means it needs nextState(dt), so if it has nonzero velocity thats true,
//same as if certain other fields are nonzero or do not equal certain constants etc.
//This does not check .pr .ps (spring holding .p in a parabola shaped
//energy well) or Edjoints/Lit_ej/Ej_/Lit$ej/Ej$.
//(UPDATe: Lit$ej/Ej$ would be L$ej/Ej$ cuz Lit$ became L$ and Ptr$ became P$
//and Lits$ became Ls$ and Ptrs$ became Ps$).
Var.prototype.isDirtyByContent = function(){
	return this.k.isDirtyByContent();
};


Var.prototype.potenNearPairs = function(funcOf2VarParams){
	return potenNearPairs(this.ns(), this.Cx.p, this.Cy.p, this.Cz.p, this.Cr.p, this.Cc.p, funcOf2VarParams);
};

Var.prototype.diffeqNearPairs = function(funcOf2VarParams){
	return diffeqNearPairs(this.ns(), this.Cx.p, this.Cy.p, this.Cz.p, this.Cr.p, this.Cc.p, funcOf2VarParams);
};

//like diffeqNearPairs but only returns a float.
//ns is namespace aka room such as v.Bellsack.Room5
var potenNearPairs = (ns,cx,cy,cz,cr,cc,funcOf2VarParams)=>{
	Err('TODO');
};

//returns a Map of Var to vec4 (todo fix that design it would be slow) OR mods the Var's in the 2 params of funcOf2VarParams
//such as bellCurve.X.dp bellCurve.X.dv bellCurve.X.mx etc.
//FIXME make them funcs on their own not built into a Var? or have both?
//cx cy cz are sphere center. cr is its radius. within that, vars whose Cx Cy Cz are both inside that sphere,
//are found and further filtered by they have to be within cc center-to-center-distance from eachother.
var diffeqNearPairs = (ns,cx,cy,cz,cr,cc,funcOf2VarParams)=>{
	//TODO also need ability to filter them by Odos$ or whatever paths and child.child.child Lone.Lone.Abc etc.
	Err('TODO Sak, and move Sak to Var*.js or stop hardcoding it in Var*.js, as its currently in Bellsack*.js, all in script tags not separate files but u can separate files');
};

//Returns a new child, that doesnt	exist (or isnt loaded, someone else in same namespace might have made it).
//is random but you might want autoinc or something like that. TODO?
Var.prototype.new = function(optionalPrefix, optionalSuffix){
	let prefix = optionalPrefix||'v'; //renaming V to v, as root. //let prefix = optionalPrefix||'V';
	let suffix = optionalSuffix||'';
	let name;
	do{
		name = prefix+(''+(1e9+randInt(1e9))).substring(1)+suffix; //like 'V123456789'
	}while(this.pu[name]);
	return this[name];
};

var randInt = max=>((Math.random()*max)|0);

//FIXME make this smaller
//var DefaultEpsilon = window.DefaultEpsilon = 2**-7; //FIXME which scripts (of the 3 in this html) use this?
var DefaultEpsilon = 2**-12; //FIXME is this small enuf? is it for float32 or float64?

var timeOffset_ = performance.timing.navigationStart;

//UTC seconds with fraction. More precise than Date.now()*.001. Chrome seems to have 4 digits after decimal point, and brave and firefox 3 digits.
var time = ()=>((timeOffset_+performance.now())*.001);

var timeIdPrev = 0;

const twoIntsOverlappingADouble = new Int32Array(2);
const doubleOverlappingTwoInts = new Float64Array(twoIntsOverlappingADouble.buffer);


const low32BitsOfDouble = function(d){ //littleEndian
	doubleOverlappingTwoInts[0] = d;
	return twoIntsOverlappingADouble[0];
};
	
const high32BitsOfDouble = function(d){ //littleEndian
	doubleOverlappingTwoInts[0] = d;
	return twoIntsOverlappingADouble[1];
};

const twoIntsToDouble = function(highInt, lowInt){
	twoIntsOverlappingADouble[0] = lowInt;
	twoIntsOverlappingADouble[1] = highInt;
	return doubleOverlappingTwoInts[0];
};

//If its a positive double and not the max possible positive double, returns the smallest double thats bigger.
//https://twitter.com/benrayfield/status/1715188907145343046
//Fixed it so its rolling over from 1-epsilon to 1 to 1+epsilon right now.
const nextUpPositiveDouble = function(d){ //littleEndian
	doubleOverlappingTwoInts[0] = d;
	twoIntsOverlappingADouble[0]++; //low 32 bits
	if(!twoIntsOverlappingADouble[0]){ //if wraps around back to 0
		twoIntsOverlappingADouble[1]++; //carry
	}
	return doubleOverlappingTwoInts[0];
};

/*returns a float64 that is bigger than the last float64 returned by this and is as close to the current UTC time as possible.
..
Tested this on (Double.doubleToLongBits(1697766252.4079208)-Double.doubleToLongBits(1697766252.3960001)) in java which returned 49999.
I generated those 2 doubles on browser console in brave by:
x = TinyGlsl.time();
1697766252.3960001
for(let i=0; i<49999; i++) x = TinyGlsl.nextUpPositiveDouble(x)
1697766252.4079208
This works cuz all the positive finite doubles are sorted the same way as their raw long/int64 bits. The negatives come after that cuz high bit / sign bit is 1.
Name these tid (Time ID), like put that in webgl/glsl and canvas objects to know what time created them so can try deleting them in that same order or reverse order???
*/
var TimeId = ()=>{
	let now = time();
	return timeIdPrev = Math.max(now, nextUpPositiveDouble(timeIdPrev));
};

//does not call system clock. just increments by nextUpPositiveDouble. Is always bigger than the last call of TimeId() and the last call of FastTimeId().
var FastTimeId = ()=>(timeIdPrev = nextUpPositiveDouble(timeIdPrev));

//put a tid field (timeId) on the object if it doesnt already have one (0 doesnt count), then return the object.
//Example: let floats = TinyGlsl.putTid(new Float32Array(100));
var putTid = ob=>{
	if(!ob.tid){
		ob.tid = TimeId();
	}
	return ob;
};

//same as TinyGlsl.putTid(ob).tid but usually faster. Returns the timeId of the object, and creates one if it doesnt have it yet.
var tid = ob=>(ob.tid || putTid(ob).tid);

var tidComparator = (a,b)=>{
	//cant subtract cuz might lose the difference to roundoff
	let aTid = TinyGlsl.tid(a); //FIXME Lamgl replaced TinyGlsl
	let bTid = TinyGlsl.tid(b);
	if(aTid < bTid) return -1;
	if(aTid > bTid) return 1;
	return 0;
};

//a js {} to sort by valA.tid, valB.tid, etc.
var tidComparatorForMapKeys = map=>{
	return function(a,b){
		return TinyGlsl.tidComparator(map[a],map[b]);
	};
};

//This should be a little more than the common epsilon of 1 for pixel coordinates (1 pixel over)
//so it can jump a little past that. If its 1, it moves a little too slow. If 2 its noticably jumpy.
//var DefaultGp = 1.5; //normal
//var DefaultGp = -1.5; //fixme
//var DefaultGp = 11.5;
//var DefaultGp = -11.5;
//var DefaultGp = -.1;
//var DefaultGp = .1;
//var DefaultGp = .2;
var DefaultGp = 0;
//var DefaultGp = 5.5;
//var DefaultGp = 15.5;

//console.error('TODO merge Var.prototype.touch into Var.prototype.makeDirty but dont call TimeId() that often cuz system clock could be the bottleneck in modding vars in that case. Instead only call TimeId() in lamglLoopBody once and call ...');
var varTouchParamToMap = param=>{
	if(param === undefined){
		return {addJ:1, t:TimeId()};
	}else if(typeof param === 'number'){
		return {t:param};
	}else{
		return param;
	}
};

Var.prototype.touchRecur = function(param){
	this.touch(param);
	for(const k in this.pu){
		this.pu[k].touchRecur(param);
	}
	return this; //for chaining calls
};

/*
2026-8-26: Var.j is being added for distributed synchronization.

Var.t and Var.j describe different kinds of ordering.

Var.t (Time) is a time label. Calling touch() normally sets t to TimeId(), which gives
a unique UTC time in this JavaScript context. Passing a number directly to
touch keeps the older API behavior of setting t to that number. Var.t remains
useful for recording when something happened, local bookkeeping, debugging,
and compatibility with data and code that already contain t.

Var.j (Jump) is a nondecreasing logical version for this exact Var's p and v. Var.j
does not increase proportionally to time. It is intentionally jumpy. A caller
can add a small amount for a weak local update, a larger amount for an ordinary
network write, or a much larger amount when an event must override competing
simulation updates. These jumps are priorities between versions, not seconds,
frames, network sequence numbers, or measurements of elapsed time.

A synchronization protocol can choose Var.t or Var.j as its winner rule, but
it must not use both winner rules at once for the same merge. A Var can contain
both t and j at the same time, but every participant must agree which one
decides which p and v win. A state can have a newer t but a lower j, or an older
t but a higher j. Mixing the two winner rules can make participants choose
different values and prevent convergence. The synchronization design described
below chooses Var.j as the winner rule. Var.t remains present but does not
participate in that winner decision.

The synchronization rule is: for the same exact Var, always keep the p and v
belonging to the highest Var.j, regardless of Var.t. An incoming state with a
higher j replaces the current p and v even when its t is older. An incoming
state with a lower j cannot replace them even when its t is newer. The t value
must therefore not be used to override the decision made by j.

This rule addresses a distributed-simulation problem. Several browsers may be
simulating and writing the same Var while messages between them are delayed.
If newest wall-clock t always won, each browser would usually have advanced its
local simulation after the remote write was sent. It would then reject the
remote write as old, even when that write represents an important action. The
browsers could continue producing locally newer timestamps and permanently
diverge.

Var.j instead lets writers express how strongly an update should win. A local
prediction can make a small jump. A browser currently doing ordinary shared
simulation can make larger jumps. A discrete action that must be observed by
the other browsers can make a much larger jump. After a browser receives a
higher j, its later changes continue upward from that received j. A large jump
does not create a permanent owner or write lock: any browser can later write
the Var by producing a still higher j.

This is a cooperative game-theory rule, not a security boundary. A writer that
uses unnecessarily huge jumps can suppress reasonable writers until their j
values catch up. Callers must therefore use agreed jump sizes, never decrease
j, and use finite values large enough that adding them actually changes the
JavaScript Number.

Var.j applies separately to each exact Var. It does not apply to that Var's
parent, children, or siblings. Updating a parent's j does not make its children
newer, and updating a child's j does not make its parent newer. Recursive touch
operations touch each visited Var independently. There is also no implied
atomic group: related Vars can have different winning j values.

Server-assigned tNet values solve a separate transport problem. A tNet range
determines which accepted updates are sent through the network without losing
or repeatedly sending ranges. Var.j determines which competing p and v win at
one Var. Var.t records time. None of those three orderings should be substituted
for either of the others.

Equal j values do not establish an order between different p and v values.
Writers should avoid producing conflicting states with equal j, or the network
merge layer must use one explicitly defined tie rule. Var.t must not silently
become that tie rule unless the protocol deliberately specifies it.

Var.tp and Var.tv remember p and v at the last touch. They let touchIfTpv detect
p or v being changed directly. They are local bookkeeping and do not decide
which network state wins.

The touch parameter can be:
- undefined: use {addJ:1, t:TimeId()}.
- a number: preserve the older behavior by setting only t.
- an options map: independently apply addJ andOr t.

A missing addJ leaves j unchanged. A missing t leaves t unchanged. In
particular, touch({addJ:n}) performs a j-only jump without changing t.
*/
Var.prototype.touch = function(param){
	let map = varTouchParamToMap(param);
	if(map.addJ !== undefined){
		this.j += map.addJ;
	}
	if(map.t !== undefined){
		this.t = map.t;
	}
	this.tp = this.p; //tp and tv are the p and v values at the last touch.
	this.tv = this.v;
	return this; //for chaining calls
};

//If p or v changed since the last touch (not counting if it already changed back, a rare case),
//touch using param. With no param, this adds 1 to j and updates t to TimeId().
Var.prototype.touchIfTpv = function(param){
	if((this.p != this.tp) || (this.v != this.tv)){
		this.touch(param);
	}
};

Var.prototype.touchIfTpvRecursive = function(param){
	this.touchIfTpv(param);
	for(let name in this.pu){
		this.pu[name].touchIfTpvRecursive(param);
	}
};

//delete me from the local V/Var tree
Var.prototype.canDel = function(){
	if(!this.up) return false;
	for(let key in this.pu) return false;
	return true;
};

Var.prototype.del = function(){
	if(!this.up){
		Err('Already is root V/Var, cant del: '+this.path());
	}
	for(let key in this.pu){
		Err('Cant del Var with child '+key+', delete childs first or use delTree: '+this.path());
	}
	VarVM.retireVar(this);
	delete this.up.pu[this.name];
	delete this.up[this.name];
	//FIXME this.up still exists, so if this.abc.def.ghi still exists then ghi.up.up... will still find this and parents.
};

Var.prototype.canDelTree = function(){
	if(!this.up) return false;
	for(let key in this.pu){
		if(!this.pu[key].canDelTree()) return false;
	}
	return true;
};

//2026-8-12: This does not special-case ptrs whose holder Var is also inside this
//subtree. If any node in the subtree has incoming ptrs in cache.inPtrs, even from
//another node in this same subtree, canDelTree() returns false and delTree() throws.
Var.prototype.delTree = function(){
	if(!this.canDelTree()){
		Err('Cant delTree Var with root or incoming ptrs in subtree: '+this.path());
	}
	let childs = [];
	for(let key in this.pu){
		childs.push(this.pu[key]);
	}
	for(let child of childs){
		child.delTree();
	}
	this.del();
};

//copy copyMe.p to this.p, copyMe.v to this.v, etc, but nothing in this.pu (childs) cuz thats not local.
//Its only the fields that count as longterm game state, not temp vars used DURING a physics cycle like this.gr.
//Does not copy .ep or .am cuz those are set once in code in the varName/*p v e a*/ syntax,
//which I might change to include pr ps cv and maybe more, but i might leave that to the fieldEditor UI etc.
Var.prototype.closeChilds = function(){
	for(const name of Object.keys(this.pu)){
		VarVM.resetRetiredSubtree(this.pu[name]);
		delete this[name];
	}
	this.pu=Object.create(null);
	return this;
};
//mc and pt are intentionally ordinary directly readable/writable fields.
//Call enforceStructure() after changing either one when existing children need immediate normalization/closure.
//CommentByCodex2026-12-10[ mc and pt are metadata; callers choose enforcement policy. ]

Var.prototype.copyLocalFrom = function(copyMe){
	this.setEj(copyMe.ej,false,true);
	this.pp = copyMe.p;
	this.vv = copyMe.v;
	this.j = copyMe.j;
	this.t = copyMe.t;
	this.tp = copyMe.tp; //not copied to/from tomcat, is only for updating .t
	this.tv = copyMe.tv; //not copied to/from tomcat, is only for updating .t
	this.pr = copyMe.pr;
	this.ps = copyMe.ps;
	this.cv = copyMe.cv;
	this.ts=copyMe.ts;
	this.gp=copyMe.gp;
	this.ep=copyMe.ep;
	this.am=copyMe.am;
	this.mc=copyMe.mc;
	this.pt=copyMe.pt;
	this.setEa(copyMe.ea,false);
	this.makeDirty();
};

Var.prototype.Mn = function(val){
	this.mn = Math.max(this.mn,val);
	return this.makeDirty();
};

Var.prototype.Mx = function(val){
	this.mx = Math.min(val, this.mx);
	return this.makeDirty();
};

//does both Mn and Mx. Same as setting this.p (after this.nextState(dt)) but if others have set this.mn or this.mx
//and the value this sets it to is not in that allowed range, it does not get set at all. Thats to keep it independent
//of the order Var's are updated, which is less important in Blob Monsters Game than it was in dagball cuz Var is so
//far 2024-11-23 only used in 1 Gob/monster at a time, but in dagball they have EdJoint's. Might add EdJoints here later.
//Var.prototype.MnMx = function(val){
Var.prototype.set = function(val){
	this.mn = Math.max(this.mn,val);
	this.mx = Math.min(val, this.mx);
	return this.makeDirty();
};

//get namespace
//TODO "2026-4-15 considering using 'q' instead of 'ns' such as v.Bellsack.Room5.Abc might be named q.Abc"?
Var.prototype.ns = function(){
	if(this.h <= 1){
		if(this.h == 0) throw Error('This is root Var, which namespaces are childs of.');
		return this;
	}
	return this.up.ns();
};

/*specific to Blob Monsters Game
//gets the Game (like V.testnet.game) of the namespace, even if this is like V.testnet.someGob555
Var.prototype.getGameVar = function(){
	return this.ns().game; //TODO multiple views, each a Game instance.
};

Var.prototype.getGame = function(){
	return this.getGameVar().getOb(); //Game instance
};*/

//added 2025-7-5, not tested
Var.prototype.z = function(){
	//return this.cache.constZ!==undefined ? this.cache.constZ : (this.pu.Z || this.Z).p;
	return this.Z.p; //the Proxy is prototype of prototype of each Var so is only touched when childs dont exist
};

Var.prototype.y = function(){
	//Var.constY and .constX are created if isTileString(Var.name)
	//return (this.constY!==undefined) ? (this.constY) : ((this.pu.Y || this.Y).p);
	return this.Y.p; //the Proxy is prototype of prototype of each Var so is only touched when childs dont exist
};

Var.prototype.x = function(){
	//return this.cache.constX!==undefined ? this.cache.constX : (this.pu.X || this.X).p;
	return this.X.p; //the Proxy is prototype of prototype of each Var so is only touched when childs dont exist
};

//used on Var.name or Var.big of a tile, like tile1971585409951104$tsLwEmG1RXpu2SgiNDErGbSemnRdoj2eTL1FNBOjstF
//or the longer form that goes in .big or the shorter form thats a literal instead of a hash after the first $.
var isTileString = s=>/^tile\d{1,16}\$/.test(s);

var tileStringToQuadTile = s=>{ //returns a QuadTile containing all the info in the string. TODO merge some of the code from Tile.toVar() into this.
	/*let i = s.indexOf('$');
	let base64 = s.substring(i+1);
	let tileNum = parseFloat(s.substring('tile'.length, i)); //0 to (2**53)-1, an integer.
	let height = SquareH(tileNum);
	let quadBytes = base64ToBytes(base64);
	return new Quad(height, quadBytes);
	*/
	let square = tileStringToSquare(s);
	return new QuadTile(square, new Quad(SquareH(square), tileStringToBytes(s)));
};

//0 to (2**53)-1, an integer. Use with SquareY SquareX SquareH and Square(h,y,x)
var tileStringToSquare = s=>parseFloat(s.substring('tile'.length, s.indexOf('$')));

var tileStringToH = s=>SquareH(tileStringToSquare(s));

//top Y. 1<<height is y height and x width.
var tileStringToY = s=>SquareY(tileStringToSquare(s));

//left X. 1<<height is y height and x width.
var tileStringToX = s=>SquareX(tileStringToSquare(s));

//is either the sha256 of the .big form or is the bytes for a Quad, so check if its the Var.name vs Var.big.
var tileStringToBytes = s=>base64ToBytes(s.substring(s.indexOf('$')+1));

//this.big can be a [] list of strings that get joined by \n, normally 1 line each,
//or a single string, or null/undefined to just use .name.
//.name is derived from .big if it exists. someVar.name == ('PrefixOfBigIncludingTheFirst$'+Hash.sha256(someVar.bigSt())),
//or if .bigSt() contains no '$' then it just puts some default prefix.
//it used to be gob$ (in Blob Monsters Game) but i think '$' is an ok prefix by itself.
Var.prototype.bigSt = function(){
	if(this.big === undefined || this.big == null){ //todo pick one, dont do undefined and null
		return this.name; //or ''? or null?
	}else if(typeof(this.big)=='string'){
		return this.big;
	}else{
		return this.big.join('\n');
	}
}

//lazy create ob (Gob or Game, depending on var path ends with .game or not, todo multiple views/games).
Var.prototype.getOb = function(){
	if(this.ob){
		return this.ob;
	}else{
		let bigSt = this.bigSt();
		console.err('//FIXME cant have Sak (which is created in Bellsack*.js (maybe will rename to Sak*.js?) in this Var*.js. reorganize.');
		if(bigSt.startsWith('Sak$')){
			return this.ob = Sak.trySakEval(bigSt);
		}
		/*
		if(this.h == 2){
			//raise this.t which is a unique (in this browser tab, not across network) UTC time (TimeId())
			//When multiple QuadTiles are at the same square,
			//TODO uses touch time (QuadTile.bo.t) to keep newest and turn older ones off,
			//but across network (TODO its still just 1 computer as of 2025-2-23) it wont trust .t and syncs by .p mainly.
			//Locally we use .t in some cases to choose .p values, and .e tries (within security rules) to stay equal to .p
			//when near the Y X of the view area, so it should all fit together.
			this.touch();
			let text = this.text();
			if(text.startsWith('(') || text.startsWith('gob$')){
				let game = this.getGame(); //likely a sibling, and game.influence===this.getGameVar()
				//text is a js lambda (brain) whose params if evaled should be Var objects, returns list of int voxels
				//fails cuz text is not evaled, is still a string: return this.ob = new Gob(game, text);
				let jsLambdaAsGobBrain = game.tryEval(text);
				return this.ob = new Gob(game, jsLambdaAsGobBrain);
			}else if(text == 'game'){
				//like V.testnet.game is the default path of the game,
				//but todo multiple games/views at once of each namespace.
				return this.ob = new Game(this);
			}else if(isTileString(this.name)){
				let qt = tileStringToQuadTile(this.big || this.name);
				this.ob = qt;
				qt.bo = this; //QuadTile.bo is its Var. Only if created/loaded by Var will it have a .bo field.
				return qt;
			}else{
				throw new Error('Uknown object type: '+text);
			}
		}else{
			throw new Error('this.h/height is '+this.h+' but Gob and Game go at height 2 (right after namespace at height 1)');
		}
		*/
	}
};

//copies from map to Var recursively. Overwrites where existed.
//You can fork world state by loading the part just past the namespace into another namespace you make up,
//which you can do many times per second such as for harmony-search of game states to look for lower poten/potentialEnergy.
//a json map of the kind V.toMap() creates, or subset of it, like you might do V.testnet.load({..parts inside V.testnet..})
//or you might V.load({testnet:{...},otherNamespace5:{...}}). This only copies it into the Var system,
//doesnt eval it (TODO should it? Maybe it will later and this comment not be updated FIXME?).
//
//If optional_isAutoEval is false (or param not given) then it doesnt call Var.eval() after loading,
//so for example if you load a tile it will appear in the Var tree but not in game.board or on screen.
//If you instead use optional_isAutoEval of true, it will do that eval and appear on screen,
//but be careful in that it can lead to remote-code-injection cross-site-scripting etc as the code may have
//come from an untrusted source, a peer to peer network of whatever js code ppl and AIs write as game content.
//To limit the risk of that, it should use game.tryEval(string) but as of 2025-2-17 it just evals nearly everything.
//Another way to limit that risk is to use wikibinator203 instead of javascript as the model of gob.brain code
//which is likely to be a far future upgrade.
Var.prototype.loadMap = function(map, opt={}){ //opt can choose keepNewest by .t, keepHighestJ, or neither.
	if(!map||typeof map!=='object'||Array.isArray(map))throw new TypeError('Var.loadMap expects an object');
	map=VarVM.normalizeLoadFields(map);
	if(opt.keepHighestJ && map.j===undefined){
		throw new Error('keepHighestJ requires map.j at '+this.path());
	}
	let mapJ = map.j===undefined ? 0 : map.j;
	let localIsClean = (this.p == this.tp) && (this.v == this.tv);
	let replaceSelf = opt.keepHighestJ ?
		(
			this.j < mapJ ||
			(
				this.j === mapJ &&
				(
					opt.internal_mapWinsJTies ||
					(opt.mapWinsEqualJIfLocalClean && localIsClean)
				)
			)
		) :
		(!opt.keepNewest || opt.internal_mapWinsTimeTies || ((map.t!==undefined) && (this.t < map.t)));
	if(replaceSelf){
		if(map.ej!==undefined&&map.ej!==null)VarVM.checkEj(map.ej);
		if(map.ea!==undefined&&!Number.isFinite(map.ea))throw new TypeError('ea must be finite');
		//CommentByCodex2026-12-10[ Loading aliases restores one state, not added masses. ]
		this.setEj(map.ej??'_n',false,true);
		this.pp = map.p ?? 0;
		this.vv = map.v ?? 0;
		for(const field of ['gp','pr','ps','cv','ts','ep','am']){
			this[field]=map[field]??VarVM.fieldDefaults[field];
		}
		if(map.ts===undefined&&map.vv!==undefined)this.ts=map.vv; //Old saves used vv for time speed.
		this.mc=map.mc??3e7;
		this.pt=map.pt??false;
		this.setEa(map.ea??0,false);
		this.makeDirty();
		//FIXME copy .big here? .name is supposed to be derived from it deterministicly if it exists, and since this (Var) already exists, it should already have that and it cant change. "childVar = this[big];" in the code below does that. so it should work.
		//this.t = Math.max(this.t||0, map.t||0); //in case !opt.keepNewest, dont want to put in a lower t from map.
		
		//this.touch(Math.max(this.t||0, map.t||0)); //sets this.t to that param, this.tp to this.p, and this.tv to this.v, meaning the values of p and v last time t changed.
		//See comment about t=0 vs t=1 search for "//2026-6-6: ok. lets boot in var constructor as t=0, but from loadMap use ||1."
		if(opt.keepHighestJ){
			this.j = mapJ;
			this.tp = this.p;
			this.tv = this.v;
		}else{
			if(map.j!==undefined) this.j = map.j;
			this.touch(Math.max(this.t||1, map.t||1)); //sets t/tp/tv without adding j
		}
	}
	/*if(map.pu){ //childs of any names. This is the !flatPu way.
		for(let id in map.pu){
			let childMap = map.pu[id];
			//let childVar = this[id]; //reuses if exist, else creates using varProxyHandler as Var is a js Proxy object.
			let childVar = this.pu[id];
			if(!childVar){
				let big = childMap.big ?? id;
				childVar = this.pU(big);
				if(childVar.name != id){
					Err('Wrong hash. big did not generate expected id of '+id+', from big='+big);
					//you could just do this[id] but that wouldnt create this[id].big which id is derived from.
				}
			}
			childVar.loadMap(childMap, opt);
		}
	}*/
	let incoming = map.pu || map;
	for(const storedId of Object.keys(incoming)){
		const id=isVarPathPrefix(storedId)?VarVM.normalizePath(storedId):storedId;
		if((incoming==map.pu) || isChildName(id)){ //isChildName(id) should always be true if its map.pu, but if its map it can have map.p map.v etc in it too.
			let childMap = incoming[storedId];
			//let childVar = this[id]; //reuses if exist, else creates using varProxyHandler as Var is a js Proxy object.
			//CommentByCodex2026-12-10[ Reuse existing immutable content identities.
			//Only a newly created child needs the pU name check below. ]
			let childVar = this.pu[id];
			opt.internal_mapWinsTimeTies = false; //keep Var.p Var.v etc if Var.t==incomingData.t
			opt.internal_mapWinsJTies = false;
			if(!childVar){
				let big = childMap.big ?? id;
				childVar = this.pU(big);
				opt.internal_mapWinsTimeTies = true; //cuz just now created childVar, take the values from map if tied. Var.t will start at 0 and tie at 0 if we dont do this.
				opt.internal_mapWinsJTies = true;
				if(childVar.name != id){
					Err('Wrong hash. big did not generate expected id of '+id+', from big='+big);
					//you could just do this[id] but that wouldnt create this[id].big which id is derived from.
				}
			}
			try{
				childVar.loadMap(childMap, opt);
			}finally{
				delete opt.internal_mapWinsTimeTies;
				delete opt.internal_mapWinsJTies;
			}
		}
	}
	if(opt.isAutoEval){
		//console.log('Var.eval() cuz opt.isAutoEval='+opt.isAutoEval+', '+this.path());
		this.eval();
	}
};

Var.prototype.loadJson = function(json, opt={}){
	this.loadMap(JSON.parse(json), opt);
};

/*Var.prototype.clear = function(map){
	this.nextState(0);
	this.pu = {}; //empty this.pu
};*/
//Var.prototype.clear = function(map){ //FIXME why does Var.clear take a map param? Shouldnt it be theVar.clear() no param?
Var.prototype.clear = function(){
	this.nextState(0);
	this.closeChilds();
	this.listeners=null;
	return this;
};

Var.prototype.toJson = function(excludeBig_or_optionsMap){
	return JSON.stringify(this.toMap(excludeBig_or_optionsMap));
};

Var.prototype.toJSON = function(){ //for if this is used in JSON.stringify(someVar) it auto calls someVar.toJSON()
	return this.toJson(false);
};

var Load = json=>{
	v.loadJson(json, {isAutoEval: true});
};

//TODO do StateSearch using excludeBig_or_optionsMap as being a {} options map, and put the query in there.
var State = excludeBig_or_optionsMap=>v.toJson(excludeBig_or_optionsMap);

/*
//like State(excludeBig) except calls query(vr)=> true or false, and if its true then includes vr (a Var).
//Recurses either way, and includes parents of parents... all the way up, of every Var included.
//This could get slow if the V tree is big so should only be used for small games and experiments. Scale up later.
var StateSearch = (query,excludeBig)=>V.toJson({excludeBig: !!excludeBig, });
	let options = typeof(excludeBig_or_optionsMap)=='boolean' ? {excludeBig: excludeBig_or_optionsMap} : (excludeBig_or_optionsMap || {});
	throw new Error('TODO');
};*/

/*todo var Save = name=>{
	if(name === undefined){
		name = 'blobMonstersGame_'+time();
	}
	if(!name.includes('.')) name += '.vartree';
	let json = State(stateOptions);
	
};*/

//State(stateOptions) => {...}
var stateOptions = {excludeBig: false, flatPu: true};

var quicksave = function(name){
	console.log('quicksave '+name);
	localStorage.setItem('bellsack.'+name, State(stateOptions));
};

var quickload = function(name){
	console.log('quickload '+name);
	let json = localStorage.getItem('bellsack.'+name);
	if(json){
		Load(json);
	}
};

var deleteLocalStorageKeysStartingWith = prefix=>{
	let keys = Object.keys(localStorage).filter(key=>key.startsWith(prefix));
	for(let key of keys){
		localStorage.removeItem(key);
	}
	console.log('Deleted '+keys.length+' localStorage keys starting with '+JSON.stringify(prefix)+': '+keys.join(', '));
	return keys;
};

var saveFile = (fileName, contentType, stringOrUint8Array)=>{
	console.log('Save file: '+fileName);
	var blob = new Blob([stringOrUint8Array], {type: contentType});
	if(window.navigator.msSaveOrOpenBlob){
		window.navigator.msSaveBlob(blob, fileName);
	}else{
		var elem = window.document.createElement('a');
		elem.href = window.URL.createObjectURL(blob);
		elem.download = fileName;
		document.body.appendChild(elem);
		elem.click();
		document.body.removeChild(elem);
	}
};

//for the "Open (file)" button. This was copied by ben from blobMonstersGame_2025-3-27.html 2026-1-16 then todo slightly modified.
var createFileEvents = ()=>{
	let openFileInput = document.getElementById('openFileInput');
	openFileInput.addEventListener('change', function(event){
		console.log('asdfasdfsdfCA file load button A');
		//openFileInput.style.backgroundColor = dagball.colorStr(Math.random(),Math.random(),Math.random()); //FIXME remove this. it changes color of file load button randomly when click it
		const file = event.target.files[0];
		if(file){
			//dagball.doAsap(()=>{
				console.log('asdfasdfsdfCB file load button B');
				const reader = new FileReader();
				reader.onload = function(e){
					console.log('asdfasdfsdfCC file load button C');
					const fileContentAsString = e.target.result;
					//dagball.loadGameStateFromJson(fileContentAsString);
					console.log('got son from file, length='+fileContentAsString.length);
					Load(fileContentAsString);
					console.log('asdfasdfsdfCD file load button D');
					//setTimeout(function(){
					//	openFileInput.value = null; //so if you click it and load the same file again, it will get the event and do it
					//}, 3000);
					let s = openFileInput.value;
					if(s.includes('\\')){
						s = s.substring(s.lastIndexOf('\\')+1);
					}else if(s.includes('/')){
						s = s.substring(s.lastIndexOf('/')+1);
					}
					if(s.length > 50){
						s = s.substring(0,25)+'...'+s.substring(s.length-25);
					}
					//document.getElementById('lastFilenameLoaded').innerHTML = 'Last file loaded: '+s;
					//TODO? document.getElementById('lastFilenameLoaded').innerHTML = s;
					console.log('lastFilenameLoaded='+s);
					openFileInput.value = null; //so if you click it and load the same file again, it will get the event and do it
					//throws: openFileInput.value += '(opened)'; //so if you click it and load the same file again, it will get the event and do it
				};
				reader.readAsText(file);
			//});
		}
	});
};


//This existed in Blob Monsters Game before Bellsack but seems too specific to one game,
//so commenting out its contents. Maybe later this should be a place to hook in plugins.
//
//If this is a Tile, like tile1971585409951104$tsLwEmG1RXpu2SgiNDErGbSemnRdoj2eTL1FNBOjstF,
//then loads it into game.wal (BigTile) and game.board (64 megapixel array of nearest 8k x 8k square
//to game.Y.p game.X.p 2d coordinate where viewing, so careful not to load tile where it would wrap around that as its farther away.
//TODO also load gob if its that, aka its name starts with gob$ . Careful about remote code injection,
//check it for infinite loops, spam redirects of window.location, etc.
Var.prototype.eval = function(){
	/*if(this.name.startsWith('gob$')){
		//Todo();
		console.log('Ignoring Var.eval() for gob cuz gob puts itself in game.gobs list and has been working as of 2025-2-17, path='+this.path());
	}else if(isTileString(this.name)){
		let quadTile = this.getOb();
		game.wal.tile(quadTile.square).writeSparse(quadTile.quad); //idempotent and fast if that same quad is already there
	}else{
		console.warn('TODO how to load Var='+this.path());
	}*/
	//console.warn('Ignoring attempted Var.eval of '+this.path());
	
	//do nothing
};

/*//path height. V is height 0. V.testnet aka namespace is height 1. and so on.
//Gobs normally go at height 2. Gob fields height 3.
Var.prototype.h = function(){
	return this.up ? (this.up.pathHeight()+1) : 0;
};*/

//will return null only if there is no data to include, such as if excludeBig_or_optionsMap.query is vr=>false.
Var.prototype.toMap = function(excludeBig_or_optionsMap){
	//TODO make it just be options map
	let options = typeof(excludeBig_or_optionsMap)=='boolean' ? {excludeBig: excludeBig_or_optionsMap} : (excludeBig_or_optionsMap || {});
	let query = options.query || (vr=>true); //defaults to include all Var's, unless excluded by some other option.
	/*dont do it as string, give as js func: if(typeof(query)=='string'){
		console.log('Var.toMap js eval: '+query); //in case the function is given as a string.
		query = eval(query);
	}*/
	let wasFromRoot = options.fromRoot;
	if(wasFromRoot) options.fromRoot = false;
	
	let includeThisBranch = false; //only if query(vr) is true for this branch of any descendant. They return null when they dont.
	if(query(this)){
		includeThisBranch = true;
	}
	let addChildsLater = Object.create(null);
	for(let childName of Object.keys(this.pu)){ //get childs to add later. Just want to know if it found anything to add so we can skip the whole thing if not.
		//flatPu makes the json about half as deep. Childs start with capital letter,
		//built ins like p v toString start lowercase.
		//let pu = options.flatPu ? ret : (ret.pu || (ret.pu = Object.create(null)));
		//pu[childName] = this.pu[childName].toMap(options); //not options.fromRoot
		let mapOrNull = this.pu[childName].toMap(options); //not options.fromRoot
		if(mapOrNull){
			addChildsLater[childName] = mapOrNull;
			includeThisBranch = true;
		}//else was filtered out by query(this.pu[childName]) AND filtered out by every child of child... recursively, found nothing to add, so returned null.
	}
	if(!includeThisBranch){
		return null; //nothing to include here or in descendants, tell parent
	}
	
	let ret = {
		p: this.p,
		v: this.v,
		j: this.j,
		//name: this.name,
		//pu: {},
	};
	if(!options.excludeT){
		ret.t = this.t; //UTC time updated. not all code will use this. but each Var is a time-series of 2 numbers: position and velocity.
	}
	if(this.ps){
		ret.ps = this.ps; //spring strength of p toward pr
		if(this.pr){ //only include target spring position if it would have an effect, aka if spring strength is nonzero
			ret.pr = this.pr; //target position to spring toward
		}
	}
	if(this.cv){
		ret.cv = this.cv;
	}
	if(this.ts!==VarVM.defaultTS)ret.ts=this.ts;
	if(this.gp!==DefaultGp)ret.gp=this.gp;
	if(this.ep!==DefaultEpsilon)ret.ep=this.ep;
	if(this.am!==1)ret.am=this.am;
	if(this.ej!=='_n')ret.ej=this.ej;
	if(this.ea)ret.ea=this.ea;
	if(this.mc!==3e7)ret.mc=this.mc;
	if(this.pt)ret.pt=this.pt;
	if(this.p===0)delete ret.p;
	if(this.v===0)delete ret.v;
	if(this.big!==null && this.big!==undefined && !options.excludeBig){
		ret.big = this.big;
	}
	for(let childName in addChildsLater){ //add the childs found earlier, after p v t etc.
		let pu = options.flatPu ? ret : (ret.pu || (ret.pu = Object.create(null)));
		pu[childName] = addChildsLater[childName];
	}
	if(wasFromRoot){
		options.fromRoot = wasFromRoot; //dont modify except during recursion
		let findRoot = this;
		while(findRoot.up){
			ret = {[findRoot.name]: ret};
			findRoot = findRoot.up;
		}
	}
	return ret;
};

Var.prototype.text = function(){
	//return this.big || this.name;
	if(this.big){
		if(typeof(this.big)=='string'){
			return this.big;
		}else{
			return this.big.join('\n'); //this.big is list of lines. TODO always norm \r\n or \r by itself to \n
		}
	}else{
		return this.name;
	}
};

const DefaultMaxResults = 2**16;
const DefaultRadiusResults = 2**12;

Var.prototype.allVars = function(optionalListToFill){
	let list = optionalListToFill || [];
	list.push(this);
	for(let childName in this.pu){
		this.pu[childName].allVars(list);
	}
	return list;
};

//includes Var and recurses if goalTree(vr)>0
Var.prototype.searchTreeHard = function(goalTree, optionalListToFill){
	let list = optionalListToFill || [];
	if(goalTree(this) <= 0) return list;
	list.push(this);
	for(let childName in this.pu){
		this.pu[childName].searchTreeHard(goalTree, list);
	}
	return list;
};

//returns a list of Var in descending order of goal(theVar).
//Higher goal score is better. If using a loss, pass someConstant-loss, not -loss.
//Only positive scores match the goal. 0 or negative scores do not match at all.
//Theres an optimization that if optionalMaxResults==1 it doesnt sort an array but just keeps the best in a loop,
//but either way it calls goal on every Var reachable from here.
//TODO optimize more in that case to not even create the array of all Var.
Var.prototype.searchTree = function(goal, optionalMaxResults, optionalGoalTree){
	let maxResults = optionalMaxResults == null ? DefaultMaxResults : optionalMaxResults;
	let vars = optionalGoalTree ? this.searchTreeHard(optionalGoalTree) : this.allVars();
	let scores = new Map();
	for(let v of vars) scores.set(v, goal(v));
	if(maxResults == 1){ //n cost
		let bestScore = -Infinity;
		let bestVar = null;
		for(let v of vars){
			let score = scores.get(v);
			if(score > 0 && bestScore < score){
				bestScore = score;
				bestVar = v;
			}
		}
		return bestVar ? [bestVar] : [];
	}else{ //n*log(n) cost
		vars = vars.filter(v=>scores.get(v) > 0);
		vars.sort((varA,varB)=>Math.sign(scores.get(varB)-scores.get(varA)));
		while(vars.length > maxResults) vars.pop();
		return vars;
	}
};

//TODO rename search to searchChilds and have another func searchTree.
//goal(anyVar)->score. Higher score is better and appears earlier.
//If using a loss, pass someConstant-loss, not -loss.
//As goal, any positive number passes, and any 0 or negative number does not match.
//Sort by that descending, of those which pass.
Var.prototype.search = function(goal, optionalMaxResults){
	let maxResults = optionalMaxResults || DefaultMaxResults;
	//if(maxResults === undefined) maxResults = DefaultMaxResults;
	let scores = new Map();
	let ret = [];
	for(let n in this.pu){
		let childVar = this.pu[n];
		let score = goal(childVar);
		if(score > 0){
			scores.set(childVar, score);
			ret.push(childVar);
		}
	}
	ret.sort((a,b)=>{
		let scoreA = scores.get(a), scoreB = scores.get(b);
		if(scoreA < scoreB) return 1;
		if(scoreA > scoreB) return -1;
		return 0;
	});
	while(ret.length > maxResults) ret.pop();
	//console.log('Var.search got '+ret.length+' results, goal='+goal);
	/*if(game.gobs.length > 0 && ret.length == 0){ //FIXME remove this
		lastGoalWhenEmpty = goal;
		lastGobsListWhenEmptying = [...(game.gobs)];
	}*/
	return ret;
};

//get best child by .p andOr .t/timeUpdated.
//
//Used with Ptr$varname or Lit$varname, whose childs compete to be the 1 current value of it.
//Similar to Ptrs$varname and Lits$varname but those have many (0 or more).
// Returns the best (most up-to-date and existing) child Var.
// Priority: highest .p (nonzero = exists), then highest .t (latest update).
// Returns null if there are no children or if all have .p <= 0.
//
//Ok i put this in Var.js. now use it in index.html. Call NS.CCP.Lit$20_30.best()
//to get null or the best/current value of a=20 s=30, and where NS.CCP.Lit$20_30.best()
//might return NS.CCP.Lit$20_30._n20_n12_8_n19_12_18 for example.
//
//This is the GET copared to child.setBest().
Var.prototype.best = function() {
	let best = null;
	let bestP = -Infinity;
	let bestTOrJ = -Infinity;

	for (const name in this.pu) {
		const child = this.pu[name];
		if (!child) continue;

		//Best tie-breaking by j is experimental and might not make sense: Var.j orders versions of one exact Var,
		//so j values from different sibling Vars have independent histories and are not necessarily comparable.
		if (child.p > bestP || (child.p === bestP && (
			VarVM.bestTieBreakerByJElseT
				? child.j > bestTOrJ
				: child.t > bestTOrJ
		))) {
			best = child;
			bestP = child.p;
			bestTOrJ = VarVM.bestTieBreakerByJElseT ? child.j : child.t;
		}
	}

	if (!best || best.p <= 0) return null;
	return best;
};

// Marks this Var as the current best (active) child among its siblings (this.up is parent).
// Clears all sibling .p values to 0, then sets this.p = 1 and updates this.t = time().
//Causes this.up.best()===this if called right after that, unless .p andOr .t etc changes certain ways.
Var.prototype.setBest = function(){
	const parent = this.up;
	if(!this.up) return; //root has no siblings
	
	// Deactivate all siblings
	for (const name in parent.pu) {
		const sib = parent.pu[name];
		if (sib && sib !== this) sib.pp = 0; //TODO u might want to delete it also but not from this setBest func. See .e (vs .p)
	}

	// Activate this one
	this.pp = 1;
	this.t = TimeId();
};

/* Delete all child Vars whose .p==0, which would never be returned by .best().
Most Var's dont use .p that way but some at particular patterns of places in the Var tree do,
use .p of 0 to mean not exists aka delete, and use .p of 1 or any nonzero value to mean exists
or the .p can be weight to multiply influence by. See Var.del().
*/
Var.prototype.delEmpties = function(){
	for(const name of Object.keys(this.pu)){ //TODO do it without Object.keys but Var.del() might mod this.pu in a way that breaks it?
		let child = this.pu[name];
		if(!child.p){
			child.del();
		}
	}
};

//FIXME rename centerY and centerX in existing game content to Y and X, like game.Y and game.X TODO game.Y and game.X.
//if its on the line, is not included. Has to be less than r distance. This is cuz sorts by a relative distance, and 0 must not be included.
Var.prototype.searchZYXR = function(z, y, x, r, maxResults){
	if(r === undefined) r = DefaultRadiusResults;
	const rr = r*r;
	return this.search(
		vr=>{
			let distSq = (vr.z()-z)**2 + (vr.y()-y)**2 + (vr.x()-x)**2;
			return rr - distSq; //positive within radius, higher means nearer.
		},
		maxResults);
};

//makes a new goal that also	requires it be within r distance of (y,x) (not on the line).
Var.prototype.searchYXRGoal = function(y, x, r, goal, maxResults){
	const rr = r*r;
	return this.search(vr=>{
		//let isNear = rr > ((vr.Y.p-y)**2 + (vr.X.p-x)**2);
		//in case [the Var whose Var.ob is a QuadTile] doesnt have Y and X child Vars,
		//since its implied by the first number in Var.big in that case (see SquareY and SquareX funcs and tileSize).
		//See Var.constY and Var.constX which Var.y() and Var.x() use if they exist.
		let isNear = rr > ((vr.y()-y)**2 + (vr.x()-x)**2);
		if(!isNear) return 0;
		return goal(vr);
	}, maxResults);
};

Var.prototype.if0 = function(newP){ //instant, unlike .set
	if(!this.p) this.pp = newP;
	return this;
};

Var.prototype.setPr = function(optionalPr){ //spring target this.p. If you dont give optionalPr its this.p the current position.
	this.pr = optionalPr!==undefined ? optionalPr : this.p;
	return this;
};

Var.prototype.setPs = function(ps){ //spring strength of this.p toward this.pr
	this.ps = ps;
	return this;
};



Var.prototype.setSpring = function(ps, optionalPr){
	this.ps = ps;
	this.pr
	this.pr = pr;
};

console.log(`FIX BUG TODO
mmMain:varjsBug(hashIdLen)IsTooBigCuzItsUsingBase64NotHexSoAShorterHashCouldBeViewedAsNotAHashThereforeDuplicateAsRawNameWithoutBigVsTheOneWithContentAsBig_andExist
_andExistingNamesInBellsackCouldGetHashedCuzOfReducing(hashIdLen)AndTheseAreOptFieldsIGottaRenameThemWhenFixingThisAlsoDontUse(Gob$)AsTheShortestPrefixUse($)Or(G$)AsShortestPrefix1Or2Chars
about hashIdLen and MaxLiteralNameLen and q.Opt.IsCpuToGpuRgbdTest_CpuFillFloatArrayOnly1stDiv for example.
If the string has a $ then whatever is before and including the first $ becomes the prefix,
else its given a prefix such as Gob$ or i might change that to some other prefix later.
Maybe in general G$ for string (dont want to use G cuz theyre all strings but not all are meant to be used as string, and then theres the splitting and putting \n between parts so its not even all possible strings).
or V$ for var. But as it is now 2026-7-24 its Gob$ if you dont give a prefix and !isVarLit(theString).
"IsCpuToGpuRgbdTest_CpuFillFloatArrayOnly1stDiv".length is 63. Hash length is ceil(256/6)=43 in base64. So hashIdLen should be either 44 or 45,
depending if we allow $ as a prefix by itself vs require text before it such as Gob$ or G$ or Sak$ or Js$.
If choose 45 then Anything that starts with $ must throw. isVarLit uses regex /^[A-Z_$][a-zA-Z0-9_$]*$/ so it could start with $ under current rules 2026-7-24.
the rule I have been going with is its gotta be a valid js var name and theres a length limit.
But I dislike starting with $ cuz thats the parsing char, and I use what comes before it as a type. Type Js in "Js$(a,b)=>Math.sqrt(a*a+b*b)" for example.
Lets force first char to be A-Z, removing the _ $. Changing /^[A-Z_$][a-zA-Z0-9_$]*$/ to /^[A-Z][a-zA-Z0-9_$]*$/. Changed that.
Now lets deal with the long opt names. and what if theres saved json files with long names?

TODO rename these to be at most length 44 then change hashIdLen to MinHashIdLen=45 aka 'V$'.length+43,
and change Gob$ to V$ for when theres no prefix given:
See optRenameMapY2026M7D25.
OR we could do, if the part after the $ is a length other than 43, but still gotta have some max length.
`);

//TODO since i ended up able to have longer var names, just not the exact suffix length 42 (after first $) when there exists any $, all or most of the original names are still valid. do: undo_optRenameMapY2026M7D25_makeThemLongAgain2026-8-12+
var optRenameMapY2026M7D25 = { //renamed some long names in q.Opt cuz MinHashIdLen is shrinking to 45 so isVarLit is at most 44.
	IsBallTerrainImpulseBouncesByGpuSignedDistancesThenCpuBounces_Recov: 'IsBalTerImpBouncByGpuSignDistThenCpuBoRecov',
	IsBallTerrainImpulseBouncesByGpuSignedDistancesThenCpuBounces: 'IsBalTerImpBouncByGpuSignDistThenCpuBo',
	IsCpuToGpuRgbdTest_SkipCpuFillFloatArrayIfAlreadyDoneItOnce: 'IsCpuToGpuRgbdTest_CpuFillFloatArrayOnly1st',
	Is_Lamgl_makeSomeConstantsUniformsToPreventLoopUnrolling: 'Is_Lamgl_makeConstantsUniformsNoLoopUnroll',
	StartStrongRecoveryWhenBallPenetrateTerrainMoreThan: 'StartStrongRecovWhenBallPenetrTerMoreThan',
	SetUpMessageToCommandLineThruSaveFileToDownloadsDir: 'SetUpMsgToCmdLineThruSaveFileToDownloadsDir',
	DisplayErrorsOnSurfaceInBrightGreenIfAbsMoreThan: 'DisplayErrsOnSurfInBrightGreenIfAbsMoreThan',
	IsCpuToGpuRgbdTest_ReuseLastTensorAsSpeedTest: 'IsCpuToGpuRgbdTest_ReuseLastTsorAsSpeedTest',
};

const minPrefixLen = 'V$'.length;
//const hashLenChars = 43;
const hashLenChars = 42; //cuz cut off the last char (that only has 4 bits anyways) so its sha252 first 252 bits of sha256.

const MinHashIdLen = minPrefixLen+hashLenChars;

//TODO what should this limit be?
//If its longer	than this, auto hashes it and uses the hash (prefixed by what, in case it starts with a digit etc?)
//as the Var.name and the content hashed as the Var.big.
//so u can know if its a hash or not by its length. or could check for any chars then $ like sha256$thehash.
//
//const MaxLiteralNameLen = hashIdLen-1; //44
const MaxLiteralNameLen = 200; //except if [contains $ and its length after the first $ equals hashIdLen (42)], so if its an ed25519 pubkey u should pad it to 1 longer]
//If you want to trigger hashing for a string shorter than this, include a char not in the base64 such as @ ! ? % ^ & / -, to save space.
//
//FIXME maybe Ill make this simply check if the part after the prefix is exactly 43 chars?
//but then how would ed25519 pubkey or wikibinator203 fullId (self, left, and right, 3 ids of 256 bits each with some prefixes) fit?
//I could make it 3 chars for hash. Var$343q45q345345 so Ed$435345654 woudld be ed25519 pubkey and 1 char less than Var$
//or I could make a prefix Long$Ed$45252456245624356 that can have literal up to some length. ???

//let all else be capital, if it is neither capital nor lowercase cuz just some weird unicode symbol,
//though this might create a problem if its a string of a nonnegative integer if thats a valid list/array index.
//As of 2026-7-13 this has been working for making Var decide to create a child Var or use an existing field
//in the Var instance itself, whose prototype of prototype is a Proxy, but itself is as efficient as ordinary js {}.
//or maybe there should be an isCapital function so that it can be neither.
//I should probably use a func named something like CanBeVarjsChildName(string)=bit. there is one: isValidVarName
//but its calling isLowercase. which maybe is a thing that changes over time depending on browser version or settings?
//I wouldnt want that to break compatibility across the use of Var.js as a data format. maybe *.varjs file,
//or a *.json file that already exists, or *.jsonl you could have streaming 1 line updates of json exported from Var,
//but more efficiently will be to list n var's and from then on just do .p .v updates on those in an array.
//A few other fields in Var gotta be updated but less often or sometimes only once or never to take defaults,
//such as .pr .ps to define an optional spring force to accelerate this.v velocity by negative gradient
//so this.p position is updated, all at once by gradient and GPU optimizing stuff.
//
//FIXME does this and similar code work for isVarLit allowing these start chars A-Z_ in regex?
const isLowercase = c=>(c >= 'a' && c <= 'z');

const varPrefixLen = nameOrBig=>(nameOrBig.indexOf('$')+1); //0 (-1 for not found + 1) if not found, else up to and including the first $

const varSuffixLen = nameOrBig=>(nameOrBig.length-varPrefixLen(nameOrBig)); //length after the first $, or whole length if has no $

//VarjsRedesignY2027M7D25:
//A direct non-path segment. This is the cheap syntax part of isVarLit.
//isVarLit also rejects hash-shaped ids so raw literals and generated hash ids do not overlap.
const VarLitRegex = /^[A-Z_$][a-zA-Z0-9_$]*$/;

//VarjsRedesignY2027M7D25:
//An already-derived Var hash id: Prefix$sha252Base64.
//The prefix before the first $ starts A-Z_ and then uses only 0-9 A-Z _ a-z.
//The suffix after the first $ is exactly 42 dvBase64 chars.
//A 32-byte ed25519 pubkey encodes to 43 chars, so Ed$pubkey is not hash-shaped.
const VarHashRegex = /^[A-Z_][0-9A-Z_a-z]*\$[$0-9A-Z_a-z]{42}$/;

//VarjsRedesignY2027M7D25:
//Valid prefix used when a raw big string is hashed into Prefix$hash42.
//Includes the trailing $. Lowercase first char and punctuation are rejected.
const VarHashPrefixRegex = /^[A-Z_][0-9A-Z_a-z]*\$$/;

//VarjsRedesignY2027M7D25:
//Bare lowercase identifiers are reserved for JS/Var fields and prototype methods
//such as p, v, t, toString, path, pU, etc. The Proxy should not create child Vars
//from those by accident. Path prefixes like q. and v. are handled separately by isVarPath.
const BareLowercaseIdentRegex = /^[a-z][a-zA-Z0-9_]*$/;

//VarjsRedesignY2027M7D25:
//Display-only syntax check for path()/nath(). This is intentionally broader than
//isVarLit because existing/generated hash ids like V$...42chars should print after
//a dot even though isVarLit rejects them as fresh raw literals.
const DotPathSegmentRegex = /^[A-Za-z_$][a-zA-Z0-9_$]*$/;

//VarjsRedesignY2027M7D25:
//This regex means "contains whitespace anywhere", so it is intentionally not
//anchored with ^...$. isVarPath rejects any whitespace anywhere in a path string.
const ContainsWhitespaceRegex = /\s/;

var isVarHash = s=>nameSyntax(s)==='legacy'&&VarHashRegex.test(s);
var isVarHashPrefix = s=>nameSyntax(s)==='legacy'&&VarHashPrefixRegex.test(s);
var isBareLowercaseIdent = s=>BareLowercaseIdentRegex.test(s);
var isDotPathSegment = s=>DotPathSegmentRegex.test(s);

var varHashPrefixOfBig = s=>{
	let i = s.indexOf('$');
	if(i == -1) return 'V$';
	let prefix = s.substring(0,i+1);
	if(!isVarHashPrefix(prefix)){
		Err('Bad Var hash prefix: '+prefix+' from '+s);
	}
	return prefix;
};

var isVarPathPrefix = s=>/^(v|V|q|Q|NS|ns)(?=\.|\[)/.test(s);

const ed25519PubKeyBytesToName = bytes=>"Ed$"+bytesToBase64(bytes); //32 byte pubkey, 1 char longer suffix (43) than a sha252 hash suffix (43) so doesnt think its a hash

const ed25519SigBytesToName = bytes=>"EdSig$"+bytesToBase64(bytes); //64 byte sig

/*//Can the string be a Var literal path part? If not it goes in theVar.big and theVar.name is hash of that,
//with the prefix up to and including the first $ prefixing the hash, and if it has no $ it uses Gob$ .
//It is if first char is capital letter, its a valid js var name, and is short enuf.
var isVarLit = nameOrBig=>{
	if(nameOrBig.length > MaxLiteralNameLen) return false;
	if(nameOrBig.length >= MinHashIdLen){ //dont waste time on this if its too small to be a hash id
		if(varSuffixLen(nameOrBig) == hashLenChars){ //hashLenChars is 42 which is the number of base64 chars in 252 bits. If you use 256 bits its 43 chars, so ed25519 pubkeys and other 256 bit types as base64 dont look like hash ids.
			return false;
		}
	}
	return /^[A-Z_][a-zA-Z0-9_$]*$/.test(nameOrBig); //add _ as a starting char back so names like _n20_n12_8_n19_12_18 are allowed, but cant start with $
	//nameOrBig.length <= MaxLiteralNameLen && /^[A-Z][a-zA-Z0-9_$]*$/.test(nameOrBig));
	//nameOrBig.length <= MaxLiteralNameLen && /^[A-Z_$][a-zA-Z0-9_$]*$/.test(nameOrBig)); //removed _ and $ as starting chars as explained in search for "varjsBug(hashIdLen)IsTooBigCuzItsUsingBase64NotHexSoAShorterHashCouldBeViewedAsNotAHashThereforeDuplicateAsRawNameWithoutBigVsTheOneWithContentAsBig_andExist" 2026-7-24.
};*/
//Direct non-path segment that goes into Var.name directly.
//Starts A-Z_ and is not hash-shaped.
var isVarLit = nameOrBig=>(
	nameSyntax(nameOrBig)!=='vag' &&
	nameOrBig.length <= MaxLiteralNameLen &&
	!isVarHash(nameOrBig) &&
	VarLitRegex.test(nameOrBig)
);
	
/*var isChildName = possibleName=>(isVarLit(possibleName) ||
	(possibleName.startsWith('ns.') && isVarLit(possibleName.substring('ns.'.length)))
	(possibleName.startsWith('v.') && isVarLit(possibleName.substring('v.'.length)));
*/
//var isChildName = possibleName=>(isVarLit(possibleName) || isVarPath(possibleName));
//CommentByCodex2026-12-10[ Varjs does not depend on Vagjs, but accepts its ids.
// b..._ is hashed byte content; q..._ is unknown content, with optional size
// (q300b..._ for 300 bytes, qMakeUpAName_ for unknown size). ]
var isByteVarName = name=>/^[bq][A-Za-z0-9_]*_$/.test(name);
var isNamedVagVar = name=>/^[A-Z_][A-Za-z0-9_$]*_[A-Za-z0-9_$]+$/.test(name);
var isChildName = name=>(isByteVarName(name)||isNamedVagVar(name)||isVarLit(name)||isVarHash(name)||isVarPath(name));

const MaxVarPathLen = 512; //including paths in paths, see isVarPath

/* A path part can contain another path as long as it starts with "v." or "ns." (such as v.Bellsack.Room5).
Does NOT check if the path exists, only its string syntax.
isVarPath('ns.Shapes.Sak$354hashofbell34234')
true
isVarPath('ns.Shapes.Sak$354hashofbell342 34')
false
isVarPath("ns.Odos.RatSnake5.Ghosts.DryBone20.Waves.Catapult9.Ptrs$fn['ns.Shapes.Sak$354hashofbell34234']")
true
isVarPath("ns.Odos.RatSnake5.Ghosts.DryBone20.Waves.Catapult9.Ptrs$fn['ns.Shapes.Sak$354hasho fbell34234']")
false

FIXME:
ns.Odos.Lone.Ghosts.Lone.Waves.WavyBell200.Ptrs$fn['v.Bellsack.Room1.Shape.Sak$NUrpaxxk7jDslEyguqyMLn4YUqCAC8gOIXmsf2DbzHB'].path()
'V.Bellsack.Room1.Odos.Lone.Ghosts.Lone.Waves.WavyBell200.Ptrs$fn.v.Bellsack.Room1.Shape.Sak$NUrpaxxk7jDslEyguqyMLn4YUqCAC8gOIXmsf2DbzHB'
should have made v.Bellsack.Room1.Shape.Sak$NUrpaxxk7jDslEyguqyMLn4YUqCAC8gOIXmsf2DbzHB display inline.
*/
var isVarPath = s=>{
	s=VarVM.normalizePath(s);
    if (s.length > MaxVarPathLen) return false;
	// q ns and NS mean the same thing. v and V mean the same thing. Going forward (2026-5-28+) use v. for root and q. for room.
    //if (!(s.startsWith('q.') || s.startsWith('ns.') || s.startsWith('v.') || s.startsWith('V.'))) return false; //TODO change V to v
	if(!isVarPathPrefix(s)) return false;

    // quick reject any whitespace
    //if (/\s/.test(s)) return false;
	if(ContainsWhitespaceRegex.test(s)) return false;

    // reject any unescaped single-quote inside bracketed segments
    let inQuote = false, esc = false;
    for (let i = 0; i < s.length; i++){
        const c = s[i];
        if (esc)      { esc = false; continue; }
        if (c === '\\'){ esc = true;  continue; }
        if (c === '\''){ inQuote = !inQuote; continue; }
    }
    return !inQuote && !esc;   // balanced quotes & no trailing escape
};

VarVM.varPathPartsElseNull = path=>{
	path=VarVM.normalizePath(path);
	if(!isVarPath(path)) return null;
	let parts = [];
	let i = 0;
	let readDotSegment = ()=>{
		let start = i;
		while(i < path.length && path[i] != '.' && path[i] != '[') i++;
		if(i == start) return null;
		return path.substring(start,i);
	};
	let root = readDotSegment();
	if(!root) return null;
	parts.push(root);
	while(i < path.length){
		if(path[i] == '.'){
			i++;
			let segment = readDotSegment();
			if(!segment || isBareLowercaseIdent(segment)) return null;
			parts.push(segment);
		}else if(path[i] == '['){
			i++;
			if(path[i] != "'") return null;
			i++;
			let segment = '';
			let closed = false;
			while(i < path.length){
				let c = path[i++];
				if(c == '\\'){
					if(i >= path.length) return null;
					let escaped = path[i++];
					if(escaped == 'r') segment += '\r';
					else if(escaped == 'n') segment += '\n';
					else if(escaped == 'u'){
						let hex = path.substring(i,i+4);
						if(!/^[0-9a-fA-F]{4}$/.test(hex)) return null;
						segment += String.fromCharCode(parseInt(hex,16));
						i += 4;
					}else{
						segment += escaped;
					}
				}else if(c == "'"){
					closed = true;
					break;
				}else{
					segment += c;
				}
			}
			if(!closed || path[i] != ']') return null;
			i++;
			parts.push(segment);
		}else{
			return null;
		}
	}
	return parts;
};

VarVM.getOrCreateVarElseNullIfInvalidString = function(path){
	let parts = this.varPathPartsElseNull(path);
	if(!parts) return null;
	let root = parts[0];
	let vr = null;
	if(root == 'v' || root == 'V'){
		vr = window.v;
	}else if(root == 'q' || root == 'ns' || root == 'NS'){
		vr = window.q;
	}
	if(!vr) return null;
	for(let i=1; i<parts.length; i++){
		vr = vr.pU(parts[i]);
	}
	return vr;
};

Var.prototype.inPtrs = function(){
	return this.cache.inPtrs || (this.cache.inPtrs = new Set());
};

Var.prototype.inPtrsSize = function(){
	return this.cache.inPtrs ? this.cache.inPtrs.size : 0;
};

Var.prototype.inPtrsAdd = function(vr){
	this.inPtrs().add(vr);
	return this;
};

Var.prototype.inPtrsDel = function(vr){
	if(this.cache.inPtrs) this.cache.inPtrs.delete(vr);
	return this;
};

//get or create child Var
/*Var.prototype.pU = function(nameOrBig){
	let ret;
	if(isVarLit(nameOrBig) || isVarPath(nameOrBig)){ //isVarLit already verifies isLowercase(nameOrBig[0])
		ret = this.pu[nameOrBig] || new Var(this, nameOrBig, null, this.ob||null); //auto puts it in this.pu[string]
	}else{
		if(isLowercase(nameOrBig[0]) && !nameOrBig.startsWith('ns.') && !nameOrBig.startsWith('v.')){ //ns. and v. are prefixes for use with Ptr$anything Ptrs$anything etc.
			Err('This often happens when you try to add a new function or field to the Var class at runtime. Put it in Var.prototype or in the Var constructor this.theField = null; or = undefined; so the Proxy (prototype of prototype of each Var instance) is not touched. One prototype deep is where you put class functions. Child Vars cant start with lowercase letter, such as toString p v or you gave: '+nameOrBig);
		}*/
Var.prototype.pU = function(nameOrBig){
	if(typeof nameOrBig!=='string')throw new TypeError('Var child name must be a string');
	let ret=this.pu[nameOrBig];
	if(ret)return ret;
	if(isByteVarName(nameOrBig)||isNamedVagVar(nameOrBig))return new Var(this,nameOrBig,null,this.ob||null);

	if(isVarPathPrefix(nameOrBig) && !isVarPath(nameOrBig)){
		Err('Bad/too-long Var path, paths are never hashed: '+nameOrBig);
	}

	if(isVarLit(nameOrBig) || isVarHash(nameOrBig) || isVarPath(nameOrBig)){
		ret = new Var(this, nameOrBig, null, this.ob||null); //auto puts it in this.pu[string]
	}else{
		if(isBareLowercaseIdent(nameOrBig)){
			Err('This often happens when you try to add a new function or field to the Var class at runtime. Put it in Var.prototype or in the Var constructor this.theField = null; or = undefined; so the Proxy (prototype of prototype of each Var instance) is not touched. One prototype deep is where you put class functions. Child Vars cant be lowercase bare identifiers, such as toString p v or you gave: '+nameOrBig);
		}

		//let hash = hashStringToHex(nameOrBig);
		let name = hashStringToBase64(nameOrBig); //todo dont hash if its small enuf to be a literal id (dont use .big)
		/*if(nameOrBig.startsWith('mutid$')){ //FIXME 2025-1-9 removed the mutid$ prefix of tiles, so am not using it for anything.
			let i = nameOrBig.indexOf('$','mutid$'.length);
			if(i!=-1){ //found next $ like in mutid$tile3534523423$...
				name = nameOrBig.substring(i+1)+name; //mutid$tile3534523423$234324hash345345
			}else Err('no second $ found in mutid$...');
		*/
		//TODO this is likely blobMonstersGame Gob code not relevant to bellsack:
		
		
		/*too specific to Blob Monsters Game. TODO make plugin system for Var.eval() etc.
		
		if(nameOrBig.startsWith('tile')){ //like tile1971583262467328$ then base64 of its Quad bytes, if small, else then base64 of hash of that.
			if(isValidVarName(nameOrBig) && nameOrBig.length < 64){
				//considering size of tile1971583262467328$ (size 21) and 43 (update: 42 digits of sha252) digits of sha256 base64 (21+43==64),
				//if its smaller then use it directly, else hash it.
				//isValidVarName might let vars be bigger like 100, but i havent used it much and am experimenting. Might need those bigger vars.
				name = nameOrBig;
			}else{ //FIXME this isnt running for nontiles, like anyPrefixblahblah4325$stufftohash
				let i = nameOrBig.indexOf('$');
				if(i == -1) Err('No $ after tile in var name');
				let prefix = nameOrBig.substring(0,i+1); //like tile1971583262467328$
				name = prefix+name; //like tile1971583262467328$thenbase64ofsha256ofdotbig
				
				//example:
				//tile1971585409951104$tsLwEmG1RXpu2SgiNDErGbSemnRdoj2eTL1FNBOjstF is the name of big:	//tile1971585409951104$qjB$pzN$oUR$$$2GwV$$$Bo$$$28$$$$lF$$$3k$pUg$oz$$oUc$nRJ$$$0BIBJ$I3lBIBZ$lF$$$3k$I3k$oUAClF$$$3lBlF0B$3lBI3lB$CArnF28$$$$lF$$$3k$$3k$oUQ8I3n4I3k$I3lBmRJ$I$0BI$0BI$2HyF2Hx$2Gzk2GygZ$lJlB$3k$$3k$nRJ$I$0BI$24I3k$I$$$$$$$$$
			}
			//TODO generate this.Y.p and this.X.p to be derived from SquareY and SquareX of 1971585409951104 like in tile1971585409951104$,
			//but dont let them change and dont spend time computing what if they change during physics. Tiles are constants.
			
			//My 128x128 game tiles have hash ids like this. The first number tells a power
			//of 2x2 size, y, and x: tile1971585409951104$tsLwEmG1RXpu2SgiNDErGbSemnRdoj2eTL1FNBOjstF
			//Then 43 base64 digits of sha256 of the quadtree compressed content, which is normally a few hundred bytes.
		}else{
			//name = 'sha256$'+name; //no special prefixing
			name = 'Gob$'+name; //no special prefixing
		}*/
		
		name = varHashPrefixOfBig(nameOrBig)+name;
		
		//ret = this.pu[name] || new Var(this, name, nameOrBig, this.gob||null); //auto puts it in this.pu[string]
		ret = this.pu[name] || new Var(this, name, nameOrBig, this.ob||null); //auto puts it in this.pu[string]
	}
	/*TODO this is likely blobMonstersGame Gob code not relevant to bellsack:
	if(ret.big && ret.big.startsWith('(')){ //likely a js function string
		let listOfLists = getParamNames(ret.big);
		if(listOfLists.length){
			ret.vars = []; //same order as in gob.vars, a list instead of the .pu {} of paramName to Var. Vars either way.
			for(let list of listOfLists){
				let paramName = list[0]; //TODO if theres more stuff in it, do whats normally done after getParamNames, fill in .p .v .ep andOr .am etc.
				ret.vars.push(ret.pU(paramName));
			}
		}
	}*/
	return ret;
};

/*specific to Blob Monsters Game, shoulnt be part of Var*.js:
Var.prototype.think = function(){
	let brain = this.brain || (this.brain = eval(this.big || this.name));
	//no this is done in Gob.think: this.extraThink(); //do game.gravY.p etc.
	return brain(...(this.vars)); //list or Int32Array of int voxels. See YXC IY IX YXRGB etc funcs for int voxels.
};*/

const varProxyHandler = {
	/*get(target, prop, receiver){ //works 2025-7-4
		if(typeof(prop) === 'symbol'){
			return Reflect.get(target, prop, receiver);
		}
		return target[prop] || receiver.pU(prop);
	},*/
	//2025-7-5 moving varProxyHandler to be prototype of prototype of each Var instance, so .toString etc stay in its prototype.
	//If a childName is not found, creates it in thisVar.childName and in thisVar.pu.childName which point at the same Var,
	//so thisVar.pu.childName doesnt create it and theres some syntax thisVar.pu.?childName maybe, that can chain it get undefined at end.
	get(target, prop, receiver){
		VarVM.countCallsOfVarProxy++;
		if(typeof(prop) === 'symbol'){
			return Reflect.get(target, prop, receiver);
		}
		let saveProxyCallsHere = VarVM.saveProxyCallsHereIfIsListInsteadOfNull;
		if(saveProxyCallsHere && Math.random()<.001){
			saveProxyCallsHere.push(
				receiver.path()+"["+singleQuoteEscape(String(prop))+"]"
			);
		}
		//return target[prop] || receiver.pU(prop);
		/*GPT-o3 says why change receiver.pU(prop) to target.pU.call(receiver, prop)
		-	 const child = target.Pu.call(receiver, prop);
		+	 const child = target.pU.call(receiver, prop);
			return child;
		}
		â“ Why not receiver.pU(prop)?
		When the instance (receiver) looks for pU, it doesnâ€™t have an
		own-property, so the engine would walk up the prototype chain:
		VarPrototype â†’ VarProxy â†’ â€¦
		That walk would re-enter the same proxy trap weâ€™re executing right
		now, leading to an extra hop (and, in some cases, an infinite loop
		if guards were missing).

		By calling target.pU.call(receiver, â€¦) we:

		grab the already-known method reference directly from the
		plain object that is the proxyâ€™s target (VarPrototype),

		bind this to the real instance (receiver),

		avoid any second trip through the proxy machinery.

		This keeps the â€œfirst-touchâ€ cost to one proxy invocation and guarantees
		that all subsequent property reads hit the freshly cached
		this[childName] own-property at plain-object speed.
		*/
		//return target[prop] || target.pU.call(receiver,prop);
		
		//Prototype-owned props (pU, path, toString, â€¦)
		//if(prop in target){
		//	return target[prop];
		//}
		//Prototype-owned methods (pU, path, toString, â€¦)
		//if(prop in Var.prototype){
		//	return Var.prototype[prop];
		//}
		
		
		/*//Already-materialised child (own-prop on the instance)
		const cached = Reflect.get(receiver, prop, receiver);
		if(cached !== undefined){
			return cached;
		}
		that caused infinite loop
		V.hello
		bellsack161.html:2384 Uncaught RangeError: Maximum call stack size exceeded
		at Reflect.get (<anonymous>)
		at Object.get (bellsack161.html:2384:26)
		at Reflect.get (<anonymous>)
		at Object.get (bellsack161.html:2384:26)
			Hereâ€™s the one-line fix that stops the infinite recursion.
		(Only the get trap is touched.)

		diff
		Copy
		Edit
		@@
		-		//Already-materialised child (own-prop on the instance)
		-		const cached = Reflect.get(receiver, prop, receiver);
		-		if(cached !== undefined){
		-			return cached;
		-		}
		+		//Already-materialised child (own-prop on the *instance*) â€“ check without climbing the
		+		//prototype chain so we donâ€™t re-enter this proxy trap.
		+		if (Object.prototype.hasOwnProperty.call(receiver, prop)) {
		+			return receiver[prop];
		+		}
		*/
		//Already-materialised child (own-prop on the *instance*) â€“ check without climbing the
		//prototype chain so we donâ€™t re-enter this proxy trap.
		if(Object.prototype.hasOwnProperty.call(receiver, prop)){
			return receiver[prop];
		}
		
		//First-touch child: create & cache via pU
		//return target.pU.call(receiver, prop);
		//First-touch child â€” use receiver.pU; the lookup
		//resolves on Var.prototype and never re-enters the proxy.
		return receiver.pU(prop);
	},
	set(target,prop,value,receiver){
		throw new Error(
			'Unexpected VarProxy set for property '+String(prop)+
			'. Built-in Var fields must exist on Var.prototype, and dynamic child Vars must be defined directly on their parent.'
		);
	},
};

//Var.prototype = new Proxy(Var.prototype, varProxyHandler);
//Prevent varProxyHandler.set from happening in the Var constructor. The Proxy is attached
//as proto of Var.prototype after every built-in constructor field and prototype method exists.
Var.prototype.po = false; //Prototype fallback for po object/existence cache flag.
Var.prototype.big = null; //Prototype fallback for optional large name payload.
Var.prototype.name = null; //Prototype fallback for local Var name.
Var.prototype.cache = null; //Prototype fallback for application/runtime derived-value cache.
Var.prototype.qcache = null; //CommentByCodex2026-12-10[ Cleared when VarVM.setQ changes rooms. ]
Var.prototype.k = null; //CommentByCodex2026-12-10[ Shared scalar state, private until joined. ]
Var.prototype.undo = null; //CommentByCodex2026-12-10[ Topology-edit undo snapshots only. ]
// A Wave is a native Var. Its one saved owner number lives on the original
// GobId$ child, so edits, copies and native save/load all see the same value.
function validWaveOdoId(value){
	if(!Number.isInteger(value)||value<0||value>7)throw RangeError("Wave odoId must be an integer from 0 to 7");
	return value;
}
Object.defineProperty(Var.prototype,"odoId",{
	get(){return validWaveOdoId(this.pu?.GobId$?.p??1);},
	set(value){
		validWaveOdoId(value);
		this.pU("GobId$").setNow(value,0);
	}
});
Object.defineProperty(Var.prototype,'ptr',{
	get(){
		const cached=this.qcache?.ptr||this.cache.ptr;
		if(cached)return cached;
		const value=VarVM.getOrCreateVarElseNullIfInvalidString(this.name);
		if(!value)return null;
		if(VarVM.isQPath(this.name)){
			(this.qcache||(this.qcache={})).ptr=value;
			VarVM.varsWithQcache.add(this);
		}else this.cache.ptr=value;
		value.inPtrsAdd(this);
		return value;
	},
	configurable:true
});
Var.prototype.up = null; //Parent Var fallback; root has null.
Var.prototype.h = 0; //Tree-height fallback.
Var.prototype.pu = null; //Direct-child map fallback; instances create their own null-prototype object.
Var.prototype.mc = 3e7; //maxChilds fallback; 0 closes descendants recursively, values >=1e7 mean at least that many supported.
Var.prototype.pt = false; //StochasticVector pointer-container fallback; child p weights sum to 1, normally one 1 and the others 0.
Var.prototype.ob = null; //Application runtime object fallback.
Var.prototype.p = 0; //Scalar position/value fallback.
Var.prototype.v = 0; //Scalar velocity fallback.
Var.prototype.j = 0; //Logical version fallback.
Var.prototype.t = 0; //Timestamp fallback.
Var.prototype.tp = 1; //Last-touched p fallback used for direct-change detection.
Var.prototype.tv = 1; //Last-touched v fallback used for direct-change detection.
Var.prototype.kv = 0; //Current/temporary velocity decay fallback.
Var.prototype.dp = 0; //Temporary position-rate contribution fallback.
Var.prototype.dv = 0; //Temporary velocity-rate contribution fallback.
Var.prototype.gr = 0; //Temporary gradient fallback.
Var.prototype.prevGr = 0; //Previous-gradient debug fallback.
Var.prototype.mn = -Infinity; //Temporary lower p bound fallback.
Var.prototype.mx = Infinity; //Temporary upper p bound fallback.
Var.prototype.prevP = 0; //Saved p for epsilon probing fallback.
Var.prototype.ep = DefaultEpsilon; //Numerical-gradient epsilon fallback.
Var.prototype.am = 1; //Acceleration multiplier fallback.
Var.prototype.e = 0; //Local evaluated/active amount fallback.
Var.prototype.gp = DefaultGp; //Gradient position-correction multiplier fallback.
Var.prototype.pr = 0; //Spring target fallback.
Var.prototype.ps = 0; //Spring strength fallback.
Var.prototype.cv = 0; //Persistent base velocity decay fallback.
Var.prototype.ts = VarVM.defaultTS; //Shared time-scale fallback.
Var.prototype.listeners = null; //Listener Set fallback; actual Set is lazy.
Var.prototype.dirtNext = undefined; //Dirty linked-list pointer fallback.
Var.prototype.tempNext = undefined; //Temporary batch linked-list pointer fallback.
for(const field of ['j','t','tp','tv','e','pr','ps','cv','ts','kv','gr','prevGr',
	'mn','mx','am','dp','dv','gp','ep','prevP']){
	Object.defineProperty(Var.prototype,field,{
		get(){return this.k[field];},set(value){
			if(!Object.is(this.k[field],value)){this.k[field]=value;this.makeDirty();}
		},configurable:true
	});
}
for(const field of ['dirtNext','tempNext'])Object.defineProperty(Var.prototype,field,{
	get(){return this.k[field];},set(value){this.k[field]=value;},configurable:true
});
Object.defineProperties(Var.prototype,{
	//CommentByCodex2026-12-10[ p/v are fast mirrors; pp/vv broadcast writes immediately. ]
	pp:{get(){return this.p;},set(value){
		if(this.k.setNow(value,this.k.vv))this.makeDirty();
	},configurable:true},
	vv:{get(){return this.v;},set(value){
		if(this.k.setNow(this.k.pp,value))this.makeDirty();
	},configurable:true},
	ej:{get(){return this.k.ej;},set(value){this.setEj(value);},configurable:true},
	ea:{get(){return this.k.ea;},set(value){this.setEa(value);},configurable:true},
	es:{get(){return this.k.es;},configurable:true},
	ee:{get(){return this.k.ee;},set(value){
		if(!Array.isArray(value)||value.length!==3)throw new TypeError('ee expects [x,y,z]');
		const out=this.ee;
		out[0]=value[0];out[1]=value[1];out[2]=value[2];
	},configurable:true},
	eh:{get(){return this.k.eh;},set(value){
		if(!Array.isArray(value)||value.length!==3)throw new TypeError('eh expects [x,y,z]');
		const out=this.eh;
		out[0]=value[0];out[1]=value[1];out[2]=value[2];
	},configurable:true}
});

//Var.prototype.pushEpsilon = function(epsilon){
Var.prototype.pushEpsilon = function(){
	this.prevP = this.p;
	this.pp += this.ep;
};

Var.prototype.popEpsilon = function(){
	this.pp = this.prevP;
	this.prevP = 0;
};

//This is called when you do new Float32Array([V.Thing,V.Other.Thing2]) which becomes [V.Thing.p,V.Other.Thing2.p]
Var.prototype.valueOf = function(){ //the position, this.p, though calling this.p is probably more efficient.
	return this.p;
};

var singleQuoteEscape = str=>{
	return "'"+str.replace(/\\/g,"\\\\").replace(/'/g,"\\'").replace(/\r/g,"\\r").
		replace(/\n/g,"\\n").replace(/\u2028/g,"\\u2028").replace(/\u2029/g,"\\u2029")+"'";
};

//removed doAbbrev, moved that to nath, cuz .path_ cache interfered with that: //if doAbbrev, then if the path is the current ns (such as v.Bellsack.Room5) returns 'ns', else full path.
//FIXME dont cache it in path_ if its the ns one?
Var.prototype.path = function(){
	if(!this.cache.path){
		//return this.up ? this.up.path()+'.'+this.name : this.name;
		if(!this.up){
			this.cache.path = this.name; //likely is 'v' the root, or previously (before 2025-10-30) was 'V'.
		//}else if(doAbbrev && (this == ns)){
		//	this.cache.path = 'ns';
		}else{
			let upPath = this.up.path();
			//if(isVarPath(this.name)){ //this is wrong cuz its a .name not the whole path
			if(isDotPathSegment(this.name)){ //if(isVarLit(this.name)){
				this.cache.path = upPath+'.'+this.name;
			}else{
				this.cache.path = upPath+'['+singleQuoteEscape(this.name)+']';
			}
		}
	}
	return this.cache.path;
};

//returns the ns. path if its in the ns, else returns path from v.
Var.prototype.nath = function(){ //TODO rename to qath?
	if(!this.qcache?.nath){
		const qc=this.qcache||(this.qcache={});
		VarVM.varsWithQcache.add(this);
		if(!this.up){
			qc.nath = this.name; //likely is 'v' the root, or previously (before 2025-10-30) was 'V'.
		}else if(this == q){ //}else if(this == ns){
			qc.nath = 'q'; //this.nath_ = 'ns';
		}else{
			let upNath = this.up.nath();
			if(isDotPathSegment(this.name)){ //if(isVarLit(this.name)){
				qc.nath = upNath+'.'+this.name;
			}else{
				qc.nath = upNath+'['+singleQuoteEscape(this.name)+']';
			}
		}
	}
	return this.qcache.nath;
};

Var.prototype.toString = function(){
	return this.nath();
	//return this.path();//return this.up ? this.up.toString()+'.'+this.name : this.name;
	//return '{type:"vox_var",p:'+this.p+',v:'+this.v+',kv:'+this.kv+',dp:'+this.dp+',dv:'+this.dv+',mn:'+this.mn+',mx:'+this.mx+'}';
};

//Retain the old scheduler spelling as the same two-pass update.
VarVM.next = dt=>VarVM.nextState(dt);

Var.prototype.nextState = function(dt){
	return this.k.nextState(dt);
};

//getParamNames((a/*2 3 4*/, b/*5 6*/, c)=>(a+b)) returns [['a',2,3,4],['b',5,6],['c']].
var getParamNames = funcOrStr=>{
	const fnStr = funcOrStr.toString().replace(/[\r\n]/g, '').trim();
	if(fnStr.startsWith('()=>')){
		return [];
	}
	const params = fnStr.slice(fnStr.indexOf('(') + 1, fnStr.indexOf(')')).split(',')
		.map(param => param.trim().match(/(\w+)(?:\/\*([^*]+)\*\/)?/));
	return params.map(match => {
		const [_, name, comment] = match;
		const numbers = comment ? comment.match(/\d+/g) : [];
		return [name, ...(numbers || []).map(Number)];
	});
};

Var.prototype.setOb = function(gobOrGame){
	this.ob = gobOrGame;
	return this;
};




//Example fields 'p' 'v' 'kv' 'dp' 'dv' 'mn' 'mx'. someVar.fieldGetter('p')() returns someVar.p
Var.prototype.fieldGetter = function(field){
	const thisVar = this;
	return ()=>(thisVar[field]);
};

//Example fields 'p' 'v' 'kv' 'dp' 'dv' 'mn' 'mx'.
//someVar.fieldSetter('p')(someVar.fieldGetter('p')()+1) increments someVar.p
Var.prototype.fieldSetter = function(field){
	//FIXME throw if field starts with a capital letter cuz thats child
	const thisVar = this;
	const writable=field==='p'?'pp':field==='v'?'vv':field;
	return val=>(thisVar[writable] = val);
};

/*This makes (the next version of todo) the editor at the top left appear with input type=range sliders
of the selected Gob, in the selectedGobVarsDiv_table code, similar to this:
V.testnet.gob$Zxbv95B$dT3MVDu7Akt8PZNHAMeB4ZwNeats2TeDchR
Var.name												 .p																.pr	.ps	.cv
Y	min=0 max=16777215
74972.52934667701
min=0 max=16777215
0	min=0 max=100
0	min=0 max=3
0
X	min=0 max=16777215
75182.65197622102
min=0 max=16777215
0	min=0 max=100
0	min=0 max=3
0
heightToWidthRatio	min=-5 max=5
0.9336636940953708	min=-5 max=5
0	min=0 max=100
0	min=0 max=3
0
make a new SigmoidNumEditor of that field in this Var such as to edit thisVar.cv or thisVar.p.
Theres some arbitrary interpretation involved in which var names (Y and X especially) get scaled how much
in the display of the editor, how much of the range of the slidebar (input type=range) means which number ranges,
but if you call fieldEditor again later it will use updated Var values to give you a more relevant editor.
*/
Var.prototype.fieldEditor = function(field, isForMenu){
	//the first 2 params of every gob.brain func should be Y and X which range 0 to 0xffffff.
	let isYX = this.name=='Y' || this.name=='X';
	let add = 0;
	let mul = 1;
	let hardMin = -(2**30);
	let hardMax = 2**30;
	if(field == 'name'){ //string name so uses a StringViewer instead of a SigmoidNumEditor. Its just for displaying the string in the table.
		return new StringViewer(this.name);
	}else if(field == 'path'){ //string name so uses a StringViewer instead of a SigmoidNumEditor. Its just for displaying the string in the table.
		return new StringViewer(this.path());
	}else if(field == 'p'){ //position
		if(isYX){
			add = this.p|0;
			mul = 300; //FIXME?
			hardMin = 0;
			hardMax = 0xffffff;
		}else if(this.name=='gravY'){ //FIXME put these default ranges (how big does slider movement mean?) somewhere else
			add = 0; //FIXME?
			mul = 100; //FIXME?
			hardMin = -1000;
			hardMax = 1000;
		}else if(this.name=='DisplayErrsOnSurfInBrightGreenIfAbsMoreThan'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = .002; //FIXME?
			hardMin = 0;
			hardMax = .02;
		}else if(this.name=='AddToDensityForTesting'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			/*add = 0; //FIXME?
			mul = .01; //FIXME?
			hardMin = -.1;
			hardMax = .1;
			*/
			add = 0; //FIXME?
			mul = .7; //FIXME?
			hardMin = -2;
			hardMax = 2;
		}else if(this.name=='SignedDistanceNewtonIterations'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = 40; //FIXME?
			hardMin = 2;
			hardMax = 256;
		}else if(this.name=='SignedDistanceSpeed'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = .2; //FIXME?
			hardMin = 0;
			hardMax = 1;
		}else if(this.name=='DensityOfSlightAttractToVec3_mul'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = .15; //FIXME?
			hardMin = 0;
			hardMax = .5;
		}else if(this.name=='Display3dLocalMinsOfGradientMagLessThan'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = .05; //FIXME?
			hardMin = 0;
			hardMax = .2;
		}else if(this.name=='MultiprobeSortDensityMul'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0; //FIXME?
			mul = 50; //FIXME?
			hardMin = 0;
			hardMax = 1000;
		}else if(this.name=='StartStrongRecovWhenBallPenetrTerMoreThan'){
			//FIXME stop hard-coding these slider ranges. find a standard place to put it outside Var*.js
			add = 0;
			mul = 1.3;
			hardMin = -5;
			hardMax = 5;
		}else{
			/*//TODO should i remove is and do since those start with lowercase?
			//Var childs must start Capital, but its not just for childs.
			if((field.startsWith('is')||field.startsWith('Is') || field.startsWith('do')||field.startsWith('Do')) && (this.p===0 || this.p===1)){
				return new CheckboxVarEditor(this); //like for V.testnet.game.doRps
			}*/
			if((this.name.startsWith('Is') || this.name.startsWith('Do') || this.name.startsWith('Enable') || this.name.startsWith('Always'))
					&& (this.p===0 || this.p===1)){
				return new CheckboxVarEditor(this); //like for v.Bellsack.Room5.Opt.IsGraphicsDebug.p
			}
			//add = this.p;
			add = 0; //FIXME?
			mul = 10; //FIXME?
			hardMin = -100;
			hardMax = 100;
		}
	}else if(field == 'v'){ //velocity
		add = 0;
		if(isYX){
			mul = 100; //FIXME?
		}else{
			mul = 10; //FIXME?
		}
		hardMin = -1000; //FIXME?
		hardMax = 1000; //FIXME?
	}else if(field == 'pr'){ //target position, that a simulated spring pushes toward
		if(isYX){
			add = this.p|0;
			mul = 500; //FIXME?
			hardMin = 0;
			hardMax = 0xffffff;
		}else{
			add = this.p;
			mul = 10; //FIXME?
			hardMin = -100; //FIXME
			hardMax = 100; //FIXME
		}
	}else if(field == 'ps'){ //strength of the pr spring
		//This should be a log scale from 0 up
		add = -5; //FIXME
		mul = 10; //FIXME
		hardMin = 0;
		hardMax = 30;
	}else if(field == 'cv'){ //bases velocity decay
		//This should be a log scale from 0 up
		add = -5; //FIXME
		mul = 10; //FIXME
		hardMin = 0;
		hardMax = 30;
	}else if(field == 'kv'){ //dynamic velocity decay, that in Var.nextState is reset to Var.cv
		//This should be a log scale from 0 up
		add = -5; //FIXME
		mul = 10; //FIXME
		hardMin = 0;
		hardMax = 30;
	}else{
		ave = 0; //FIXME?
		mul = 10; //FIXME?
		hardMin = -100;
		hardMax = 100;
	}
	//FIXME its not using hardMin or hardMax
	let getter = this.fieldGetter(field);
	let setter = this.fieldSetter(field,isForMenu); //FIXME does fieldSetter even take 2 params?
	const numEditor = new NumEditor(getter, setter);
	const sigmoidNumEditor = new SigmoidNumEditor(numEditor, add, mul);
	sigmoidNumEditor.labelPrefix = this.name; //not this.path() that would be too long, but TODO make the dom display that on hover in a title
	//FIXME throws "Have no dom" if do this early. Doing in SigmoidNumEditor.prototype.putInDom = function(dom) instead. sigmoidNumEditor.updateDom(); //cuz changed labelPrefix. Dont wait for user to change the slider (input type=range). Update it now.
	/*let extraSetterEvent = ()=>{
		//sigmoidNumEditor.
	};
	if(isForMenu){
		const innerSetter = this.fieldSetter(field);
		setter = val=>{
			innerSetter(val);
			console.error('TODO innerSetter');
			//throw new Error('TODO');
		};
	}else{
		setter = this.fieldSetter(field);
	}
	return new SigmoidNumEditor(new NumEditor(getter, setter), add, mul);
	*/
	return sigmoidNumEditor;
};

//returns a list of them which normally goes in VarEditors which is a list of lists of editors
//which exists in Blob Monsters Game 2025-11-13 but not in Bellsack. might bring in that code
//to display a 2d grid of these editors of some list of Vars you select or search for.
Var.prototype.fieldEditors = function(){
	return [
		//FIXME theres no "game.isDisplayFullVarNamesInTable" in bellsack. but dont want to
		//break compatibility. check if it exists anyways, but dont assume the 'game' var
		//even exists. we would do that as q.Opt.NameOfOption.p in bellsack.
		this.fieldEditor(game.isDisplayFullVarNamesInTable.p ? 'path' : 'name'),
		
		this.fieldEditor('v',false), //false not isForMenu, cuz is for the 2d grid on the bottom right controlled by "vars" checkbox.
		this.fieldEditor('p',false),
		this.fieldEditor('pr',false),
		this.fieldEditor('ps',false),
		this.fieldEditor('cv',false),
	];
};

const VarProxy = new Proxy(Object.create(null),varProxyHandler);
Object.setPrototypeOf(Var.prototype,VarProxy); //instance -> Var.prototype -> VarProxy

//var LogScale = function(mul){
//	this.mul = mul;
//};
//LogScale.prototype.forward = function(val){
//	//FIXME how do i get it into range 0 to 1? Just use sigmoid? Use tanh for range -1 to 1?
//	return this.mul*Math.log(val);
//};

//set(get()+1) increments the val, for example.
var NumEditor = function(get, set){
	this.get = get;
	this.set = set;
};

//wrapMe is a NumEditor such as wrapping a raw Var.ps or Var.p or Var.kv
var SigmoidNumEditor = function(wrapMe, optionalAdd, optionalMul, optionalMin, optionalMax){
	//FIXME put in event to unlisten in Var, and set slider state, similar to
	//how CheckboxVarEditor did it, cuz I changed q.Opt.SignedDistanceNewtonIterations .
	this.add = optionalAdd || 0;
	this.mul = optionalMul || 1;
	this.min = optionalMin || (-(2**30));
	this.max = optionalMax || (2**30);
	this.wrapMe = wrapMe;
};

const sigmoid = x=>(1/(1+Math.exp(-x)));

const inverseSigmoid = x=>{
	x = Math.max(0, Math.min(x, 1)); //so outside that range its -Infinity or Infinity, instead of NaN
	return Math.log(x/(1-x));
};

SigmoidNumEditor.prototype.get = function(){
	//return sigmoid(this.add+this.mul*this.wrapMe.get());
	return sigmoid((this.wrapMe.get()-this.add)/this.mul);
};

SigmoidNumEditor.prototype.set = function(val){
	//this.wrapMe.set((inverseSigmoid(val)-this.add)/this.mul);
	//this.wrapMe.set(inverseSigmoid(val+this.add)*this.mul);
	this.wrapMe.set(Math.max(this.min, Math.min(this.add+this.mul*inverseSigmoid(val), this.max)));
	//console.log('SigmoidNumEditor set '+val);
	this.updateDom(); //needed to update the label under the slider when its in the menu
};

SigmoidNumEditor.prototype.updateDom = function(){
	if(!this.dom){
		Err('Have no dom');
	}
	let slider = document.getElementById(this.idPrefix+'_slider');
	let label = document.getElementById(this.idPrefix+'_label');
	let newVal = this.get();
	if(newVal != slider.valueAsNumber){ //less dom events, only if changed, cuz might interfere with mouse drag events of the slider
		//FIXME 2025-3-7 this is not updating the label in NS.game.gravY.fieldEditor('p'), which is the first time
		//I used a SigmoidNumEditor outside the grid menu on the bottom right of screen (that "vars" checkbox displays or not),
		//and that grid has its own update loop that runs once per video frame. Menu checkboxes and menu sliders
		//are a separate event system, so we probably need to make new event in SigmoidNumEditor.prototype.set
		//but without creating duplicate events in the grid sliders.
		slider.valueAsNumber = newVal;
		//label.textContent = this.wrapMe.get();
	}
	let correctLabelText = ''+this.wrapMe.get();
	if(this.labelPrefix) correctLabelText = this.labelPrefix+' '+correctLabelText;
	if(label.textContent != correctLabelText){ //avoid slow dom event if didnt change
		label.textContent = correctLabelText;
	}
};

var NextIdNum = 1000;

SigmoidNumEditor.prototype.putInDom = function(dom){
	if(this.dom){
		this.dom.innerHTML = ''; //clear previous
		this.dom = null;
	}
	const thisEditor = this;
	this.idPrefix = 'sigmoidNumEditor_'+(NextIdNum++);
	let s = '';
	
	s += '<font color=gray>add='+this.add+' mul='+this.mul+'</font><br>';
	s += '<input type=range id='+this.idPrefix+'_slider min=0, max=1 step=.001></input><br>';
	s += '<label id='+this.idPrefix+'_label value='+this.wrapMe.get()+'></input><br>';
	
	/*
	for(let i=0; i<selectedGob.vars.length; i++){
		let v = selectedGob.vars[i];
		for(let field of fields){
			let slider = document.getElementById('slider_'+v.name+'_'+field);
			//dont mod dom nodes, which causes event problems if mouse is acting on it, unless it actually changed
			let changed = slider.valueAsNumber != v[field];
			if(changed){
				slider.valueAsNumber = v[field];
			}
			let isBigDim = (v.name == 'Y' || v.name == 'X') && field=='p';
			if(!isBigDim){
				//if(changed){
					let label = document.getElementById('label_'+v.name+'_'+field);
					//label.innerHTML = ''+v[field];
					label.textContent = ''+v[field];
				//}
			}
		}
	}
	*/
	
	
	//dom.innerHTML = 'SigmoidNumEditor, add='+this.add+' mul='+this.mul; //FIXME
	dom.innerHTML = s;
	
	let slider = document.getElementById(this.idPrefix+'_slider');
	slider.addEventListener('input', function(){
		let val = this.valueAsNumber;
		//let prevVal = v[field];
		//v[field] = val;
		let prevVal = thisEditor.get();
		thisEditor.set(val);
		//console.log('Set '+v.path()+'.'+field+' from '+prevVal+' to '+val);
		console.log('SigmoidNumEditor changed from '+prevVal+' to '+val);
	});
	
	this.dom = dom;
	this.updateDom();
};

//like SigmoidNumEditor but made for viewing its string Var.name. Goes in VarEditors (list of lists of editor).
var StringViewer = function(str){
	this.str = str;
};

StringViewer.prototype.putInDom = function(dom){
	dom.innerHTML = this.str;
	this.dom = dom;
};

StringViewer.prototype.updateDom = function(){
	//do nothing. updateDom is just here for compatibility with SigmoidNumEditor
};

//for Var's whose value is 0 or 1, like V.testnet.game.doRps turns Rock Paper Scissors mode on/off.
//Puts a checkbox on screen that mods that var.p when clicked and updates itself on screen if Var changes
//after polling using this.updateDom();
var CheckboxVarEditor = function(theVar, optionalText){
	this.bo = theVar; //bo is opposite spelling of ob (object). object.bo gets Var. Var.ob gets object.
	//this.text = optionalText || theVar.path();
	this.text = optionalText || theVar.name;
};

/*var onDomDeleted = (domNode,callback)=>{
	if(!domNode.isConnected){
		callback();
		return;
	}
	//Choose a stable ancestor to observe
	let parent = domNode.parentNode || document;

	const obs = new MutationObserver(()=>{
		// If the node is no longer connected, it has left the DOM tree
		if(!domNode.isConnected){
			obs.disconnect();
			console.log('onDomDeleted calling callback='+callback);
			callback();
		}
	});

	obs.observe(parent, {
		childList: true,
		subtree: true
	});
	//FIXME when to this.bo.unlisten(varListener)? js doesnt have garbage collection (of this editor) listener.
	//Could check inside varListener (when the event happens) is dom/this.bo in the dom tree, and if not, then remove the listener.
	//That could happen cuz of dom.innerHTML = ''; called externally.
	/*TODO try this from gpt5.1
	function onRemovedFromDomTree(domNode, callback){
		// If it's already gone, fire immediately
		if(!domNode.isConnected){
			callback();
			return;
		}

		// Choose a stable ancestor to observe
		let parent = domNode.parentNode || document;

		const obs = new MutationObserver(()=>{
			// If the node is no longer connected, it has left the DOM tree
			if(!domNode.isConnected){
				obs.disconnect();
				callback();
			}
		});

		obs.observe(parent, {
			childList: true,
			subtree: true
		});
	}*
};*/

var addOnDomDeleted = function(node,callback){ //adds event listener
	if(!node)return;
	if(!node.isConnected){
		callback();
		return;
	}
	if(!addOnDomDeleted.list){
		addOnDomDeleted.list=[];
		addOnDomDeleted.obs=new MutationObserver(()=>{
			let a=addOnDomDeleted.list;
			for(let i=a.length-1;i>=0;--i){
				let o=a[i];
				if(!o.node.isConnected){
					a.splice(i,1);
					o.callback();
				}
			}
		});
		addOnDomDeleted.obs.observe(document,{childList:true,subtree:true});
	}
	addOnDomDeleted.list.push({node,callback});
};

CheckboxVarEditor.prototype.putInDom = function(dom){
	const thisEditor = this;
	this.idPrefix = 'checkboxVarEditor_'+(NextIdNum++);
	let firstVal = !!this.bo.p;
	let s = '<input type=checkbox id='+this.idPrefix+'_chk '+(firstVal?'checked':'')+'></input><label for='+this.idPrefix+'_chk title="'+thisEditor.bo.path()+'">'+this.text+'</label>';
	dom.innerHTML = s;
	this.dom = dom;
	const chk = document.getElementById(this.idPrefix+'_chk');
	let domListener = function(){
		thisEditor.bo.pp = chk.checked ? 1 : 0;
		console.log('CheckboxVarEditor '+thisEditor.bo.path()+'.p = '+thisEditor.bo.p);
	};
	chk.addEventListener('input', domListener);
	let varListener = (anc,me,map)=>{ //this.bo is the Var edited. This code runs when the Var changes or sometimes when it didnt change.
		console.log('CheckboxVarEditor listener, me='+me.path()+' me.p='+me.p);
		//happens on its own when checkbox changes checked/unchecked: domListener();
		chk.checked = !!me.p; //p is 0 for unchecked, 1 for checked. other values like .3 or -19 count as checked.
	};
	this.bo.listen(varListener);
	addOnDomDeleted(chk, function(){
		thisEditor.bo.unlisten(varListener);
	}); //in case dom.innerHTML = '';
};

CheckboxVarEditor.prototype.updateDom = function(){
	if(!this.dom){
		Err('Have no dom');
	}
	let chk = document.getElementById(this.idPrefix+'_chk');
	let newVal = !!this.bo.p;
	if(chk.checked !== newVal){ //avoid slow dom event if value didnt change
		chk.checked = newVal;
	}
};

CheckboxVarEditor.prototype.deleteDom = StringViewer.prototype.deleteDom = SigmoidNumEditor.prototype.deleteDom = function(){
	if(this.dom){
		this.dom.innerHTML = '';
		delete this.dom;
	}
};









//this uses js digits. i prefer dvBase64Digits cuz they are all valid in js var names and are in ascending order.
//dagball.bytesToBase64 = bytes=>btoa(String.fromCharCode.apply(null, bytes)); //returns string

//bytesToBase64 = bytes=>jsBase64ToDvBase64(btoa(String.fromCharCode.apply(null, bytes))); //returns string



//use this one cuz its sorted by utf8 and ascii except = padding
const dvBase64Digits = '$0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ_abcdefghijklmnopqrstuvwxyz=';
//This is whats made by javascript atob and btoa funcs. This one is only used internally for atob and btoa
const jsBase64Digits = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=';

/*
//TODO getting rid of jsBase64Digits and atob and btoa, use dvBase64Digits only.

var bytesToJsBase64 = bytes=>btoa(String.fromCharCode.apply(null, bytes)); //returns string

var jsBase64ToBytes = base64=>{ //returns Uint8Array
	const binaryString = atob(base64);
	const len = binaryString.length;
	const bytes = new Uint8Array(len);
	for (let i = 0; i < len; i++) {
		bytes[i] = binaryString.charCodeAt(i);
	}
	return bytes;
};

//dvbase64 has no = padding. expand to multiple of 4 size to convert back to js.
var jsBase64ToDvBase64 = function(jsBase64){
	let s = ''; //TODO char array or something is faster?
	let end = jsBase64.indexOf('=');
	if(end == -1) end = jsBase64.length;
	for(let i=0; i<end; i++){
		s += digitJsToDv[jsBase64[i]];
	}
	return s;
};

//dvBase64Digits and Uint8Array
var base64ToBytes = function(base64){
	return jsBase64ToBytes(dvBase64ToJsBase64(base64));
};
	
//dvBase64Digits and Uint8Array
var bytesToBase64 = function(bytes){
	return jsBase64ToDvBase64(bytesToJsBase64(bytes));
};

var digitJsToDv = {}; //transforms between 2 sets of base64 digits
var digitDvToJs = {};
for(let i=0; i<65; i++){ //last digit is = for padding, but dv base64 doesnt use it. js base64 does.
	let jsDigit = jsBase64Digits[i];
	let dvDigit = dvBase64Digits[i];
	digitJsToDv[jsDigit] = dvDigit;
	digitDvToJs[dvDigit] = jsDigit;
}

//dvbase64 has no = padding. expand to multiple of 4 size to convert back to js.
var jsBase64ToDvBase64 = function(jsBase64){
	let s = ''; //TODO char array or something is faster?
	let end = jsBase64.indexOf('=');
	if(end == -1) end = jsBase64.length;
	for(let i=0; i<end; i++){
		s += digitJsToDv[jsBase64[i]];
	}
	return s;
};

var dvBase64ToJsBase64 = function(dvBase64){
	let s = ''; //TODO char array or something is faster?
	for(let i=0; i<dvBase64.length; i++){
		s += digitDvToJs[dvBase64[i]];
	}
	while(s.length&3){ //while not a multiple of 4
		s += '='; //pad
	}
	return s;
};*/

var testBase64ToFromBytes = ()=>{
	let listOfByteArrays = [Uint8Array.of(2,3,17,255,254,3,3,2,171,170,199),Uint8Array.of(10),Uint8Array.of(),Uint8Array.of(1,2,3,4),Uint8Array.of(1,2,3,4,5),Uint8Array.of(1,2,3,4,5,6),Uint8Array.of(1,2,3,4,5,6,7)];
	for(let testNum=0; testNum<listOfByteArrays.length; testNum++){
		let bytes = listOfByteArrays[testNum];
		let b64 = bytesToBase64(bytes);
		let bytesRebuilt = base64ToBytes(b64);
		if(bytes.length != bytesRebuilt.length) Err('bytesRebuilt different len');
		for(let i=0; i<bytes.length; i++) if(bytes[i] != bytesRebuilt[i]) Err('bytes[i] != bytesRebuilt[i] i='+i);
		console.log('testBase64ToFromBytes_'+testNum+' test pass, bytes='+[...bytes].join(',')+' base64='+b64);
	}
};

///START NEW BASE64STUFF

var base64DigitToUint6 = {};
for(let i=0;i<64;i++) base64DigitToUint6[dvBase64Digits[i]] = i;

var GetUint6InByteArray = function(bytes,i){ //bytes is viewed as followed by 0 bits
	let bit = i*6, j = bit>>3, sh = bit&7;
	return ((((bytes[j]||0)<<8)|(bytes[j+1]||0)) >> (10-sh)) & 63;
};
var Uint6At = GetUint6InByteArray;

var GetUint6InBase64 = function(s,i){ //base64 string is viewed as followed by 0 bits
	let c = s[i];
	if(c===undefined || c=='=') return 0;
	let v = base64DigitToUint6[c];
	if(v===undefined) throw new Error('Bad base64 char: '+c);
	return v;
};

var GetByteInBase64 = function(s,i){
	let bit = i*8, j = Math.floor(bit/6), sh = bit%6;
	return (((GetUint6InBase64(s,j)<<6)|GetUint6InBase64(s,j+1)) >> (4-sh)) & 255;
};

var BytesToBase64MaybePad = function(bytes,isPad){
	let rawLen = Math.ceil(bytes.length*8/6);
	let outLen = isPad ? Math.ceil(bytes.length/3)*4 : rawLen;
	let a = [], chunks = [];
	for(let i=0;i<outLen;i++){
		a.push(i<rawLen ? dvBase64Digits[Uint6At(bytes,i)] : '=');
		if(a.length >= 0x8000){ chunks.push(a.join('')); a.length = 0; }
	}
	if(a.length) chunks.push(a.join(''));
	return chunks.join('');
};

var bytesToBase64 = bytes=>BytesToBase64MaybePad(bytes,false); //dvBase64 no =
var bytesToJsBase64 = bytes=>BytesToBase64MaybePad(bytes,true); //dvBase64 with =, old name

var base64ToBytes = function(s){
	let end = s.indexOf('=');
	if(end != -1) s = s.substring(0,end);
	let bytes = new Uint8Array(Math.floor(s.length*6/8));
	for(let i=0;i<bytes.length;i++) bytes[i] = GetByteInBase64(s,i);
	return bytes;
};
///END NEW BASE64STUFF


testBase64ToFromBytes();


//from old base64 code:
//q.Hellooooooooooooooooooooooo4444ggggggggggggggggggggggggggggghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.path()
//"v.Bellsack.Room1['V$GqrcO1WUqmWOynUr9akYLca8mmj85snSCpt9kWrvLQ']"
//
//from NEW BASE64STUFF:
//q.Hellooooooooooooooooooooooo4444ggggggggggggggggggggggggggggghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.path()
//This is wrong 2026-7-25 cuz shoulda been v.Bellsack.Room1.V$GqrcO1WUqmWOynUr9akYLca8mmj85snSCpt9kWrvLQ
// "v.Bellsack.Room1['V$GqrcO1WUqmWOynUr9akYLca8mmj85snSCpt9kWrvLQ']"
//isVarLit was recently modified.
//At least theyre both V$GqrcO1WUqmWOynUr9akYLca8mmj85snSCpt9kWrvLQ. Just gotta fix that path thing.
//
//q.Hellooooooooooooooooooooooo4444ggggggggggggggggggggggggggggghhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhhddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddddd.path()
//'v.Bellsack.Room1.V$GqrcO1WUqmWOynUr9akYLca8mmj85snSCpt9kWrvLQ'
//That fixed it.

//TODO rewrite these comments:
//return 192 <= bytes[offset];
//return QFORK <= bytes[offset]; //QFORK is just below the line, of things above fork and things below dont. its an opcode to fork without knowing the length yet.
var byteHasChilds = byt=>(QFORK <= byt);
//var hasChilds = (bytes, offset)=>byteHasChilds(bytes[offset]);

var hashStringToHex = function(str){ //sha256, 64 chars. not the usual sha252 of 42 chars. This was used in earlier code. I dont really need it anymore. TODO remove?
	return bytesToHex(Hash.sha256(Unicode.stringToBytes(str)));
};
var hashBytesToBase64 = function(bytes){ //Uint8Array. sha252. 42 chars. drops last 4 bits so if you actually use 256 bits somewhere else such as ed25519 pubkey it doesnt think its a hash id.
	return bytesToBase64(Hash.sha256(bytes)).substring(0,hashLenChars);
};
var hashStringToBase64 = function(str){ //42 base64 chars. sha252.
	//return dagball.bytesToBase64(Hash.sha256(Unicode.stringToBytes(str))); //fixme remove === padding at end.
	return hashBytesToBase64(Unicode.stringToBytes(str));
};

var hexDigits = '0123456789abcdef'.split('');
var mapOfHexDigitToInt = {}; //vals are 0 to 15. filled in boot.
var mapOfDoubleHexDigitsToInt = {}; //vals are 0 to 255. filled in boot.
var bytesToHex = function(bytes){ return bytesAndRangeToHex(bytes,0,bytes.length); };
var doubleHexDigits = [];
for(let i=0; i<16; i++){
	mapOfHexDigitToInt[hexDigits[i]] = i;
	for(let j=0; j<16; j++){
		let hh = hexDigits[i]+hexDigits[j];
		doubleHexDigits.push(hh);
		mapOfDoubleHexDigitsToInt[hh] = ((i<<4)|j);
	}
};
var bytesAndRangeToHex = function(bytes,from,toExcl){
	let s = '';
	for(let i=from; i<toExcl; i++) s += doubleHexDigits[bytes[i]];
	return s;
};

//Var class was copied 2025-4-16 from blobMonstersGame_2025-3-27.html then modified TODO...
//blobMonstersGame used V.testnet. BellSack/LamGL will use V.bellsack.room1 or V.bellsack.makeUpARoomName etc,
//and V.htmls to put the html in,
//like v.htmls.sha256$9dda0dee909c8e96c82caf183cd938a1e07c23c9c79c06d5b53e626b36b54efc.big = '<html>...</html>' will load in iframe here,
//but only whichever of them has nonzero (or highest?) v.htmls.someHtml24353245.p.
//
//V is the root Var of the tree of Vars. Each Var is a time-series of .p/position and .v/velocity and .t/time. gob.influence like dagball.Circ.influence
//and dagball.Ball.influence is a Var that if its .p/value is 1 it exists and if 0 does not exist, in that namespace.
var varComparator = (a,b)=>{ //v < v.Bellsack < v.C < v.C.Hello < v.C.Zello
	let ap = a.path();
	let bp = b.path();
	return ap < bp ? -1 : (ap > bp ? 1 : 0);
};

class Varset{
	constructor(vars){
		let list = Array.from(vars || []);
		for(let i=1; i<list.length; i++){
			if(varComparator(list[i-1], list[i]) >= 0){
				throw new Error('Varset vars must be strictly increasing by varComparator, prev='+list[i-1].path()+', next='+list[i].path());
			}
		}
		this.list = Object.freeze(list);
		this.set = new Set(list);
		this.fields = {};
	}
	has(vr){
		return this.set.has(vr);
	}
	containsAll(varsetOrList){
		let list = varsetOrList instanceof Varset ? varsetOrList.list : varsetOrList;
		for(let vr of list){
			if(!this.has(vr)) return false;
		}
		return true;
	}
	equals(other){
		if(!(other instanceof Varset)) return false;
		if(this.list.length != other.list.length) return false;
		for(let i=0; i<this.list.length; i++){
			if(this.list[i] !== other.list[i]) return false;
		}
		return true;
	}
	toString(){
		return JSON.stringify(this.list.map(vr=>vr.path()));
	}
}

let varsetCache = new Map();
var getOrCreateVarset = vars=>{
	let list = vars instanceof Varset ? vars.list : Array.from(vars || []);
	for(let i=1; i<list.length; i++){
		if(varComparator(list[i-1], list[i]) >= 0){
			throw new Error('getOrCreateVarset vars must be strictly increasing by varComparator, prev='+list[i-1].path()+', next='+list[i].path());
		}
	}
	let key = list.map(vr=>vr.path()).join('\n');
	let ret = varsetCache.get(key);
	if(!ret){
		ret = new Varset(list);
		varsetCache.set(key, ret);
	}
	return ret;
};

//const V = window.V = new Var(null, 'V'); //var Var = function(optionalParentVar, optionalName, optionalBig, optionalGob)

const v=window.v=new Var(null,'v');
var q=window.q=v;

//VarjsRedesignY2027M7D25:
//Manual tests for Var.js segment/path/hash/base64/loadMap/touch behavior.
//Called by the top/red panel button. Do not run automatically at boot.
//These Var.j tests were made by GPT-5.6-Sol-ExtraHigh.
var testVarJ = function(){
	console.log('Starting testVarJ()');
	let assert = (cond,msg)=>{
		if(!cond) throw new Error('testVarJ failed: '+msg);
	};
	let assertEq = (a,b,msg)=>{
		if(a !== b) throw new Error('testVarJ failed: '+msg+', expected '+b+', observed '+a);
	};
	let pass = name=>console.log('testVarJ '+name+' passed');

	let vr = q.O1$VarjsTestWorkspace.VarJTest;
	vr.pp = 10;
	vr.vv = 20;
	vr.j = 0;
	vr.t = 30;
	vr.tp = vr.p;
	vr.tv = vr.v;

	vr.touch(40);
	assertEq(vr.j,0,'numeric touch does not change j');
	assertEq(vr.t,40,'numeric touch sets t');
	assertEq(vr.tp,vr.p,'numeric touch updates tp');
	assertEq(vr.tv,vr.v,'numeric touch updates tv');
	pass('numericTouch');

	vr.touch({addJ:5});
	assertEq(vr.j,5,'addJ-only touch adds to j');
	assertEq(vr.t,40,'addJ-only touch does not change t');

	vr.touch({t:50});
	assertEq(vr.j,5,'t-only touch does not change j');
	assertEq(vr.t,50,'t-only touch sets t');

	vr.touch({addJ:7,t:60});
	assertEq(vr.j,12,'touch can addJ and set t together');
	assertEq(vr.t,60,'touch can set t with addJ');
	pass('optionsMapTouch');

	vr.touch();
	assertEq(vr.j,13,'no-param touch defaults to addJ 1');
	assert(vr.t > 60,'no-param touch defaults to TimeId');
	pass('noParamTouch');

	let unchangedJ = vr.j;
	let unchangedT = vr.t;
	vr.touchIfTpv({addJ:9});
	assertEq(vr.j,unchangedJ,'unchanged p/v does not addJ');
	assertEq(vr.t,unchangedT,'unchanged p/v does not change t');

	vr.pp = 11;
	vr.touchIfTpv({addJ:9});
	assertEq(vr.j,unchangedJ+9,'changed p causes requested addJ');
	assertEq(vr.t,unchangedT,'j-only touchIfTpv does not change t');
	assertEq(vr.tp,vr.p,'j-only touchIfTpv updates tp');
	assertEq(vr.tv,vr.v,'j-only touchIfTpv updates tv');
	vr.touchIfTpv({addJ:9});
	assertEq(vr.j,unchangedJ+9,'touchIfTpv does not repeat the same change');
	pass('touchIfTpv');

	let parent = q.O1$VarjsTestWorkspace.VarJRecursive;
	let child = parent.Child;
	let grandchild = child.Grandchild;
	parent.j = 0;
	child.j = 0;
	grandchild.j = 0;
	parent.t = 70;
	child.t = 71;
	grandchild.t = 72;

	parent.touch({addJ:2});
	assertEq(parent.j,2,'touch changes the exact Var');
	assertEq(child.j,0,'parent touch does not change child j');
	assertEq(grandchild.j,0,'parent touch does not change grandchild j');
	pass('exactVarIndependence');

	parent.j = 0;
	parent.touchRecur({addJ:3});
	assertEq(parent.j,3,'touchRecur changes parent j');
	assertEq(child.j,3,'touchRecur changes child j independently');
	assertEq(grandchild.j,3,'touchRecur changes grandchild j independently');
	assertEq(parent.t,70,'j-only touchRecur leaves parent t');
	assertEq(child.t,71,'j-only touchRecur leaves child t');
	assertEq(grandchild.t,72,'j-only touchRecur leaves grandchild t');
	pass('touchRecur');

	parent.touch({});
	child.touch({});
	grandchild.touch({});
	let parentJ = parent.j;
	let childJ = child.j;
	let grandchildJ = grandchild.j;
	child.pp++;
	parent.touchIfTpvRecursive({addJ:4});
	assertEq(parent.j,parentJ,'recursive polling leaves unchanged parent j');
	assertEq(child.j,childJ+4,'recursive polling addsJ to changed child');
	assertEq(grandchild.j,grandchildJ,'recursive polling leaves unchanged grandchild j');
	pass('touchIfTpvRecursive');

	let mapSource = q.O1$VarjsTestWorkspace.VarJMapSource;
	mapSource.pp = 31;
	mapSource.vv = 32;
	mapSource.j = 33;
	mapSource.t = 34;
	let mapWithT = mapSource.toMap();
	let mapWithoutT = mapSource.toMap({excludeT:true});
	assertEq(mapWithT.j,33,'toMap includes j');
	assertEq(mapWithT.t,34,'toMap includes t by default');
	assertEq(mapWithoutT.j,33,'excludeT still includes j');
	assert(!('t' in mapWithoutT),'excludeT omits t');
	pass('jMapSerialization');

	let loadTarget = q.O1$VarjsTestWorkspace.VarJLoadTarget;
	loadTarget.pp = 1;
	loadTarget.vv = 2;
	loadTarget.j = 7;
	loadTarget.t = 90;
	loadTarget.tp = loadTarget.p;
	loadTarget.tv = loadTarget.v;
	loadTarget.loadMap({p:3,v:4,j:8,t:1},{keepHighestJ:true,mapWinsEqualJIfLocalClean:true});
	assertEq(loadTarget.p,3,'higher j wins even with lower incoming t');
	assertEq(loadTarget.j,8,'higher incoming j is stored');
	assertEq(loadTarget.t,90,'highest-j load leaves local t unchanged');
	loadTarget.loadMap({p:5,v:6,j:7,t:1000},{keepHighestJ:true,mapWinsEqualJIfLocalClean:true});
	assertEq(loadTarget.p,3,'lower j loses even with higher incoming t');
	pass('loadMapHighestJ');

	loadTarget.loadMap({p:7,v:8,j:8},{keepHighestJ:true,mapWinsEqualJIfLocalClean:true});
	assertEq(loadTarget.p,7,'server map wins equal j while local p/v is clean');
	loadTarget.pp = 9;
	loadTarget.loadMap({p:10,v:11,j:8},{keepHighestJ:true,mapWinsEqualJIfLocalClean:true});
	assertEq(loadTarget.p,9,'dirty local p/v survives an equal-j response');
	pass('equalJUsesLocalCleanRule');

	let copySource = q.O1$VarjsTestWorkspace.VarJCopySource;
	let copyTarget = q.O1$VarjsTestWorkspace.VarJCopyTarget;
	copySource.j = 123;
	copyTarget.copyLocalFrom(copySource);
	assertEq(copyTarget.j,123,'copyLocalFrom copies j');
	pass('copyLocalFromJ');

	let bestParent = q.O1$VarjsTestWorkspace.VarJBestTieBreakerByJElseT;
	let higherT = bestParent.HigherT;
	let higherJ = bestParent.HigherJ;
	higherT.pp = 1;
	higherJ.pp = 1;
	higherT.t = 20;
	higherJ.t = 10;
	higherT.j = 5;
	higherJ.j = 6;
	let previousBestTieBreakerByJElseT = VarVM.bestTieBreakerByJElseT;
	try{
		VarVM.bestTieBreakerByJElseT = false;
		assert(bestParent.best() === higherT,'equal p tie must be broken by higher t when bestTieBreakerByJElseT is false');
		pass('equalPTieBreaksByTWhenFlagFalse');

		VarVM.bestTieBreakerByJElseT = true;
		assert(bestParent.best() === higherJ,'equal p tie must be broken by higher j when bestTieBreakerByJElseT is true');
		pass('equalPTieBreaksByJWhenFlagTrue');
	}finally{
		VarVM.bestTieBreakerByJElseT = previousBestTieBreakerByJElseT;
	}

	console.log('Ending testVarJ(), all tests passed.');
};

//CommentByCodex2026-12-10[ Named members share one k immediately, not a later merge pass. ]
VarVM.fieldDefaults={p:0,v:0,j:0,t:0,pr:0,ps:0,cv:0,ts:1,gp:DefaultGp,
	ep:DefaultEpsilon,am:1,ej:'_n',ea:0,mc:3e7,pt:false};

var testVarjsEdjointMassSync = function(){
	if(VarVM.nextStateRunning)throw new Error('Edjoint test needs an idle VarVM');
	const oldDirt=VarVM.dirtHead,oldTemp=VarVM.tempHead;
	VarVM.dirtHead=VarVM.tempHead=null;
	const a=new Var(null,'v'),b=new Var(null,'v');
	const eq=(actual,expected,label)=>{
		if(actual!==expected)throw new Error('Edjoint test '+label+': '+actual+' !== '+expected);
	};
	try{
		a.pp=2;a.vv=1;a.am=.5;a.gr=2;
		b.pp=8;b.vv=4;b.am=.25;b.gr=3;
		a.setEj('VarjsMassSync_l');b.setEj('VarjsMassSync_l');
		eq(a.k,b.k,'one shared k');
		eq(a.k,VarVM.edjoint('VarjsMassSync_l'),'canonical named k');
		eq(a.p,6,'mass-weighted p');eq(b.v,3,'mass-weighted v');
		eq(a.am,1/6,'combined inverse mass');eq(b.gr,5,'summed gradient');
		a.gp=0;a.gr=0;a.mn=Math.max(a.mn,5);
		eq(VarVM.dirtHead,a.k,'scalar setter queues shared k');
		const original=Edjoint.prototype.nextState;
		let updates=0;
		try{
			Edjoint.prototype.nextState=function(dt){if(this===a.k)updates++;return original.call(this,dt);};
			VarVM.nextState(.25);
		}finally{Edjoint.prototype.nextState=original;}
		eq(updates,1,'one update per shared k');
		eq(a.p,6.75,'one dt integration');eq(b.p,a.p,'p mirror');
		eq(a.v,b.v,'v mirror');
		console.log('testVarjsEdjointMassSync passed');
	}finally{
		VarVM.retireVar(a);VarVM.retireVar(b);
		VarVM.dirtHead=oldDirt;VarVM.tempHead=oldTemp;
	}
};

var testVarjs = function(){
	console.log('Starting testVarjs()');

	let assert = (cond,msg)=>{
		if(!cond) throw new Error('testVarjs failed: '+msg);
	};
	let assertEq = (a,b,msg)=>{
		if(a !== b) throw new Error('testVarjs failed: '+msg+', expected '+b+', observed '+a);
	};
	let assertStarts = (s,prefix,msg)=>assert(s.startsWith(prefix),msg+', expected prefix '+prefix+', observed '+s);
	let assertEnds = (s,suffix,msg)=>assert(s.endsWith(suffix),msg+', expected suffix '+suffix+', observed '+s);
	let assertThrows = (fn,msg)=>{
		let didThrow = false;
		try{
			fn();
		}catch(e){
			didThrow = true;
		}
		assert(didThrow,msg);
	};
	let pass = name=>console.log('testVarjs '+name+' passed');

	let vws = v.O1$VarjsTestWorkspace;
	let qws = q.O1$VarjsTestWorkspace;
	vws.pp = 1;
	qws.pp = 1;

	try{
		let H41 = 'A'.repeat(41);
		let H42 = 'A'.repeat(42);
		let H43 = 'A'.repeat(43);
		let H42Dollar = '$'.repeat(42);

		assertEq(hashLenChars,42,'hashLenChars');
		assertEq(MinHashIdLen,'V$'.length+42,'MinHashIdLen');
		pass('constants');
		//testGraphicsBentCubeGeometry();

		assert(isVarHash('V$'+H42),'V$H42 is hash');
		assert(isVarHash('Sak$'+H42),'Sak$H42 is hash');
		assert(isVarHash('Json$'+H42),'Json$H42 is hash');
		assert(nameSyntax('_$'+H42)==='vag','underscore first chooses vag grammar');
		assert(isVarHash('V$'+H42Dollar),'hash suffix may contain $ as dvBase64 char');
		assert(!isVarHash('v$'+H42),'lowercase first prefix char rejected');
		assert(!isVarHash('$'+H42),'empty prefix rejected');
		assert(!isVarHash('Bad-Prefix$'+H42),'punctuation in prefix rejected');
		assert(!isVarHash('V$'+H41),'41-char suffix rejected');
		assert(!isVarHash('V$'+H43),'43-char suffix rejected');
		assert(!isVarHash('V$'+'A'.repeat(41)+'='),'= rejected in hash suffix');
		assert(!isVarHash('V$'+'A'.repeat(41)+'-'),'- rejected in hash suffix');
		assert(!isVarHash('Ed$'+H43),'ed25519-style 43-char suffix rejected');
		pass('isVarHash');

		assert(isVarLit('Hello'),'Hello literal');
		assert(isVarLit('Opt'),'Opt literal');
		assert(nameSyntax('_n20_n12_8_n19_12_18')==='vag','underscore-start name grammar');
		assert(isVarLit('G$short'),'G$short literal');
		assert(isVarLit('Ed$'+H43),'Ed$H43 literal, not hash');
		assert(!isVarLit('V$'+H42),'V$H42 not literal because hash-shaped');
		assert(!isVarLit('Sak$'+H42),'Sak$H42 not literal because hash-shaped');
		assert(!isVarLit('hello'),'lowercase bare not literal');
		assert(!isVarLit('9Hello'),'digit-start not literal');
		assert(isVarLit('$Hello'),'dollar-start literal without numerical interpretation');
		assert(!isVarLit('Hello World'),'space not literal');
		assert(!isVarLit('Hello-World'),'- not literal');
		assert(!isVarLit('A'.repeat(MaxLiteralNameLen+1)),'too-long literal rejected');
		pass('isVarLit');

		assert(isVarPathPrefix('q.A'),'q. path prefix');
		assert(isVarPathPrefix('v.A'),'v. path prefix');
		assert(isVarPathPrefix('V.A'),'V. path prefix');
		assert(isVarPathPrefix('ns.A'),'ns. path prefix currently accepted');
		assert(!isVarPathPrefix('x.A'),'x. not path prefix');
		assert(isVarPath('q.Thing.Blah.p'),'q path to field');
		assert(isVarPath('v.Bellsack.Room5.Thing'),'v path to Var');
		assert(isVarPath('V.Bellsack.Room5.Thing'),'V path currently accepted');
		assert(isVarPath("q.A['v.B.C']"),'quoted path segment accepted');
		assert(!isVarPath('Room1.X'),'path without root alias rejected');
		assert(!isVarPath('x.Bellsack.Room1'),'unknown path root rejected');
		assert(!isVarPath('q.Bad Path'),'path whitespace rejected');
		assert(!isVarPath("q.A['unterminated]"),'unbalanced quote rejected');
		assert(!isVarPath('q.A\\'),'trailing escape rejected');
		assert(!isVarPath('q.'+'A'.repeat(MaxVarPathLen)),'too-long path rejected');
		pass('isVarPath');

		assert(isChildName('Hello'),'child key accepts literal');
		assert(isChildName('V$'+H42),'child key accepts hash id');
		assert(isChildName('q.Thing.Blah.p'),'child key accepts path');
		assert(!isChildName('hello'),'child key rejects lowercase bare');
		assert(!isChildName('hello world'),'child key rejects raw big string');
		assert(!isChildName('q.Bad Path'),'child key rejects bad path');
		pass('isChildName');

		assert(isDotPathSegment('Hello'),'dot path accepts normal segment');
		assert(isDotPathSegment('V$'+H42),'dot path accepts hash id');
		assert(!isDotPathSegment('Hello-World'),'dot path rejects hyphen');
		assert(!isDotPathSegment('q.A'),'dot path rejects whole path string');
		pass('isDotPathSegment');

		let bytes32 = new Uint8Array(32);
		for(let i=0;i<bytes32.length;i++) bytes32[i] = i;
		let b64_32 = bytesToBase64(bytes32);
		assertEq(b64_32.length,43,'32 bytes encode to 43 chars');
		assertEq(base64ToBytes(b64_32).length,32,'32-byte base64 roundtrip length');
		for(let i=0;i<32;i++) assertEq(base64ToBytes(b64_32)[i],bytes32[i],'32-byte base64 roundtrip byte '+i);

		let bytes64 = new Uint8Array(64);
		for(let i=0;i<bytes64.length;i++) bytes64[i] = (255-i)&255;
		let b64_64 = bytesToBase64(bytes64);
		assertEq(b64_64.length,86,'64 bytes encode to 86 chars');
		assertEq(base64ToBytes(b64_64).length,64,'64-byte base64 roundtrip length');

		let bytes255 = new Uint8Array(32);
		for(let i=0;i<bytes255.length;i++) bytes255[i] = 255;
		let b64_255 = bytesToBase64(bytes255);
		assertEq(b64_255[42],dvBase64Digits[(255&15)<<2],'last base64 char for 32 bytes has final 4 bits then 2 zero bits');

		let old43 = bytesToBase64(Hash.sha256(Unicode.stringToBytes('prefix-test')));
		let new42 = hashStringToBase64('prefix-test');
		assertEq(old43.length,43,'old full sha256 base64 length');
		assertEq(new42.length,42,'new sha252 hash length');
		assertStarts(old43,new42,'new 42-char hash is prefix of old 43-char hash');
		pass('base64AndHash');

		let pub = ed25519PubKeyBytesToName(bytes32);
		assertStarts(pub,'Ed$','pubkey prefix');
		assertEq(pub.substring('Ed$'.length).length,43,'ed25519 pubkey suffix length 43');
		assert(!isVarHash(pub),'ed25519 pubkey name is not hash-shaped');
		let sig = ed25519SigBytesToName(bytes64);
		assertStarts(sig,'EdSig$','sig prefix');
		assertEq(sig.substring('EdSig$'.length).length,86,'ed25519 sig suffix length 86');
		assert(!isVarHash(sig),'ed25519 sig name is not hash-shaped');
		pass('ed25519Names');

		let direct = qws.NormalChild;
		assertEq(direct.name,'NormalChild','direct literal child name');
		assertEq(direct.big,null,'direct literal child big null');
		assertEnds(direct.path(),'.NormalChild','direct literal path dot form');

		let bigNoPrefix = 'hello world raw big VarjsRedesignY2027M7D25';
		let bigNoPrefixVar = qws[bigNoPrefix];
		assertEq(bigNoPrefixVar.name,'V$'+hashStringToBase64(bigNoPrefix),'raw big without prefix hashes to V$');
		assertEq(bigNoPrefixVar.big,bigNoPrefix,'raw big without prefix stored in big');
		assertEnds(bigNoPrefixVar.path(),'.'+bigNoPrefixVar.name,'hash child path dot form');

		let bigWithPrefix = 'G$hello world raw string VarjsRedesignY2027M7D25';
		let bigWithPrefixVar = qws[bigWithPrefix];
		assertEq(bigWithPrefixVar.name,'G$'+hashStringToBase64(bigWithPrefix),'raw big with prefix keeps prefix');
		assertEq(bigWithPrefixVar.big,bigWithPrefix,'raw big with prefix stored in big');

		assertThrows(()=>qws['bad$hello world'],'lowercase hash prefix rejected');
		assertThrows(()=>qws['Bad-Prefix$hello world'],'punctuation hash prefix rejected');
		assertThrows(()=>qws['q.Bad Path'],'bad path-like string throws instead of hashing');
		assertThrows(()=>qws['q.'+'A'.repeat(MaxVarPathLen)],'too-long path-like string throws instead of hashing');
		pass('pUCreateDirectAndBig');

		let hashId = 'V$'+H42;
		let hashVar = qws[hashId];
		assertEq(hashVar.name,hashId,'direct hash-id lookup name');
		assertEq(hashVar.big,null,'direct hash-id lookup has null big');
		assertEnds(hashVar.path(),'.'+hashId,'direct hash-id path dot form');
		pass('pUHashIdLookup');

		let loadBig = 'Sak$VarjsRedesignY2027M7D25 loadMap big content with spaces';
		let loadId = 'Sak$'+hashStringToBase64(loadBig);
		let loadTarget = qws.LoadMapWorkspace;
		loadTarget.loadMap({[loadId]:{big:loadBig,p:2,v:3,t:4}}, {keepNewest:true});
		assert(loadTarget.pu[loadId],'loadMap created hash child from big');
		assertEq(loadTarget.pu[loadId].big,loadBig,'loadMap stored big');
		assertEq(loadTarget.pu[loadId].p,2,'loadMap p');
		assertEq(loadTarget.pu[loadId].v,3,'loadMap v');
		assertEq(loadTarget.pu[loadId].t,4,'loadMap t');
		assertThrows(()=>loadTarget.loadMap({['Sak$'+H42]:{big:loadBig,p:1,t:5}}, {keepNewest:true}),'loadMap wrong hash throws');
		pass('loadMapHashBig');

		let noT = qws.LoadMapNoT;
		noT.loadMap({ChildWithoutT:{p:7,v:8}}, {});
		assertEq(noT.ChildWithoutT.p,7,'loadMap missing t p');
		assertEq(noT.ChildWithoutT.v,8,'loadMap missing t v');
		assertEq(noT.ChildWithoutT.t,1,'loadMap missing t defaults to 1 on new child');

		let newest = qws.KeepNewest;
		newest.pp = 10;
		newest.vv = 20;
		newest.touch(100);
		newest.loadMap({p:30,v:40,t:99}, {keepNewest:true});
		assertEq(newest.p,10,'keepNewest rejects older p');
		assertEq(newest.v,20,'keepNewest rejects older v');
		newest.loadMap({p:30,v:40,t:101}, {keepNewest:true});
		assertEq(newest.p,30,'keepNewest accepts newer p');
		assertEq(newest.v,40,'keepNewest accepts newer v');
		assertEq(newest.t,101,'keepNewest accepts newer t');
		pass('loadMapTime');

		let touch = qws.TouchTest;
		touch.pp = 1;
		touch.vv = 2;
		touch.touch(10);
		touch.touchIfTpv();
		assertEq(touch.t,10,'touchIfTpv unchanged keeps t');
		touch.pp = 3;
		touch.touchIfTpv();
		assert(touch.t > 10,'touchIfTpv changed p updates t');
		assertEq(touch.tp,touch.p,'touchIfTpv updates tp');
		assertEq(touch.tv,touch.v,'touchIfTpv updates tv');
		pass('touchIfTpv');

		let lit = qws.CCP.Lit$_10_11;
		let litA = lit._n8_8;
		let litB = lit._n8_9;
		let previousBestTieBreakerByJElseT = VarVM.bestTieBreakerByJElseT;
		try{
			VarVM.bestTieBreakerByJElseT = false;
			litA.pp = 1;
			litB.pp = 1;
			litA.t = 10;
			litB.t = 11;
			assert(lit.best() === litB,'Lit$ best picks highest t among same p');
			litA.pp = 2;
			assert(lit.best() === litA,'Lit$ best picks highest p before t');
		}finally{
			VarVM.bestTieBreakerByJElseT = previousBestTieBreakerByJElseT;
		}
		pass('quadCraftLitBest');

		let qcBallX = vws.QuadCraft.Room1.Ball.B5.X;
		qcBallX.pp = 12.5;
		qcBallX.vv = -0.25;
		qcBallX.touchIfTpv();
		assertEnds(qcBallX.path(),'.QuadCraft.Room1.Ball.B5.X','QuadCraft-like ball path');
		assert(qcBallX.t > 0,'QuadCraft-like touch time');
		assert(isVarLit('Lit$_10_11'),'QuadCraft Lit$_10_11 literal');
		assert(nameSyntax('_n8_8')==='vag','underscore name grammar');
		pass('quadCraftPaths');

		let o1 = qws.O1$GraphNode.Node12;
		let o2 = qws.O2$cw.Sak$ShortLiteral.Sak$InstanceShortLiteral;
		o1.pp = 1;
		o2.pp = 1;
		assertEnds(o1.path(),'.O1$GraphNode.Node12','O1$ path');
		assertEnds(o2.path(),'.O2$cw.Sak$ShortLiteral.Sak$InstanceShortLiteral','O2$ path');
		pass('objectDepthNames');

		testVarJ();
		testVarjsEdjointMassSync();

		vws.pp = 0;
		qws.pp = 0;
		console.log('Ending testVarjs(), all tests passed.');
	}catch(e){
		try{
			vws.pp = 0;
			qws.pp = 0;
		}catch(e2){
			console.error('testVarjs cleanup failed',e2);
		}
		throw e;
	}
};

//FIXME 2025-9-5+ rename V to v (lowercase) in case a variable in Sak language is named "V", but those starting with a capital letter,
//as usual in the Var tree, are child Var's, and others (what about those that dont start with a letter at all?)
//are builtins like toString, length, p, v, mn, dp, dv, kv, etc.
//verlapping someVar.v, v meaning the root Var instance, never follows "." so is unambiguous in code strings.
//Just dont use local var "v" since its a keyword in Sak language. Might find a way not to clutter global namespace so much.