import './player.css';
export default function Loading(){
  return <main data-route-loading className="member" aria-label="Loading player dashboard" aria-busy="true">
    <div className="shell waiting"><div/><div/><div className="columns"><div/><div/></div><div/></div>
  </main>;
}
