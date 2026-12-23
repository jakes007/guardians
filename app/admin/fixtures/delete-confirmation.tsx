import './delete-confirmation.css';
// All destructive confirmations use identical controls and sizing.
export function DeleteConfirmation({message,error,busy,label,erase,cancel}:{message:string;error:string;busy:boolean;label:string;erase:()=>void;cancel:()=>void}){
  return <>
    <p>{message}</p>
    {error&&<p role="alert">{error}</p>}
    <button disabled={busy} className="orange" onClick={erase}>{busy?'Deleting.':label}</button>
    <button disabled={busy} className="delete-confirm-cancel" autoFocus onClick={cancel}>Cancel</button>
  </>;
}
