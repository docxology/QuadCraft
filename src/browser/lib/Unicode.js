//Unicode.js, opensource/Apache2 by Ben F Rayfield.
//This version of Unicode.js was copied from a script tag in Bellsack0706*.html 2026-12-14.
//Depends:
/*
Unicode is this script's only global. Unicode.stringToBytes(string) encodes
UTF-8 into a new Uint8Array; Unicode.bytesToString(bytes) decodes UTF-8 text.
One private TextEncoder and TextDecoder are reused, preserving Var.js's existing
native conversion behavior, including replacement characters and BOM handling.
There is no additional text normalization, hashing, Base64, or Vagjs dependency.
*/
const Unicode=globalThis.Unicode=(()=>{
	const utf8TextEncoder=new TextEncoder('utf-8');
	const utf8TextDecoder=new TextDecoder('utf-8');
	return{
		stringToBytes:s=>utf8TextEncoder.encode(s),
		bytesToString:bytes=>utf8TextDecoder.decode(bytes)
	};
})();