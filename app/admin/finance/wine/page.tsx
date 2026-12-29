import Page from '../[section]/page';
export default function FinancePage({searchParams}:{searchParams:Promise<{action?:string;month?:string}>}) {
  return Page({params:Promise.resolve({section:'wine'}),searchParams});
}
