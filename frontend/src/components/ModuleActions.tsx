import type {PowerModule, SimCommand} from '../api/types';
import {useSimStore} from '../store/useSimStore';
import {Icon} from './Icons';

export function ModuleActions({module: {id, status}}: {module: PowerModule}) {
  const connected = useSimStore(s => s.connected);
  function action(label: string, icon: string, cmd: SimCommand) {
    return <button type="button" aria-label={`${label} module ${id}`} disabled={!connected}
      onClick={() => {
        const sim = useSimStore.getState();
        sim.setView({panelOpen:true});
        void sim.command(cmd);
      }}>
      <Icon name={icon} size={13}/>{label}
    </button>;
  }
  return <div className="module-actions">
    {status === 'ONLINE' && action('Stop','stop',{action:'module',module_id:id,status:'OFFLINE'})}
    {status === 'OFFLINE' && action('Start','play',{action:'module',module_id:id,status:'ONLINE'})}
    {status === 'FAULT' && action('Clear fault','check',{action:'fault',fault:`module_${id}`,enabled:false})}
    {(status === 'FAULT' || status === 'OFFLINE') &&
      action('Remove','eject',{action:'module',module_id:id,status:'REMOVED'})}
    {status === 'REMOVED' && action('Insert','insert',{action:'insert',module_id:id})}
  </div>;
}
