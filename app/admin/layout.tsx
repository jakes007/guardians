import type {ReactNode} from 'react';
import {AdminLoginToasts} from './login-toasts';
export default function AdminLayout({children}:{children:ReactNode}){
  return <><script dangerouslySetInnerHTML={{__html:"try{const mode=sessionStorage.getItem('guardians.adminShell');if(mode==='finance'||mode==='club')document.documentElement.dataset.adminShell=mode}catch{}"}}/>{children}<AdminLoginToasts/></>;
}
