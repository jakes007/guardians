import Page from '../[section]/page';
export default function MemberSubsPage({searchParams}:{searchParams:Promise<{action?:string;month?:string}>}) {
  return Page({params:Promise.resolve({section:'subs'}),searchParams});
}
