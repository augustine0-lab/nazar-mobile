// A screen of the stage is Nazar in an <iframe>, opened by its own person: the teacher next to the parent, in one
// browser. A cookie cannot do that, so the screen names its person in a request header. It works in show mode only
// (see currentUser), where anyone may open any demo person anyway; elsewhere the header is ignored.
export const VIEW_HEADER = "x-nazar-view";
export const VIEW_PARAM = "nzas";
/** The view of a phone in the room: no login. */
export const GUEST = "-";
const VIEW_RE = /^(-|[a-z0-9][a-z0-9_.]{0,31})$/;

export const isView = (v: unknown): v is string => typeof v === "string" && VIEW_RE.test(v);
export const frameName = (view: string) => `nzas:${view}`;

/** Adds the view to every request the page makes to Nazar: moving between pages, saving, live numbers. */
export const frameScript = (view: string) =>
  `(function(v){var f=window.fetch;window.fetch=function(i,o){try{var r=i instanceof Request,u=new URL(r?i.url:i,location.href);if(u.origin===location.origin){var h=new Headers((o&&o.headers)||(r?i.headers:undefined));h.set("${VIEW_HEADER}",v);o=Object.assign({},o,{headers:h})}}catch(e){}return f.call(this,i,o)}})(${JSON.stringify(view)})`;

/** A page opened in a screen without its person (a full reload, a redirect) finds the name in window.name and opens again. */
export const reopenScript = `(function(){if(window.parent===window)return;var m=/^nzas:(.+)$/.exec(window.name);if(!m)return;var u=new URL(location.href);if(u.pathname==="/login")u=new URL("/",u);u.searchParams.set("${VIEW_PARAM}",m[1]);location.replace(u)})()`;
export const reopenPage = `<!doctype html><meta charset="utf-8"><script>${reopenScript}</script>`;
