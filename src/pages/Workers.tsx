import { useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { PageHeader, Tabs } from '../components/ui';
import WorkerList from './workers/WorkerList';
import Absen from './workers/Absen';
import Setoran from './workers/Setoran';
import Gaji from './workers/Gaji';

export default function Workers() {
  const { can } = useDB();
  const [sp, setSp] = useSearchParams();
  const tabs = [
    { key: 'absen', label: 'Absen Harian' },
    { key: 'setoran', label: 'Setoran Jahit' },
    ...(can.wages ? [{ key: 'gaji', label: 'Gaji' }] : []),
    { key: 'daftar', label: 'Daftar Pekerja' },
  ];
  let tab = sp.get('tab') || 'absen';
  if (!tabs.find((t) => t.key === tab)) tab = 'absen';

  return (
    <>
      <PageHeader title="Pekerja" />
      <Tabs tabs={tabs} value={tab} onChange={(k) => setSp({ tab: k }, { replace: true })} />
      <div className="p-4">
        {tab === 'absen' && <Absen />}
        {tab === 'setoran' && <Setoran />}
        {tab === 'gaji' && can.wages && <Gaji />}
        {tab === 'daftar' && <WorkerList />}
      </div>
    </>
  );
}
