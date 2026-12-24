import type {ReactNode} from 'react';
import {AdminLoginToasts} from './login-toasts';
export default function AdminLayout({children}:{children:ReactNode}){
  return <>{children}<AdminLoginToasts/></>;
}
