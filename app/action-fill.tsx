// Indeterminate action feedback: stop short of completion until the real action succeeds.
export function ActionFillLabel({text}:{text:string}){
  return <span className="action-fill-label"><span>{text}</span><span className="action-fill-contrast" aria-hidden="true">{text}</span></span>;
}
export {waitForAction,startActionFill,completeActionFill,cancelActionFill,enterFillMs} from './action-fill-state';
