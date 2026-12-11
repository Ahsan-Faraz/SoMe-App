// Installing the app from any page (client feedback 261210). A community's metadata depends on the
// URL, so Next.js streams it into <body> (generateMetadata, streaming metadata). Safari reads the
// manifest and the home-screen tags only from <head>: without them iOS took the app's start page
// and reach from the page it was added on, so an app added on /{slug}/chats opened other screens
// in its browser sheet. This copies those tags into <head> as they arrive and keeps the copies in
// step on later navigations. Copies, not moves, and React's own tags are never touched (it keeps
// managing them); the copies go first in <head>, so they are the ones Safari reads.
// Runs in <head>, before the body is parsed. Cheap: the observer only acts when one of these tags
// is added, removed or changed, never on other page updates (chat messages and so on).
export const headMetadataScript = `(function(){try{
var S='link[rel="manifest"],meta[name="mobile-web-app-capable"],meta[name^="apple-mobile-web-app"]';
var A=['rel','href','name','content'];
function key(e){return e.tagName==='LINK'?'manifest':e.getAttribute('name')}
function same(a,b){if(a.tagName!==b.tagName)return false;for(var i=0;i<A.length;i++){if(a.getAttribute(A[i])!==b.getAttribute(A[i]))return false}return true}
function sync(){var h=document.head,b=document.body;if(!h||!b)return;
var want={},any=false;b.querySelectorAll(S).forEach(function(e){want[key(e)]=e;any=true});
h.querySelectorAll('[data-head-copy]').forEach(function(e){var k=key(e),w=want[k];
if(w&&same(e,w)){delete want[k]}else{e.remove()}});if(!any)return;
Object.keys(want).forEach(function(k){var c=document.createElement(want[k].tagName);
A.forEach(function(n){var v=want[k].getAttribute(n);if(v!==null)c.setAttribute(n,v)});c.setAttribute('data-head-copy','');h.insertBefore(c,h.firstChild)})}
function hit(n){return n.nodeType===1&&!n.hasAttribute('data-head-copy')&&(n.matches(S)||(n.firstElementChild!==null&&n.querySelector(S)!==null))}
function relevant(r){if(r.type==='attributes')return r.target.nodeType===1&&r.target.matches(S)&&!r.target.hasAttribute('data-head-copy');
for(var i=0;i<r.addedNodes.length;i++){if(hit(r.addedNodes[i]))return true}
for(var j=0;j<r.removedNodes.length;j++){if(hit(r.removedNodes[j]))return true}return false}
new MutationObserver(function(rs){for(var i=0;i<rs.length;i++){if(relevant(rs[i])){sync();return}}})
.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['href','content']});
document.addEventListener('DOMContentLoaded',sync)}catch(e){}})()`
