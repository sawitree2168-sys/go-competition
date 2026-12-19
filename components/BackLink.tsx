'use client';
import {useRouter} from 'next/navigation';
export const BACK_KEY='gt-in-app-nav';
export function markInAppNav(){try{sessionStorage.setItem(BACK_KEY,'1');}catch{}}
/** True when the previous page is on this site, so "back" never throws the visitor out to LINE or Google. */
function canGoBack(){
 const nav=(window as unknown as {navigation?:{canGoBack?:boolean}}).navigation;
 if(typeof nav?.canGoBack==='boolean')return nav.canGoBack;
 try{return sessionStorage.getItem(BACK_KEY)==='1'&&window.history.length>1;}catch{return false;}
}
export default function BackLink({href,label,className}:{href:string;label:string;className?:string}){
 const router=useRouter();
 return <a href={href} className={className} onClick={e=>{
  if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
  e.preventDefault();
  if(canGoBack())router.back();else router.push(href);
 }}>{label}</a>;
}
