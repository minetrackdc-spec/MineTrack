import { useEffect } from 'react';
import { LayoutDashboard, MapPin, ShieldCheck, AlertTriangle, Truck, Wrench, FileText } from 'lucide-react';
import AppShell from '../AppShell';

// Toutes les pages du rôle sont chargées dès l'ouverture : elles restent utilisables sous terre.
const pages = import.meta.glob('../../pages/miner/Miner*.jsx');

const links = [
  { to: '/miner/dashboard', label: 'Tableau de bord', icon: LayoutDashboard },
  { to: '/miner/pegs', label: 'Suivi PEG', icon: MapPin },
  { to: '/miner/hse', label: 'Déclaration HSE', icon: ShieldCheck },
  { to: '/miner/production', label: 'Production', icon: Truck },
  { to: '/miner/equipment', label: 'Panne engin', icon: Wrench },
  { to: '/miner/incident', label: 'Signaler un incident', icon: AlertTriangle },
  { to: '/miner/report', label: 'Mini-rapport', icon: FileText },
];
const dock = links.slice(0, 3);

export default function MinerLayout() {
  useEffect(() => { Object.values(pages).forEach((load) => load().catch(() => {})); }, []);
  return <AppShell roleLabel="Opérateur mineur" links={links} dock={dock} />;
}
