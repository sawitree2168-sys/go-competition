'use client';
/** Owner switch: show / hide my institution on the public profile (gt_my_privacy_v1 / gt_my_privacy_set_v1). */
import {useEffect,useState} from 'react';
import {portfolioApi} from '@/lib/portfolio/api';

export default function InstitutionPrivacy(){
  const [show,setShow]=useState<boolean|null>(null);
  const [state,setState]=useState<'idle'|'saving'|'error'|'unavailable'>('idle');
  useEffect(()=>{void portfolioApi.privacy().then(r=>{if(r.ok)setShow(r.show_institution);else setState('unavailable');});},[]);
  const change=async(v:boolean)=>{setState('saving');const r=await portfolioApi.setPrivacy(v);if(r.ok){setShow(r.show_institution);setState('idle');}else setState('error');};
  if(state==='unavailable')return <p className="ap-note">ตัวเลือกซ่อนสังกัดจะเปิดใช้เมื่อระบบ Portfolio พร้อม</p>;
  return <label className="ap-privacy" data-privacy={show===null?'loading':show?'shown':'hidden'}>
    <input type="checkbox" checked={show??true} disabled={show===null||state==='saving'} onChange={e=>void change(e.target.checked)}/>
    <span><b>แสดงสังกัด / สถาบันในโปรไฟล์สาธารณะ</b><small>{state==='error'?'บันทึกไม่สำเร็จ ลองอีกครั้ง':show===false?'ซ่อนอยู่ — ผู้อื่นจะไม่เห็นชื่อสังกัดในโปรไฟล์ของคุณ':'ผู้อื่นเห็นชื่อสังกัดในโปรไฟล์ของคุณ'}</small></span>
  </label>;
}
