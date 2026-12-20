import { useParams, useSearchParams } from 'react-router-dom';
import { useDB } from '../data/store';
import { Badge, PageHeader, Tabs } from '../components/ui';
import { STATUS_LABEL, STATUS_TONE } from './Projects';
import InfoTab from './project/InfoTab';
import ItemsTab from './project/ItemsTab';
import ImagesTab from './project/ImagesTab';
import DocsTab from './project/DocsTab';
import MoneyTab from './project/MoneyTab';
import ProdTab from './project/ProdTab';

export default function ProjectDetail() {
  const { id } = useParams();
  const [sp, setSp] = useSearchParams();
  const { db, can } = useDB();
  const p = db.projects.find((x) => x.id === id);
  if (!p) return <div className="p-6 text-center">Project tidak ditemukan.</div>;

  const tabs = [
    { key: 'info', label: 'Info' },
    { key: 'item', label: 'Barang & Size' },
    { key: 'gambar', label: 'Gambar' },
    { key: 'dokumen', label: 'Dokumen' },
    ...(can.money ? [{ key: 'uang', label: 'Uang' }] : []),
    { key: 'produksi', label: 'Produksi' },
  ].filter((t) => !(can.onlyCut && t.key === 'dokumen'));

  let tab = sp.get('tab') || 'info';
  if (!tabs.find((t) => t.key === tab)) tab = 'info';
  const c = can.customers ? db.customers.find((c) => c.id === p.customerId) : undefined;

  return (
    <>
      <PageHeader title={p.nama} sub={can.customers ? `${p.kode} · ${c?.nama || ''}` : p.kode} back="/project" right={<Badge tone={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>} />
      <Tabs tabs={tabs} value={tab} onChange={(k) => setSp({ tab: k }, { replace: true })} />
      <div className="p-4">
        {tab === 'info' && <InfoTab p={p} />}
        {tab === 'item' && <ItemsTab p={p} />}
        {tab === 'gambar' && <ImagesTab p={p} />}
        {tab === 'dokumen' && <DocsTab p={p} />}
        {tab === 'uang' && can.money && <MoneyTab p={p} />}
        {tab === 'produksi' && <ProdTab p={p} />}
      </div>
    </>
  );
}
